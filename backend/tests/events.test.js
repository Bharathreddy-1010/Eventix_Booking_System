import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { buildTestContext } from './helpers/testApp.js';
import { createAuthMiddleware } from '../src/middleware/authMiddleware.js';
import { createAuthRouter } from '../src/routes/authRoutes.js';
import { createEventRouter } from '../src/routes/eventRoutes.js';

function futureIso(daysAhead = 7) {
  return new Date(Date.now() + daysAhead * 24 * 60 * 60 * 1000).toISOString();
}

function pastIso(daysAgo = 2) {
  return new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000).toISOString();
}

describe('Events API (/api/events)', () => {
  let ctx;
  let adminToken;
  let userToken;

  beforeEach(async () => {
    ctx = buildTestContext((db, config) => {
      const authenticate = createAuthMiddleware(config);
      return {
        authRouter: createAuthRouter({ db, config, authenticate }),
        eventRouter: createEventRouter({ db, authenticate }),
      };
    });

    // Seed an admin directly in DB (public signup never creates admins)
    const adminHash = bcrypt.hashSync('AdminPass123!', 10);
    ctx.db
      .prepare('INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)')
      .run('Admin User', 'admin@eventix.com', adminHash, 'admin');

    const adminLogin = await request(ctx.app).post('/api/auth/login').send({
      email: 'admin@eventix.com',
      password: 'AdminPass123!',
    });
    adminToken = adminLogin.body.token;

    const userReg = await request(ctx.app).post('/api/auth/register').send({
      name: 'Regular User',
      email: 'user@eventix.com',
      password: 'UserPass123!',
    });
    userToken = userReg.body.token;
  });

  afterEach(() => {
    ctx.cleanup();
  });

  it('requires authentication for protected event endpoints', async () => {
    const listRes = await request(ctx.app).get('/api/events');
    expect(listRes.status).toBe(401);

    const searchRes = await request(ctx.app).get('/api/events/search?name=rock');
    expect(searchRes.status).toBe(401);

    const createRes = await request(ctx.app).post('/api/events').send({});
    expect(createRes.status).toBe(401);
  });

  it('forbids non-admin users from creating, updating, deleting events, or adding seats', async () => {
    const createRes = await request(ctx.app)
      .post('/api/events')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        event_code: 'CON-101',
        name: 'Indie Night',
        venue: 'Bengaluru Arena',
        category: 'concert',
        event_date: futureIso(5),
        ticket_price: 999,
        seats_available: 100,
      });
    expect(createRes.status).toBe(403);

    const created = await request(ctx.app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        event_code: 'CON-101',
        name: 'Indie Night',
        venue: 'Bengaluru Arena',
        category: 'concert',
        event_date: futureIso(5),
        ticket_price: 999,
        seats_available: 100,
      });
    const eventId = created.body.event.id;

    const updateRes = await request(ctx.app)
      .put(`/api/events/${eventId}`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ name: 'Hacked' });
    expect(updateRes.status).toBe(403);

    const deleteRes = await request(ctx.app)
      .delete(`/api/events/${eventId}`)
      .set('Authorization', `Bearer ${userToken}`);
    expect(deleteRes.status).toBe(403);

    const seatsRes = await request(ctx.app)
      .post(`/api/events/${eventId}/add-seats`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ seats: 25 });
    expect(seatsRes.status).toBe(403);
  });

  it('allows admin to create an event and rejects duplicate event codes', async () => {
    const payload = {
      event_code: 'CONF-2026',
      name: 'AI & Systems Summit',
      description: 'Annual architecture and AI engineering conference',
      venue: 'Hyderabad Convention Center',
      category: 'conference',
      event_date: futureIso(10),
      ticket_price: 1499.5,
      seats_available: 250,
    };

    const res = await request(ctx.app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send(payload);

    expect(res.status).toBe(201);
    expect(res.body.event).toMatchObject({
      id: expect.any(Number),
      event_code: 'CONF-2026',
      name: 'AI & Systems Summit',
      venue: 'Hyderabad Convention Center',
      category: 'conference',
      ticket_price: 1499.5,
      seats_available: 250,
      total_seats: 250,
    });

    const dupRes = await request(ctx.app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ ...payload, event_code: 'conf-2026', name: 'Another Summit' });

    expect(dupRes.status).toBe(409);
    expect(dupRes.body.error.message).toMatch(/event code/i);
  });

  it('validates category, ticket_price, seats_available, and event_date on creation', async () => {
    const res = await request(ctx.app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        event_code: 'BAD-01',
        name: 'Bad Event',
        venue: 'Nowhere',
        category: 'invalid-category',
        event_date: futureIso(3),
        ticket_price: -10,
        seats_available: 1.5,
      });

    expect(res.status).toBe(400);
  });

  it('lists only upcoming events via GET /api/events', async () => {
    await request(ctx.app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        event_code: 'PAST-01',
        name: 'Yesterday Concert',
        venue: 'Old Hall',
        category: 'concert',
        event_date: pastIso(2),
        ticket_price: 500,
        seats_available: 50,
      });

    await request(ctx.app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        event_code: 'UP-01',
        name: 'Future Symphony',
        venue: 'Grand Theatre',
        category: 'theatre',
        event_date: futureIso(4),
        ticket_price: 1200,
        seats_available: 80,
      });

    const res = await request(ctx.app)
      .get('/api/events')
      .set('Authorization', `Bearer ${userToken}`);

    expect(res.status).toBe(200);
    expect(res.body.events).toHaveLength(1);
    expect(res.body.events[0].event_code).toBe('UP-01');
  });

  it('searches events by name, venue, category, date range, and price range', async () => {
    const eventsToSeed = [
      {
        event_code: 'EVT-A',
        name: 'Arijit Singh Live',
        venue: 'Bengaluru Palace',
        category: 'concert',
        event_date: futureIso(5),
        ticket_price: 1500,
        seats_available: 200,
      },
      {
        event_code: 'EVT-B',
        name: 'India vs Australia T20',
        venue: 'Ahmedabad Stadium',
        category: 'sports',
        event_date: futureIso(15),
        ticket_price: 3000,
        seats_available: 500,
      },
      {
        event_code: 'EVT-C',
        name: 'Hamlet Modern Stage',
        venue: 'Mumbai Theatre',
        category: 'theatre',
        event_date: futureIso(25),
        ticket_price: 800,
        seats_available: 90,
      },
    ];

    for (const evt of eventsToSeed) {
      await request(ctx.app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(evt);
    }

    const byName = await request(ctx.app)
      .get('/api/events/search?name=Arijit')
      .set('Authorization', `Bearer ${userToken}`);
    expect(byName.status).toBe(200);
    expect(byName.body.events.map((e) => e.event_code)).toEqual(['EVT-A']);

    const byVenueAndCategory = await request(ctx.app)
      .get('/api/events/search?venue=Ahmedabad&category=sports')
      .set('Authorization', `Bearer ${userToken}`);
    expect(byVenueAndCategory.body.events.map((e) => e.event_code)).toEqual(['EVT-B']);

    const byPriceRange = await request(ctx.app)
      .get('/api/events/search?min_price=700&max_price=1600')
      .set('Authorization', `Bearer ${userToken}`);
    expect(byPriceRange.body.events.map((e) => e.event_code).sort()).toEqual(['EVT-A', 'EVT-C']);

    const dateFrom = futureIso(10);
    const dateTo = futureIso(20);
    const byDateRange = await request(ctx.app)
      .get(`/api/events/search?date_from=${encodeURIComponent(dateFrom)}&date_to=${encodeURIComponent(dateTo)}`)
      .set('Authorization', `Bearer ${userToken}`);
    expect(byDateRange.body.events.map((e) => e.event_code)).toEqual(['EVT-B']);
  });

  it('updates event details, checks unique event code on update, adds seats, and deletes events', async () => {
    const e1 = await request(ctx.app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        event_code: 'UPD-01',
        name: 'Original Name',
        venue: 'Venue A',
        category: 'concert',
        event_date: futureIso(6),
        ticket_price: 500,
        seats_available: 40,
      });

    const e2 = await request(ctx.app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        event_code: 'UPD-02',
        name: 'Second Event',
        venue: 'Venue B',
        category: 'sports',
        event_date: futureIso(8),
        ticket_price: 700,
        seats_available: 60,
      });

    const id1 = e1.body.event.id;

    // Colliding event_code update rejected
    const collision = await request(ctx.app)
      .put(`/api/events/${id1}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ event_code: 'UPD-02' });
    expect(collision.status).toBe(409);

    // Valid update keeping same code
    const updated = await request(ctx.app)
      .put(`/api/events/${id1}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ event_code: 'UPD-01', name: 'Updated Concert Name', ticket_price: 650 });
    expect(updated.status).toBe(200);
    expect(updated.body.event.name).toBe('Updated Concert Name');
    expect(updated.body.event.ticket_price).toBe(650);

    // Add seats
    const invalidSeats = await request(ctx.app)
      .post(`/api/events/${id1}/add-seats`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ seats: 0 });
    expect(invalidSeats.status).toBe(400);

    const addedSeats = await request(ctx.app)
      .post(`/api/events/${id1}/add-seats`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ seats: 50 });
    expect(addedSeats.status).toBe(200);
    expect(addedSeats.body.event.seats_available).toBe(90);
    expect(addedSeats.body.event.total_seats).toBe(90);

    // Delete event
    const delRes = await request(ctx.app)
      .delete(`/api/events/${e2.body.event.id}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(delRes.status).toBe(200);

    const getDeleted = await request(ctx.app)
      .get(`/api/events/${e2.body.event.id}`)
      .set('Authorization', `Bearer ${userToken}`);
    expect(getDeleted.status).toBe(404);
  });
});
