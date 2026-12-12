import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createDatabaseConnection } from '../src/database/connection.js';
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

  function trackContext() {
    const ctx = buildIsolatedTestContext((db, config) => {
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

  afterEach(() => {
    while (contexts.length) {
      contexts.pop().cleanup();
    }
    while (tempDirs.length) {
      fs.rmSync(tempDirs.pop(), { recursive: true, force: true });
    }
  });

  it('uses persistent file-backed SQLite with WAL mode, foreign keys, and rejects in-memory or blank paths', () => {
    expect(() => createDatabaseConnection('')).toThrow(/persistent/i);
    expect(() => createDatabaseConnection('   ')).toThrow(/persistent/i);
    expect(() => createDatabaseConnection(':memory:')).toThrow(/persistent/i);
    expect(() => createDatabaseConnection('file::memory:?cache=shared')).toThrow(/persistent/i);

    const ctx = trackContext();
    expect(fs.existsSync(ctx.dbPath)).toBe(true);
    expect(ctx.db.pragma('journal_mode', { simple: true })).toBe('wal');
    expect(ctx.db.pragma('foreign_keys', { simple: true })).toBe(1);
  });

  it('enforces schema CHECK constraints and foreign key referential integrity', async () => {
    const ctx = trackContext();
    const { adminToken, user, userToken } = await setupAdminAndUser(ctx.app, ctx.db);
    const event = await createEventAsAdmin(ctx.app, adminToken, { seats_available: 10 });

    // Negative seats violate CHECK constraint
    expect(() =>
      ctx.db.prepare('UPDATE events SET seats_available = -1 WHERE id = ?').run(event.id)
    ).toThrow(/CHECK/i);

    // Invalid status or zero tickets violate CHECK constraints
    expect(() =>
      ctx.db
        .prepare(
          `INSERT INTO bookings (user_id, event_id, tickets, ticket_price_at_booking_cents, total_price_cents, status)
           VALUES (?, ?, 1, 1000, 1000, 'pending')`
        )
        .run(user.id, event.id)
    ).toThrow(/CHECK/i);

    expect(() =>
      ctx.db
        .prepare(
          `INSERT INTO bookings (user_id, event_id, tickets, ticket_price_at_booking_cents, total_price_cents, status)
           VALUES (?, ?, 0, 1000, 0, 'confirmed')`
        )
        .run(user.id, event.id)
    ).toThrow(/CHECK/i);

    // Invalid user/event IDs violate FOREIGN KEY constraints
    expect(() =>
      ctx.db
        .prepare(
          `INSERT INTO bookings (user_id, event_id, tickets, ticket_price_at_booking_cents, total_price_cents, status)
           VALUES (99999, ?, 1, 1000, 1000, 'confirmed')`
        )
        .run(event.id)
    ).toThrow(/FOREIGN KEY/i);

    // Deleting an event referenced by an existing booking is blocked cleanly
    await request(ctx.app)
      .post(`/api/events/${event.id}/book`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ tickets: 2 });

    const delEventRes = await request(ctx.app)
      .delete(`/api/events/${event.id}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(delEventRes.status).toBe(409);
  });

  it('rolls back seat deductions atomically when booking insertion fails inside BEGIN IMMEDIATE transaction', async () => {
    const ctx = trackContext();
    const { adminToken, user, userToken } = await setupAdminAndUser(ctx.app, ctx.db);
    const event = await createEventAsAdmin(ctx.app, adminToken, {
      seats_available: 10,
      ticket_price: 500,
    });

    // Inject a trigger that aborts INSERT INTO bookings AFTER UPDATE events has run
    ctx.db.exec(`
      CREATE TRIGGER fail_booking_insert_for_rollback_test
      BEFORE INSERT ON bookings
      BEGIN
        SELECT RAISE(ABORT, 'simulated booking insert failure');
      END;
    `);

    const failedBookRes = await request(ctx.app)
      .post(`/api/events/${event.id}/book`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ tickets: 4 });
    expect(failedBookRes.status).toBeGreaterThanOrEqual(400);

    // Seat decrement performed earlier in bookTx must be completely rolled back
    const eventRow = ctx.db
      .prepare('SELECT seats_available, total_seats FROM events WHERE id = ?')
      .get(event.id);
    expect(eventRow.seats_available).toBe(10);
    expect(eventRow.total_seats).toBe(10);

    const bookingCount = ctx.db
      .prepare('SELECT COUNT(*) AS count FROM bookings WHERE event_id = ?')
      .get(event.id);
    expect(bookingCount.count).toBe(0);

    ctx.db.exec('DROP TRIGGER fail_booking_insert_for_rollback_test;');

    // Deleted user holding an older valid JWT should fail with 401 without modifying seats
    ctx.db.prepare('DELETE FROM users WHERE id = ?').run(user.id);
    const ghostUserRes = await request(ctx.app)
      .post(`/api/events/${event.id}/book`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ tickets: 2 });
    expect(ghostUserRes.status).toBe(401);

    const eventAfterGhost = ctx.db
      .prepare('SELECT seats_available FROM events WHERE id = ?')
      .get(event.id);
    expect(eventAfterGhost.seats_available).toBe(10);
  });

  it('persists booking totals, foreign references, and cancellation status across full application and DB restart', async () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'eventix-restart-'));
    tempDirs.push(tempDir);
    const dbPath = path.join(tempDir, 'eventix.db');
    const config = {
      jwtSecret: 'test-jwt-secret-eventix-2026',
      jwtExpiresIn: '1h',
      corsOrigin: '*',
    };

    let db1 = createDatabaseConnection(dbPath);
    runMigrations(db1);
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

    // Close DB completely to simulate server shutdown/restart
    db1.close();

    const db2 = createDatabaseConnection(dbPath);
    try {
      runMigrations(db2);
      const app2 = createWiredApp(db2, config);

      const bookingRow = db2
        .prepare('SELECT * FROM bookings WHERE id = ?')
        .get(book1Res.body.booking.id);
      expect(bookingRow.user_id).toBe(user.id);
      expect(bookingRow.event_id).toBe(event.id);
      expect(bookingRow.ticket_price_at_booking_cents).toBe(14995);
      expect(bookingRow.total_price_cents).toBe(104965);
      expect(bookingRow.status).toBe('confirmed');

      const cancelledRow = db2
        .prepare('SELECT status, cancelled_at FROM bookings WHERE id = ?')
        .get(book2Res.body.booking.id);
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
      db2.close();
    }
  });

  it('prevents concurrent overselling under parallel contention for exact last seats', async () => {
    const ctx = trackContext();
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

    const dbEvent = ctx.db.prepare('SELECT seats_available FROM events WHERE id = ?').get(event.id);
    expect(dbEvent.seats_available).toBe(0);

    const dbSummary = ctx.db
      .prepare('SELECT COUNT(*) AS count, SUM(tickets) AS total_tickets FROM bookings WHERE event_id = ?')
      .get(event.id);
    expect(dbSummary.count).toBe(3);
    expect(dbSummary.total_tickets).toBe(3);
  });
});
