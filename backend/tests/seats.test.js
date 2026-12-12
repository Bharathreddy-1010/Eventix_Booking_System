import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { buildIsolatedTestContext } from './setup/testApp.js';
import { createEventAsAdmin, setupAdminAndUser } from './setup/fixtures.js';
import { createAuthMiddleware } from '../src/middleware/authMiddleware.js';
import { createAuthRouter } from '../src/routes/authRoutes.js';
import { createEventRouter } from '../src/routes/eventRoutes.js';
import { createBookingRouter } from '../src/routes/bookingRoutes.js';
import { createBookingRepository } from '../src/models/bookingRepository.js';
import { createEventRepository } from '../src/models/eventRepository.js';
import { createBookingService } from '../src/services/bookingService.js';
import { createBookingController } from '../src/controllers/bookingController.js';

describe('Seat Management API (POST /api/events/:id/add-seats)', () => {
  let ctx;
  let adminToken;
  let userToken;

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
      };
    });

    ({ adminToken, userToken } = await setupAdminAndUser(ctx.app, ctx.db));
  });

  afterEach(async () => {
    await ctx.cleanup();
  });

  it('requires authentication and forbids non-admin users from adding seats', async () => {
    const event = await createEventAsAdmin(ctx.app, adminToken, { seats_available: 40 });

    const unauth = await request(ctx.app)
      .post(`/api/events/${event.id}/add-seats`)
      .send({ seats: 10 });
    expect(unauth.status).toBe(401);

    const forbidden = await request(ctx.app)
      .post(`/api/events/${event.id}/add-seats`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ seats: 10 });
    expect(forbidden.status).toBe(403);

    const unchanged = await request(ctx.app)
      .get(`/api/events/${event.id}`)
      .set('Authorization', `Bearer ${userToken}`);
    expect(unchanged.body.event.seats_available).toBe(40);
  });

  it('allows admin to add seats and increments both seats_available and total_seats', async () => {
    const event = await createEventAsAdmin(ctx.app, adminToken, { seats_available: 40 });

    const res = await request(ctx.app)
      .post(`/api/events/${event.id}/add-seats`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ seats: 50 });

    expect(res.status).toBe(200);
    expect(res.body.event.seats_available).toBe(90);
    expect(res.body.event.total_seats).toBe(90);
  });

  it('rejects zero, negative, decimal, blank, null, boolean, and unsafe integer seat additions with 400', async () => {
    const event = await createEventAsAdmin(ctx.app, adminToken, { seats_available: 25 });

    for (const invalid of [0, -5, 2.5, '', '   ', null, false, 'abc', 1e25]) {
      const res = await request(ctx.app)
        .post(`/api/events/${event.id}/add-seats`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ seats: invalid });
      expect(res.status).toBe(400);
    }

    const eventAfter = await request(ctx.app)
      .get(`/api/events/${event.id}`)
      .set('Authorization', `Bearer ${userToken}`);
    expect(eventAfter.body.event.seats_available).toBe(25);
    expect(eventAfter.body.event.total_seats).toBe(25);
  });

  it('returns 404 when adding seats to a non-existent event and 400 for invalid event IDs', async () => {
    const missing = await request(ctx.app)
      .post('/api/events/999999/add-seats')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ seats: 15 });
    expect(missing.status).toBe(404);

    const malformed = await request(ctx.app)
      .post('/api/events/bad-id/add-seats')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ seats: 15 });
    expect(malformed.status).toBe(400);
  });

  it('tracks accurate seats_available and total_seats across bookings, seat additions, and cancellations', async () => {
    const event = await createEventAsAdmin(ctx.app, adminToken, { seats_available: 20 });

    const booking1 = await request(ctx.app)
      .post(`/api/events/${event.id}/book`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ tickets: 6 });
    expect(booking1.status).toBe(201);

    const afterAdd = await request(ctx.app)
      .post(`/api/events/${event.id}/add-seats`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ seats: 50 });
    expect(afterAdd.status).toBe(200);
    expect(afterAdd.body.event.seats_available).toBe(64);
    expect(afterAdd.body.event.total_seats).toBe(70);

    const booking2 = await request(ctx.app)
      .post(`/api/events/${event.id}/book`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ tickets: 30 });
    expect(booking2.status).toBe(201);

    const afterCancel = await request(ctx.app)
      .post(`/api/bookings/${booking1.body.booking.id}/cancel`)
      .set('Authorization', `Bearer ${userToken}`);
    expect(afterCancel.status).toBe(200);

    const finalEvent = await request(ctx.app)
      .get(`/api/events/${event.id}`)
      .set('Authorization', `Bearer ${userToken}`);
    expect(finalEvent.body.event.seats_available).toBe(40);
    expect(finalEvent.body.event.total_seats).toBe(70);
  });
});
