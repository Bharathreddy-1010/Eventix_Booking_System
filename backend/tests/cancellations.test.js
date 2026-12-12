import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { buildIsolatedTestContext } from './setup/testApp.js';
import {
  createEventAsAdmin,
  futureIso,
  pastIso,
  setupAdminAndUser,
} from './setup/fixtures.js';
import { createAuthMiddleware } from '../src/middleware/authMiddleware.js';
import { createAuthRouter } from '../src/routes/authRoutes.js';
import { createEventRouter } from '../src/routes/eventRoutes.js';
import { createBookingRouter } from '../src/routes/bookingRoutes.js';
import { createAdminRouter } from '../src/routes/adminRoutes.js';
import { createBookingRepository } from '../src/models/bookingRepository.js';
import { createEventRepository } from '../src/models/eventRepository.js';
import { createBookingService } from '../src/services/bookingService.js';
import { createBookingController } from '../src/controllers/bookingController.js';

describe('Booking Cancellations & Seat Restoration API (/api/bookings/:id/cancel)', () => {
  let ctx;
  let adminToken;
  let userToken;
  let otherUserToken;

  beforeEach(async () => {
    ctx = await buildIsolatedTestContext((db, config) => {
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

    ({ adminToken, userToken } = await setupAdminAndUser(ctx.app, ctx.db));

    const otherReg = await request(ctx.app).post('/api/auth/register').send({
      name: 'Vikram Singh',
      email: 'vikram@example.com',
      password: 'UserPass123!',
    });
    otherUserToken = otherReg.body.token;
  });

  afterEach(async () => {
    await ctx.cleanup();
  });

  it('requires authentication and validates booking ID format/existence on cancellation', async () => {
    const unauth = await request(ctx.app).post('/api/bookings/1/cancel');
    expect(unauth.status).toBe(401);

    const invalidId = await request(ctx.app)
      .post('/api/bookings/abc/cancel')
      .set('Authorization', `Bearer ${userToken}`);
    expect(invalidId.status).toBe(400);

    const notFound = await request(ctx.app)
      .post('/api/bookings/999999/cancel')
      .set('Authorization', `Bearer ${userToken}`);
    expect(notFound.status).toBe(404);
  });

  it('enforces strict booking ownership (rejecting other users and non-owner admins with 403)', async () => {
    const event = await createEventAsAdmin(ctx.app, adminToken, { seats_available: 10 });

    const bookRes = await request(ctx.app)
      .post(`/api/events/${event.id}/book`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ tickets: 3 });
    const bookingId = bookRes.body.booking.id;

    const otherForbidden = await request(ctx.app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set('Authorization', `Bearer ${otherUserToken}`);
    expect(otherForbidden.status).toBe(403);

    const adminForbidden = await request(ctx.app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminForbidden.status).toBe(403);

    const eventAfter = await request(ctx.app)
      .get(`/api/events/${event.id}`)
      .set('Authorization', `Bearer ${userToken}`);
    expect(eventAfter.body.event.seats_available).toBe(7);

    const historyRes = await request(ctx.app)
      .get('/api/bookings/me')
      .set('Authorization', `Bearer ${userToken}`);
    expect(historyRes.body.bookings[0].status).toBe('confirmed');
  });

  it('cancels an owned booking, restores seats so sold-out events reopen, and preserves history across DB reopen', async () => {
    const event = await createEventAsAdmin(ctx.app, adminToken, {
      seats_available: 5,
      ticket_price: 800,
    });

    const bookRes = await request(ctx.app)
      .post(`/api/events/${event.id}/book`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ tickets: 5 });
    const bookingId = bookRes.body.booking.id;

    const soldOutAttempt = await request(ctx.app)
      .post(`/api/events/${event.id}/book`)
      .set('Authorization', `Bearer ${otherUserToken}`)
      .send({ tickets: 1 });
    expect(soldOutAttempt.status).toBe(409);

    const cancelRes = await request(ctx.app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set('Authorization', `Bearer ${userToken}`);
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.booking).toMatchObject({
      id: bookingId,
      tickets: 5,
      ticket_price_at_booking: 800,
      total_price: 4000,
      status: 'cancelled',
    });
    expect(cancelRes.body.booking.cancelled_at).toEqual(expect.any(String));

    // Reopened sold-out event should now accept another user's booking
    const rebookRes = await request(ctx.app)
      .post(`/api/events/${event.id}/book`)
      .set('Authorization', `Bearer ${otherUserToken}`)
      .send({ tickets: 2 });
    expect(rebookRes.status).toBe(201);

    const reopenedDb = await ctx.reopen();
    try {
      const persistedBooking = await reopenedDb.get(
        'SELECT status, cancelled_at, tickets, total_price_cents FROM bookings WHERE id = $1',
        [bookingId]
      );
      expect(persistedBooking.status).toBe('cancelled');
      expect(persistedBooking.cancelled_at).toBeTruthy();
      expect(Number(persistedBooking.tickets)).toBe(5);
      expect(Number(persistedBooking.total_price_cents)).toBe(400000);

      const persistedEvent = await reopenedDb.get(
        'SELECT seats_available FROM events WHERE id = $1',
        [event.id]
      );
      expect(Number(persistedEvent.seats_available)).toBe(3);
    } finally {
      await reopenedDb.close();
    }
  });

  it('rejects duplicate sequential and concurrent cancellations without double-restoring seats', async () => {
    const event = await createEventAsAdmin(ctx.app, adminToken, { seats_available: 10 });

    const bookRes = await request(ctx.app)
      .post(`/api/events/${event.id}/book`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ tickets: 4 });
    const bookingId = bookRes.body.booking.id;

    const concurrentCancels = await Promise.all([
      request(ctx.app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set('Authorization', `Bearer ${userToken}`),
      request(ctx.app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set('Authorization', `Bearer ${userToken}`),
    ]);

    const okCount = concurrentCancels.filter((res) => res.status === 200).length;
    const conflictCount = concurrentCancels.filter((res) => res.status === 409).length;
    expect(okCount).toBe(1);
    expect(conflictCount).toBe(1);

    const sequentialDuplicate = await request(ctx.app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set('Authorization', `Bearer ${userToken}`);
    expect(sequentialDuplicate.status).toBe(409);
    expect(sequentialDuplicate.body.error.message).toMatch(/already cancelled/i);

    const eventAfter = await request(ctx.app)
      .get(`/api/events/${event.id}`)
      .set('Authorization', `Bearer ${userToken}`);
    expect(eventAfter.body.event.seats_available).toBe(10);
  });

  it('prevents cancelling a booking after the event has already started and leaves seats unchanged', async () => {
    const event = await createEventAsAdmin(ctx.app, adminToken, {
      event_date: futureIso(2),
      seats_available: 10,
    });

    const bookRes = await request(ctx.app)
      .post(`/api/events/${event.id}/book`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ tickets: 3 });
    const bookingId = bookRes.body.booking.id;

    await ctx.db.query('UPDATE events SET event_date = $1 WHERE id = $2', [
      pastIso(1),
      event.id,
    ]);

    const cancelRes = await request(ctx.app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set('Authorization', `Bearer ${userToken}`);
    expect(cancelRes.status).toBe(400);
    expect(cancelRes.body.error.message).toMatch(/started|passed/i);

    const eventAfter = await request(ctx.app)
      .get(`/api/events/${event.id}`)
      .set('Authorization', `Bearer ${userToken}`);
    expect(eventAfter.body.event.seats_available).toBe(7);

    const historyRes = await request(ctx.app)
      .get('/api/bookings/me')
      .set('Authorization', `Bearer ${userToken}`);
    expect(historyRes.body.bookings[0].status).toBe('confirmed');
  });

  it('maintains total_seats >= seats_available invariant if seat availability changed prior to cancellation', async () => {
    const event = await createEventAsAdmin(ctx.app, adminToken, { seats_available: 10 });

    const bookRes = await request(ctx.app)
      .post(`/api/events/${event.id}/book`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ tickets: 4 });

    // Admin updates seats_available back up to 8 while booking is active
    await request(ctx.app)
      .put(`/api/events/${event.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ seats_available: 8 });

    const cancelRes = await request(ctx.app)
      .post(`/api/bookings/${bookRes.body.booking.id}/cancel`)
      .set('Authorization', `Bearer ${userToken}`);
    expect(cancelRes.status).toBe(200);

    const eventAfter = await request(ctx.app)
      .get(`/api/events/${event.id}`)
      .set('Authorization', `Bearer ${userToken}`);
    expect(eventAfter.body.event.seats_available).toBe(12);
    expect(eventAfter.body.event.total_seats).toBeGreaterThanOrEqual(
      eventAfter.body.event.seats_available
    );
  });
});
