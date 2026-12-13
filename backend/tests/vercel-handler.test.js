import { afterEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createVercelHandler } from '../src/vercelHandler.js';
import { createPostgresClient } from '../src/database/postgresClient.js';

describe('Vercel Serverless Handler (api/index.mjs -> vercelHandler)', () => {
  const cleanups = [];

  afterEach(async () => {
    while (cleanups.length) {
      await cleanups.pop()();
    }
  });

  it('rejects requests cleanly with 500 when DATABASE_URL is missing', async () => {
    const handler = createVercelHandler({
      getConfigFn: () => ({
        databaseUrl: '',
        jwtSecret: 'test-secret',
        jwtExpiresIn: '1h',
        corsOrigin: '*',
        adminName: 'Admin',
        adminEmail: 'admin@eventix.com',
        adminPassword: 'AdminPassword123!',
      }),
    });

    const res = await request(handler).get('/api/health');
    expect(res.status).toBe(500);
    expect(JSON.stringify(res.body)).toMatch(/DATABASE_URL/i);
  });

  it('runs migrations and seeding once per cold start, serves /api endpoints, and retries after init errors', async () => {
    let shouldFailFirst = true;
    const mockDb = {
      dialect: 'postgres',
      async exec() {
        if (shouldFailFirst) {
          shouldFailFirst = false;
          throw new Error('temporary db wakeup');
        }
      },
      async get(sql) {
        if (sql.includes('COUNT(*)')) return { count: 1 };
        if (sql.includes('FROM users')) return { id: 1 };
        return null;
      },
      async all() {
        return [];
      },
      async query() {
        return { rows: [], rowCount: 0 };
      },
      async withTransaction(fn) {
        return fn(this);
      },
      async close() {},
    };

    const runMigrationsMock = vi.fn(async (db) => {
      await db.exec('MIGRATE');
    });
    const seedDatabaseMock = vi.fn(async () => {});

    const handler = createVercelHandler({
      getConfigFn: () => ({
        databaseUrl: 'postgresql://user:pass@ep-demo.neon.tech/eventix',
        jwtSecret: 'test-secret',
        jwtExpiresIn: '1h',
        corsOrigin: '*',
        adminName: 'Admin',
        adminEmail: 'admin@eventix.com',
        adminPassword: 'AdminPassword123!',
      }),
      createClientFn: () => mockDb,
      runMigrationsFn: runMigrationsMock,
      seedDatabaseFn: seedDatabaseMock,
    });

    // First call hits simulated wakeup failure -> returns 500 and clears cached promise
    const failedRes = await request(handler).get('/api/events');
    expect(failedRes.status).toBe(500);

    // Subsequent calls recover, run migrations + seed once, and serve endpoints
    const okRes = await request(handler).get('/api/health');
    expect(okRes.status).toBe(200);
    expect(okRes.body).toEqual({
      status: 'ok',
      service: 'eventix-api',
      groqEnabled: false,
      groqModel: 'openai/gpt-oss-120b',
    });

    const publicEvents = await request(handler).get('/api/events');
    expect(publicEvents.status).toBe(200);

    const unauthBookings = await request(handler).get('/api/bookings/me');
    expect(unauthBookings.status).toBe(401);

    expect(runMigrationsMock).toHaveBeenCalledTimes(2);
    expect(seedDatabaseMock).toHaveBeenCalledTimes(1);
  });

  it('allows same-host POST requests on Vercel production alias domains even when VERCEL_URL differs', async () => {
    const previousVercelUrl = process.env.VERCEL_URL;
    process.env.VERCEL_URL = 'eventix-preview-hash.vercel.app';

    try {
      const handler = createVercelHandler({
        getConfigFn: () => ({
          databaseUrl: 'postgresql://user:pass@ep-demo.neon.tech/eventix',
          jwtSecret: 'test-secret',
          jwtExpiresIn: '1h',
          corsOrigin: 'http://localhost:5173',
          adminName: 'Admin',
          adminEmail: 'admin@eventix.com',
          adminPassword: 'AdminPassword123!',
        }),
        createClientFn: () => ({
          dialect: 'postgres',
          async exec() {},
          async get(sql) {
            if (sql.includes('COUNT(*)')) return { count: 1 };
            if (sql.includes('FROM users')) return { id: 1 };
            return null;
          },
          async all() {
            return [];
          },
          async query() {
            return { rows: [], rowCount: 0 };
          },
          async withTransaction(fn) {
            return fn(this);
          },
          async close() {},
        }),
        runMigrationsFn: async () => {},
        seedDatabaseFn: async () => {},
      });

      const res = await request(handler)
        .post('/api/auth/login')
        .set('Host', 'eventixbookingsystem-hihj.vercel.app')
        .set('Origin', 'https://eventixbookingsystem-hihj.vercel.app')
        .send({});

      expect(res.status).toBe(400);
    } finally {
      if (previousVercelUrl === undefined) {
        delete process.env.VERCEL_URL;
      } else {
        process.env.VERCEL_URL = previousVercelUrl;
      }
    }
  });

  if (process.env.TEST_DATABASE_URL) {
    it('executes real PostgreSQL cold-start init, login, and upcoming events query via Vercel handler', async () => {
      const testUrl = process.env.TEST_DATABASE_URL.trim();
      const handler = createVercelHandler({
        getConfigFn: () => ({
          databaseUrl: testUrl,
          jwtSecret: 'test-vercel-pg-secret',
          jwtExpiresIn: '1h',
          corsOrigin: '*',
          adminName: 'Eventix Admin',
          adminEmail: 'admin@eventix.com',
          adminPassword: 'Admin@Eventix2026',
        }),
      });

      const loginRes = await request(handler).post('/api/auth/login').send({
        email: 'demo@eventix.com',
        password: 'EventixUser123!',
      });
      expect(loginRes.status).toBe(200);
      expect(loginRes.body.token).toEqual(expect.any(String));

      const eventsRes = await request(handler)
        .get('/api/events')
        .set('Authorization', `Bearer ${loginRes.body.token}`);
      expect(eventsRes.status).toBe(200);
      expect(eventsRes.body.events.length).toBeGreaterThanOrEqual(8);

      const pool = createPostgresClient(testUrl);
      cleanups.push(() => pool.close());
    });
  }
});
