import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { buildTestContext } from './helpers/testApp.js';
import { createAuthMiddleware } from '../src/middleware/authMiddleware.js';
import { createAuthRouter } from '../src/routes/authRoutes.js';
import { createEventRouter } from '../src/routes/eventRoutes.js';
import { createBookingRouter } from '../src/routes/bookingRoutes.js';
import { createAdminRouter } from '../src/routes/adminRoutes.js';
import { createBookingRepository } from '../src/models/bookingRepository.js';
import { createEventRepository } from '../src/models/eventRepository.js';
import { createBookingService } from '../src/services/bookingService.js';
import { createBookingController } from '../src/controllers/bookingController.js';

function futureIso(daysAhead = 7) {
  return new Date(Date.now() + daysAhead * 24 * 60 * 60 * 1000).toISOString();
}

function pastIso(daysAgo = 2) {
  return new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000).toISOString();
}

describe('Bookings & Cancellation API', () => {
  let ctx;
  let adminToken;
  let userToken;
  let otherUserToken;

  beforeEach(async () => {
    ctx = buildTestContext((db, config) => {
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

    const adminHash = bcrypt.hashSync('AdminPass123!', 10);
    ctx.db
      .prepare('INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)')
      .run('Admin User', 'admin@eventix.com', adminHash, 'admin');

    const adminLogin = await request(ctx.app).post('/api/auth/login').send({
      email: 'admin@eventix.com',
      password: 'AdminPass123!',
    });
    adminToken = adminLogin.body.token;

    const u1 = await request(ctx.app).post('/api/auth/register').send({
      name: 'Kavya Iyer',
      email: 'kavya@example.com',
      password: 'UserPass123!',
    });
    userToken = u1.body.token;

    const u2 = await request(ctx.app).post('/api/auth/register').send({
      name: 'Vikram Singh',
      email: 'vikram@example.com',
      password: 'UserPass123!',
    });
    otherUserToken = u2.body.token;
  });

  afterEach(() => {
    ctx.cleanup();
  });

  async function createSampleEvent(overrides = {}) {
    const res = await request(ctx.app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        event_code: `EVT-${Math.random().toString(36).slice(2, 7).toUpperCase()}`,
        name: 'Sunburn Arena',
        venue: 'Mumbai Dome',
        category: 'concert',
        event_date: futureIso(5),
        ticket_price: 1250,
        seats_available: 10,
        ...overrides,
      });
    return res.body.event;
  }

  it('books tickets, decrements seats, snapshots price at booking time, and computes total', async () => {
    const event = await createSampleEvent({ ticket_price: 1250, seats_available: 10 });

    const bookRes = await request(ctx.app)
      .post(`/api/events/${event.id}/book`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ tickets: 3 });

    expect(bookRes.status).toBe(201);
    expect(bookRes.body.booking).toMatchObject({
      event_id: event.id,
      tickets: 3,
      ticket_price_at_booking: 1250,
      total_price: 3750,
      status: 'confirmed',
    });
    expect(bookRes.body.booking.booking_date).toEqual(expect.any(String));

    // Verify seats decremented
    const eventAfter = await request(ctx.app)
      .get(`/api/events/${event.id}`)
      .set('Authorization', `Bearer ${userToken}`);
    expect(eventAfter.body.event.seats_available).toBe(7);

    // Price change later must not alter historical booking record
    await request(ctx.app)
      .put(`/api/events/${event.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ ticket_price: 2000 });

    const myBookings = await request(ctx.app)
      .get('/api/bookings/me')
      .set('Authorization', `Bearer ${userToken}`);
    expect(myBookings.status).toBe(200);
    expect(myBookings.body.bookings).toHaveLength(1);
    expect(myBookings.body.bookings[0].ticket_price_at_booking).toBe(1250);
    expect(myBookings.body.bookings[0].total_price).toBe(3750);
    expect(myBookings.body.bookings[0].event.name).toBe('Sunburn Arena');
  });

  it('rejects invalid ticket counts (0, negative, decimal, non-numeric) without modifying seats', async () => {
    const event = await createSampleEvent({ seats_available: 10 });

    for (const invalid of [0, -2, 1.5, 'two', null]) {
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

  it('rejects booking when requested tickets exceed available seats', async () => {
    const event = await createSampleEvent({ seats_available: 4 });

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

  it('prevents booking past events', async () => {
    const pastEvent = await createSampleEvent({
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
    const event = await createSampleEvent({ seats_available: 5 });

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

  it('cancels a booking by its owner, restores seats, and rejects unauthorized or duplicate cancellation', async () => {
    const event = await createSampleEvent({ seats_available: 10 });

    const bookRes = await request(ctx.app)
      .post(`/api/events/${event.id}/book`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ tickets: 4 });
    const bookingId = bookRes.body.booking.id;

    // Non-owner cannot cancel
    const forbidden = await request(ctx.app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set('Authorization', `Bearer ${otherUserToken}`);
    expect(forbidden.status).toBe(403);

    // Owner cancels successfully
    const cancelRes = await request(ctx.app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set('Authorization', `Bearer ${userToken}`);
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.booking.status).toBe('cancelled');
    expect(cancelRes.body.booking.cancelled_at).toEqual(expect.any(String));

    // Seats restored
    const eventAfterCancel = await request(ctx.app)
      .get(`/api/events/${event.id}`)
      .set('Authorization', `Bearer ${userToken}`);
    expect(eventAfterCancel.body.event.seats_available).toBe(10);

    // Cannot cancel twice
    const duplicateCancel = await request(ctx.app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set('Authorization', `Bearer ${userToken}`);
    expect(duplicateCancel.status).toBe(409);
    expect(duplicateCancel.body.error.message).toMatch(/already cancelled/i);

    const eventAfterDup = await request(ctx.app)
      .get(`/api/events/${event.id}`)
      .set('Authorization', `Bearer ${userToken}`);
    expect(eventAfterDup.body.event.seats_available).toBe(10);
  });

  it('prevents cancelling a booking after the event has already started', async () => {
    const event = await createSampleEvent({ event_date: futureIso(2), seats_available: 10 });

    const bookRes = await request(ctx.app)
      .post(`/api/events/${event.id}/book`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ tickets: 2 });
    const bookingId = bookRes.body.booking.id;

    // Move event date into the past directly in DB to simulate event having started
    ctx.db
      .prepare('UPDATE events SET event_date = ? WHERE id = ?')
      .run(pastIso(1), event.id);

    const cancelRes = await request(ctx.app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set('Authorization', `Bearer ${userToken}`);
    expect(cancelRes.status).toBe(400);
    expect(cancelRes.body.error.message).toMatch(/started|passed/i);
  });

  it('provides admin stats, all events, and recent bookings to admin users only', async () => {
    const upcoming = await createSampleEvent({ seats_available: 10, ticket_price: 500 });
    await createSampleEvent({ event_date: pastIso(3), seats_available: 5, ticket_price: 400 });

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
    expect(recentBookingsRes.body.bookings[0].user_email).toBe('kavya@example.com');
  });
});
