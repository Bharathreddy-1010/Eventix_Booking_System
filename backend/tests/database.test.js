import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import {
  createDatabaseClient,
  createDatabaseConnection,
} from '../src/database/connection.js';
import { runMigrations } from '../src/database/migrations.js';
import { createApp } from '../src/app.js';
import { createAuthMiddleware } from '../src/middleware/authMiddleware.js';
import { createAuthRouter } from '../src/routes/authRoutes.js';
import { createEventRouter } from '../src/routes/eventRoutes.js';
import { createBookingRouter } from '../src/routes/bookingRoutes.js';
import { createAdminRouter } from '../src/routes/adminRoutes.js';
import { createBookingRepository } from '../src/models/bookingRepository.js';
import { createEventRepository } from '../src/models/eventRepository.js';
import { createBookingService } from '../src/services/bookingService.js';
import { createBookingController } from '../src/controllers/bookingController.js';
import { buildIsolatedTestContext } from './setup/testApp.js';
import { createEventAsAdmin, setupAdminAndUser } from './setup/fixtures.js';

function createWiredApp(db, config) {
  const authenticate = createAuthMiddleware(config);
  const eventRepository = createEventRepository(db);
  const bookingRepository = createBookingRepository(db);
  const bookingService = createBookingService({
    bookingRepository,
    eventRepository,
  });
  const bookingController = createBookingController(bookingService);

  return createApp({
    db,
    config,
    routes: {
      authRouter: createAuthRouter({ db, config, authenticate }),
      eventRouter: createEventRouter({ db, authenticate, bookingController }),
      bookingRouter: createBookingRouter({ authenticate, bookingController }),
      adminRouter: createAdminRouter({ db, authenticate }),
    },
  });
}

describe('Database Integrity, Persistence & Transaction Safety', () => {
  const contexts = [];
  const tempDirs = [];

  async function trackContext() {
    const ctx = await buildIsolatedTestContext((db, config) => {
      const authenticate = createAuthMiddleware(config);
      const eventRepository = createEventRepository(db);
      const bookingRepository = createBookingRepository(db);
      const bookingService = createBookingService({
        bookingRepository,
        eventRepository,
      });
      const bookingController = createBookingController(bookingService);

      return {
        authRouter: createAuthRouter({ db, config, authenticate }),
        eventRouter: createEventRouter({ db, authenticate, bookingController }),
        bookingRouter: createBookingRouter({ authenticate, bookingController }),
        adminRouter: createAdminRouter({ db, authenticate }),
      };
    });
    contexts.push(ctx);
    return ctx;
  }

  afterEach(async () => {
    while (contexts.length) {
      await contexts.pop().cleanup();
    }
    while (tempDirs.length) {
      fs.rmSync(tempDirs.pop(), { recursive: true, force: true });
    }
  });

  it('uses persistent database storage and rejects in-memory or blank connection targets', async () => {
    expect(() => createDatabaseConnection('')).toThrow(/persistent/i);
    expect(() => createDatabaseConnection('   ')).toThrow(/persistent/i);
    expect(() => createDatabaseConnection(':memory:')).toThrow(/persistent/i);
    expect(() => createDatabaseConnection('file::memory:?cache=shared')).toThrow(/persistent/i);

    const ctx = await trackContext();
    if (ctx.db.dialect === 'postgres') {
      const row = await ctx.db.get('SELECT current_database() AS name');
      expect(row.name).toBeTruthy();
    } else {
      expect(fs.existsSync(ctx.dbPath)).toBe(true);
      expect(ctx.db.raw.pragma('journal_mode', { simple: true })).toBe('wal');
      expect(ctx.db.raw.pragma('foreign_keys', { simple: true })).toBe(1);
    }
  });

  it('enforces schema CHECK constraints and foreign key referential integrity', async () => {
    const ctx = await trackContext();
    const { adminToken, user, userToken } = await setupAdminAndUser(ctx.app, ctx.db);
    const event = await createEventAsAdmin(ctx.app, adminToken, { seats_available: 10 });

    await expect(
      ctx.db.query('UPDATE events SET seats_available = -1 WHERE id = $1', [event.id])
    ).rejects.toThrow(/check/i);

    await expect(
      ctx.db.query(
        `INSERT INTO bookings (user_id, event_id, tickets, ticket_price_at_booking_cents, total_price_cents, status)
         VALUES ($1, $2, 1, 1000, 1000, 'pending')`,
        [user.id, event.id]
      )
    ).rejects.toThrow(/check/i);

    await expect(
      ctx.db.query(
        `INSERT INTO bookings (user_id, event_id, tickets, ticket_price_at_booking_cents, total_price_cents, status)
         VALUES ($1, $2, 0, 1000, 0, 'confirmed')`,
        [user.id, event.id]
      )
    ).rejects.toThrow(/check/i);

    await expect(
      ctx.db.query(
        `INSERT INTO bookings (user_id, event_id, tickets, ticket_price_at_booking_cents, total_price_cents, status)
         VALUES (99999, $1, 1, 1000, 1000, 'confirmed')`,
        [event.id]
      )
    ).rejects.toThrow(/foreign key/i);

    await request(ctx.app)
      .post(`/api/events/${event.id}/book`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ tickets: 2 });

    const delEventRes = await request(ctx.app)
      .delete(`/api/events/${event.id}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(delEventRes.status).toBe(409);
  });

  it('rolls back seat deductions atomically when booking insertion fails inside transaction', async () => {
    const ctx = await trackContext();
    const { adminToken, user, userToken } = await setupAdminAndUser(ctx.app, ctx.db);
    const event = await createEventAsAdmin(ctx.app, adminToken, {
      seats_available: 10,
      ticket_price: 500,
    });

    if (ctx.db.dialect === 'postgres') {
      await ctx.db.exec(`
        CREATE OR REPLACE FUNCTION fail_booking_insert_fn()
        RETURNS TRIGGER AS $$
        BEGIN
          RAISE EXCEPTION 'simulated booking insert failure';
        END;
        $$ LANGUAGE plpgsql;

        CREATE TRIGGER fail_booking_insert_for_rollback_test
        BEFORE INSERT ON bookings
        FOR EACH ROW
        EXECUTE FUNCTION fail_booking_insert_fn();
      `);
    } else {
      await ctx.db.exec(`
        CREATE TRIGGER fail_booking_insert_for_rollback_test
        BEFORE INSERT ON bookings
        BEGIN
          SELECT RAISE(ABORT, 'simulated booking insert failure');
        END;
      `);
    }

    const failedBookRes = await request(ctx.app)
      .post(`/api/events/${event.id}/book`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ tickets: 4 });
    expect(failedBookRes.status).toBeGreaterThanOrEqual(400);

    const eventRow = await ctx.db.get(
      'SELECT seats_available, total_seats FROM events WHERE id = $1',
      [event.id]
    );
    expect(Number(eventRow.seats_available)).toBe(10);
    expect(Number(eventRow.total_seats)).toBe(10);

    const bookingCount = await ctx.db.get(
      'SELECT COUNT(*) AS count FROM bookings WHERE event_id = $1',
      [event.id]
    );
    expect(Number(bookingCount.count)).toBe(0);

    if (ctx.db.dialect === 'postgres') {
      await ctx.db.exec(`
        DROP TRIGGER IF EXISTS fail_booking_insert_for_rollback_test ON bookings;
        DROP FUNCTION IF EXISTS fail_booking_insert_fn();
      `);
    } else {
      await ctx.db.exec('DROP TRIGGER fail_booking_insert_for_rollback_test;');
    }

    await ctx.db.query('DELETE FROM users WHERE id = $1', [user.id]);
    const ghostUserRes = await request(ctx.app)
      .post(`/api/events/${event.id}/book`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ tickets: 2 });
    expect(ghostUserRes.status).toBe(401);

    const eventAfterGhost = await ctx.db.get(
      'SELECT seats_available FROM events WHERE id = $1',
      [event.id]
    );
    expect(Number(eventAfterGhost.seats_available)).toBe(10);
  });

  it('persists booking totals, foreign references, and cancellation status across full application and DB restart', async () => {
    const testDatabaseUrl = process.env.TEST_DATABASE_URL?.trim() || '';
    let dbPath = '';
    if (!testDatabaseUrl) {
      const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'eventix-restart-'));
      tempDirs.push(tempDir);
      dbPath = path.join(tempDir, 'eventix.sqlite');
    }

    const config = {
      jwtSecret: 'test-jwt-secret-eventix-2026',
      jwtExpiresIn: '1h',
      corsOrigin: '*',
    };

    const db1 = await createDatabaseClient({ databaseUrl: testDatabaseUrl, dbPath });
    await runMigrations(db1);
    if (db1.dialect === 'postgres') {
      await db1.exec('TRUNCATE TABLE bookings, events, users RESTART IDENTITY CASCADE');
    }
    const app1 = createWiredApp(db1, config);

    const { adminToken, user, userToken } = await setupAdminAndUser(app1, db1);
    const event = await createEventAsAdmin(app1, adminToken, {
      event_code: 'PERSIST-01',
      ticket_price: 149.95,
      seats_available: 12,
    });

    const book1Res = await request(app1)
      .post(`/api/events/${event.id}/book`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ tickets: 7 });
    expect(book1Res.status).toBe(201);

    const book2Res = await request(app1)
      .post(`/api/events/${event.id}/book`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ tickets: 3 });
    expect(book2Res.status).toBe(201);

    const cancelRes = await request(app1)
      .post(`/api/bookings/${book2Res.body.booking.id}/cancel`)
      .set('Authorization', `Bearer ${userToken}`);
    expect(cancelRes.status).toBe(200);

    await db1.close();

    const db2 = await createDatabaseClient({ databaseUrl: testDatabaseUrl, dbPath });
    try {
      await runMigrations(db2);
      const app2 = createWiredApp(db2, config);

      const bookingRow = await db2.get('SELECT * FROM bookings WHERE id = $1', [
        book1Res.body.booking.id,
      ]);
      expect(Number(bookingRow.user_id)).toBe(user.id);
      expect(Number(bookingRow.event_id)).toBe(event.id);
      expect(Number(bookingRow.ticket_price_at_booking_cents)).toBe(14995);
      expect(Number(bookingRow.total_price_cents)).toBe(104965);
      expect(bookingRow.status).toBe('confirmed');

      const cancelledRow = await db2.get(
        'SELECT status, cancelled_at FROM bookings WHERE id = $1',
        [book2Res.body.booking.id]
      );
      expect(cancelledRow.status).toBe('cancelled');
      expect(cancelledRow.cancelled_at).toBeTruthy();

      const eventRes = await request(app2)
        .get(`/api/events/${event.id}`)
        .set('Authorization', `Bearer ${userToken}`);
      expect(eventRes.status).toBe(200);
      expect(eventRes.body.event.seats_available).toBe(5);

      const historyRes = await request(app2)
        .get('/api/bookings/me')
        .set('Authorization', `Bearer ${userToken}`);
      expect(historyRes.status).toBe(200);
      expect(historyRes.body.bookings).toHaveLength(2);
      expect(historyRes.body.bookings.find((b) => b.id === book1Res.body.booking.id)).toMatchObject({
        tickets: 7,
        ticket_price_at_booking: 149.95,
        total_price: 1049.65,
        status: 'confirmed',
      });
      expect(historyRes.body.bookings.find((b) => b.id === book2Res.body.booking.id)).toMatchObject({
        status: 'cancelled',
      });
    } finally {
      await db2.close();
    }
  });

  it('prevents concurrent overselling under parallel contention for exact last seats', async () => {
    const ctx = await trackContext();
    const { adminToken, userToken } = await setupAdminAndUser(ctx.app, ctx.db);
    const secondUserReg = await request(ctx.app).post('/api/auth/register').send({
      name: 'Second Contender',
      email: 'contender2@eventix.com',
      password: 'UserPass123!',
    });

    const event = await createEventAsAdmin(ctx.app, adminToken, {
      seats_available: 3,
      ticket_price: 400,
    });

    const parallelAttempts = [userToken, secondUserReg.body.token, userToken, secondUserReg.body.token, userToken].map(
      (token) =>
        request(ctx.app)
          .post(`/api/events/${event.id}/book`)
          .set('Authorization', `Bearer ${token}`)
          .send({ tickets: 1 })
    );

    const results = await Promise.all(parallelAttempts);
    const created = results.filter((res) => res.status === 201);
    const rejected = results.filter((res) => res.status === 409);

    expect(created).toHaveLength(3);
    expect(rejected).toHaveLength(2);

    const dbEvent = await ctx.db.get('SELECT seats_available FROM events WHERE id = $1', [
      event.id,
    ]);
    expect(Number(dbEvent.seats_available)).toBe(0);

    const dbSummary = await ctx.db.get(
      'SELECT COUNT(*) AS count, SUM(tickets) AS total_tickets FROM bookings WHERE event_id = $1',
      [event.id]
    );
    expect(Number(dbSummary.count)).toBe(3);
    expect(Number(dbSummary.total_tickets)).toBe(3);
  });
});
