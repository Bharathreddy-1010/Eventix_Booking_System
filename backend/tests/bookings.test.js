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

describe('Ticket Booking API (/api/events/:id/book, /api/bookings/me)', () => {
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

  it('requires authentication to book tickets or inspect booking history', async () => {
    const event = await createEventAsAdmin(ctx.app, adminToken, { seats_available: 10 });

    const unauthBook = await request(ctx.app)
      .post(`/api/events/${event.id}/book`)
      .send({ tickets: 2 });
    expect(unauthBook.status).toBe(401);

    const unauthHistory = await request(ctx.app).get('/api/bookings/me');
    expect(unauthHistory.status).toBe(401);
  });

  it('books tickets, decrements seats, snapshots price at booking time, and computes fractional totals cleanly', async () => {
    const event = await createEventAsAdmin(ctx.app, adminToken, {
      name: 'Sunburn Arena',
      ticket_price: 199.99,
      seats_available: 10,
    });

    const bookRes = await request(ctx.app)
      .post(`/api/events/${event.id}/book`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ tickets: 3 });

    expect(bookRes.status).toBe(201);
    expect(bookRes.body.booking).toMatchObject({
      event_id: event.id,
      tickets: 3,
      ticket_price_at_booking: 199.99,
      total_price: 599.97,
      status: 'confirmed',
    });
    expect(bookRes.body.booking.booking_date).toEqual(expect.any(String));

    const secondBookRes = await request(ctx.app)
      .post(`/api/events/${event.id}/book`)
      .set('Authorization', `Bearer ${otherUserToken}`)
      .send({ tickets: 4 });
    expect(secondBookRes.status).toBe(201);

    // Remaining seats should be 10 - 3 - 4 = 3
    const eventAfter = await request(ctx.app)
      .get(`/api/events/${event.id}`)
      .set('Authorization', `Bearer ${userToken}`);
    expect(eventAfter.body.event.seats_available).toBe(3);

    // Subsequent price changes must not mutate historical booking price or total
    await request(ctx.app)
      .put(`/api/events/${event.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ ticket_price: 2500 });

    const myBookings = await request(ctx.app)
      .get('/api/bookings/me')
      .set('Authorization', `Bearer ${userToken}`);
    expect(myBookings.status).toBe(200);
    expect(myBookings.body.bookings).toHaveLength(1);
    expect(myBookings.body.bookings[0].ticket_price_at_booking).toBe(199.99);
    expect(myBookings.body.bookings[0].total_price).toBe(599.97);
    expect(myBookings.body.bookings[0].event.name).toBe('Sunburn Arena');
  });

  it('rejects invalid ticket counts (0, negative, decimal, blank, boolean, non-numeric, unsafe integer) without modifying seats', async () => {
    const event = await createEventAsAdmin(ctx.app, adminToken, { seats_available: 10 });

    for (const invalid of [0, -2, 1.5, 'two', '', '   ', null, true, 1e25]) {
      const res = await request(ctx.app)
        .post(`/api/events/${event.id}/book`)
        .set('Authorization', `Bearer ${userToken}`)
        .send({ tickets: invalid });
      expect(res.status).toBe(400);
    }

    const eventAfter = await request(ctx.app)
      .get(`/api/events/${event.id}`)
      .set('Authorization', `Bearer ${userToken}`);
    expect(eventAfter.body.event.seats_available).toBe(10);
  });

  it('returns 404 when booking a non-existent event and 400 for malformed event IDs', async () => {
    const missingRes = await request(ctx.app)
      .post('/api/events/999999/book')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ tickets: 2 });
    expect(missingRes.status).toBe(404);

    const malformedRes = await request(ctx.app)
      .post('/api/events/not-an-id/book')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ tickets: 2 });
    expect(malformedRes.status).toBe(400);
  });

  it('rejects booking when requested tickets exceed available seats', async () => {
    const event = await createEventAsAdmin(ctx.app, adminToken, { seats_available: 4 });

    const res = await request(ctx.app)
      .post(`/api/events/${event.id}/book`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ tickets: 5 });

    expect(res.status).toBe(409);
    expect(res.body.error.message).toMatch(/available/i);

    const eventAfter = await request(ctx.app)
      .get(`/api/events/${event.id}`)
      .set('Authorization', `Bearer ${userToken}`);
    expect(eventAfter.body.event.seats_available).toBe(4);
  });

  it('rejects booking a sold-out event with 409 sold-out error', async () => {
    const event = await createEventAsAdmin(ctx.app, adminToken, { seats_available: 0 });

    const res = await request(ctx.app)
      .post(`/api/events/${event.id}/book`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ tickets: 1 });

    expect(res.status).toBe(409);
    expect(res.body.error.message).toMatch(/sold out/i);
  });

  it('prevents booking past events', async () => {
    const pastEvent = await createEventAsAdmin(ctx.app, adminToken, {
      event_date: pastIso(1),
      seats_available: 20,
    });

    const res = await request(ctx.app)
      .post(`/api/events/${pastEvent.id}/book`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ tickets: 2 });

    expect(res.status).toBe(400);
    expect(res.body.error.message).toMatch(/past|started/i);
  });

  it('handles concurrent booking requests safely without overselling seats', async () => {
    const event = await createEventAsAdmin(ctx.app, adminToken, { seats_available: 5 });

    const requests = [userToken, otherUserToken, userToken, otherUserToken].map((token) =>
      request(ctx.app)
        .post(`/api/events/${event.id}/book`)
        .set('Authorization', `Bearer ${token}`)
        .send({ tickets: 2 })
    );

    const responses = await Promise.all(requests);
    const successes = responses.filter((r) => r.status === 201);
    const rejections = responses.filter((r) => r.status === 409);

    expect(successes).toHaveLength(2);
    expect(rejections).toHaveLength(2);

    const eventAfter = await request(ctx.app)
      .get(`/api/events/${event.id}`)
      .set('Authorization', `Bearer ${userToken}`);
    expect(eventAfter.body.event.seats_available).toBe(1);
  });

  it('provides admin stats, all events, and recent bookings to admin users only', async () => {
    const upcoming = await createEventAsAdmin(ctx.app, adminToken, {
      seats_available: 10,
      ticket_price: 500,
    });
    await createEventAsAdmin(ctx.app, adminToken, {
      event_date: pastIso(3),
      seats_available: 5,
      ticket_price: 400,
    });

    await request(ctx.app)
      .post(`/api/events/${upcoming.id}/book`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ tickets: 3 });

    const forbiddenStats = await request(ctx.app)
      .get('/api/admin/stats')
      .set('Authorization', `Bearer ${userToken}`);
    expect(forbiddenStats.status).toBe(403);

    const statsRes = await request(ctx.app)
      .get('/api/admin/stats')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(statsRes.status).toBe(200);
    expect(statsRes.body.stats).toMatchObject({
      total_events: 2,
      upcoming_events: 1,
      confirmed_bookings: 1,
      cancelled_bookings: 0,
      tickets_sold: 3,
      total_revenue: 1500,
    });

    const allEventsRes = await request(ctx.app)
      .get('/api/admin/events')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(allEventsRes.status).toBe(200);
    expect(allEventsRes.body.events).toHaveLength(2);

    const recentBookingsRes = await request(ctx.app)
      .get('/api/admin/bookings')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(recentBookingsRes.status).toBe(200);
    expect(recentBookingsRes.body.bookings).toHaveLength(1);
    expect(recentBookingsRes.body.bookings[0].user_email).toBe('user@eventix.com');
  });

  it('records validated payment_method, payment_label, and server payment_reference across booking history', async () => {
    const event = await createEventAsAdmin(ctx.app, adminToken, {
      name: 'UPI Checkout Concert',
      ticket_price: 999,
      seats_available: 15,
    });

    const upiRes = await request(ctx.app)
      .post(`/api/events/${event.id}/book`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        tickets: 2,
        payment_method: 'UPI',
        payment_label: 'aarav@okicici',
      });

    expect(upiRes.status).toBe(201);
    expect(upiRes.body.booking).toMatchObject({
      tickets: 2,
      payment_method: 'upi',
      payment_label: 'aarav@okicici',
    });
    expect(upiRes.body.booking.payment_reference).toMatch(/^PAY-UPI-[A-F0-9]{8}$/);

    const defaultRes = await request(ctx.app)
      .post(`/api/events/${event.id}/book`)
      .set('Authorization', `Bearer ${otherUserToken}`)
      .send({ tickets: 1 });
    expect(defaultRes.status).toBe(201);
    expect(defaultRes.body.booking.payment_method).toBe('direct');
    expect(defaultRes.body.booking.payment_reference).toMatch(/^PAY-DIRECT-[A-F0-9]{8}$/);

    const historyRes = await request(ctx.app)
      .get('/api/bookings/me')
      .set('Authorization', `Bearer ${userToken}`);
    expect(historyRes.status).toBe(200);
    expect(historyRes.body.bookings[0]).toMatchObject({
      payment_method: 'upi',
      payment_label: 'aarav@okicici',
      payment_reference: upiRes.body.booking.payment_reference,
    });

    const nbRes = await request(ctx.app)
      .post(`/api/events/${event.id}/book`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ tickets: 1, payment_method: 'netbanking' });
    expect(nbRes.status).toBe(201);
    expect(nbRes.body.booking).toMatchObject({
      payment_method: 'netbanking',
      payment_label: 'Netbanking',
    });
    expect(nbRes.body.booking.payment_reference).toMatch(/^PAY-NETBANKING-[A-F0-9]{8}$/);

    const reopenedDb = await ctx.reopen();
    try {
      const persisted = await reopenedDb.get(
        'SELECT payment_method, payment_label, payment_reference FROM bookings WHERE id = $1',
        [upiRes.body.booking.id]
      );
      expect(persisted).toEqual({
        payment_method: 'upi',
        payment_label: 'aarav@okicici',
        payment_reference: upiRes.body.booking.payment_reference,
      });
    } finally {
      await reopenedDb.close();
    }
  });

  it('rejects unsupported payment methods with 400 without modifying seats', async () => {
    const event = await createEventAsAdmin(ctx.app, adminToken, {
      seats_available: 10,
    });

    for (const invalidMethod of ['crypto', '', 123]) {
      const res = await request(ctx.app)
        .post(`/api/events/${event.id}/book`)
        .set('Authorization', `Bearer ${userToken}`)
        .send({ tickets: 2, payment_method: invalidMethod });
      expect(res.status).toBe(400);
    }

    const eventAfter = await request(ctx.app).get(`/api/events/${event.id}`);
    expect(eventAfter.body.event.seats_available).toBe(10);
  });
});
