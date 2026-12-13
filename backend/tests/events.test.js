import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { buildIsolatedTestContext } from './setup/testApp.js';
import {
  buildEventPayload,
  createEventAsAdmin,
  futureIso,
  pastIso,
  setupAdminAndUser,
} from './setup/fixtures.js';
import { createAuthMiddleware } from '../src/middleware/authMiddleware.js';
import { createAuthRouter } from '../src/routes/authRoutes.js';
import { createEventRouter } from '../src/routes/eventRoutes.js';

describe('Events API (/api/events)', () => {
  let ctx;
  let adminToken;
  let userToken;

  beforeEach(async () => {
    ctx = await buildIsolatedTestContext((db, config) => {
      const authenticate = createAuthMiddleware(config);
      return {
        authRouter: createAuthRouter({ db, config, authenticate }),
        eventRouter: createEventRouter({ db, authenticate }),
      };
    });

    ({ adminToken, userToken } = await setupAdminAndUser(ctx.app, ctx.db));
  });

  afterEach(async () => {
    await ctx.cleanup();
  });

  describe('Authentication & Role Authorization', () => {
    it('allows public event discovery while requiring authentication for mutations and booking', async () => {
      const event = await createEventAsAdmin(ctx.app, adminToken, {
        event_code: 'PUB-101',
        name: 'Public Access Check',
      });

      const listRes = await request(ctx.app).get('/api/events');
      expect(listRes.status).toBe(200);
      expect(listRes.body.events.some((e) => e.id === event.id)).toBe(true);

      const searchRes = await request(ctx.app).get('/api/events/search?name=Public');
      expect(searchRes.status).toBe(200);
      expect(searchRes.body.events.map((e) => e.id)).toContain(event.id);

      const detailRes = await request(ctx.app).get(`/api/events/${event.id}`);
      expect(detailRes.status).toBe(200);
      expect(detailRes.body.event.id).toBe(event.id);

      const createRes = await request(ctx.app).post('/api/events').send({});
      expect(createRes.status).toBe(401);

      const updateRes = await request(ctx.app).put(`/api/events/${event.id}`).send({ name: 'X' });
      expect(updateRes.status).toBe(401);

      const deleteRes = await request(ctx.app).delete(`/api/events/${event.id}`);
      expect(deleteRes.status).toBe(401);

      const seatsRes = await request(ctx.app)
        .post(`/api/events/${event.id}/add-seats`)
        .send({ seats: 10 });
      expect(seatsRes.status).toBe(401);
    });

    it('forbids non-admin users from creating, updating, deleting events, or adding seats', async () => {
      const payload = buildEventPayload({ event_code: 'CON-101', name: 'Indie Night' });
      const createRes = await request(ctx.app)
        .post('/api/events')
        .set('Authorization', `Bearer ${userToken}`)
        .send(payload);
      expect(createRes.status).toBe(403);

      const event = await createEventAsAdmin(ctx.app, adminToken, {
        event_code: 'CON-101',
        name: 'Indie Night',
      });

      const updateRes = await request(ctx.app)
        .put(`/api/events/${event.id}`)
        .set('Authorization', `Bearer ${userToken}`)
        .send({ name: 'Hacked' });
      expect(updateRes.status).toBe(403);

      const deleteRes = await request(ctx.app)
        .delete(`/api/events/${event.id}`)
        .set('Authorization', `Bearer ${userToken}`);
      expect(deleteRes.status).toBe(403);

      const seatsRes = await request(ctx.app)
        .post(`/api/events/${event.id}/add-seats`)
        .set('Authorization', `Bearer ${userToken}`)
        .send({ seats: 25 });
      expect(seatsRes.status).toBe(403);
    });
  });

  describe('Event Creation & Unique Code Validation (POST /api/events)', () => {
    it('allows admin to create an event and rejects duplicate event codes case-insensitively with 409', async () => {
      const payload = buildEventPayload({
        event_code: 'CONF-2026',
        name: 'AI & Systems Summit',
        description: 'Annual architecture and AI engineering conference',
        venue: 'Hyderabad Convention Center',
        category: 'conference',
        event_date: futureIso(10),
        ticket_price: 1499.5,
        seats_available: 250,
      });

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
        .send(
          buildEventPayload({
            event_code: 'BAD-01',
            category: 'invalid-category',
            ticket_price: -10,
            seats_available: 1.5,
          })
        );
      expect(res.status).toBe(400);

      const blankFieldsRes = await request(ctx.app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(
          buildEventPayload({
            event_code: '   ',
            name: '   ',
            venue: '   ',
          })
        );
      expect(blankFieldsRes.status).toBe(400);

      const invalidDateRes = await request(ctx.app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(buildEventPayload({ event_date: 'not-a-real-date' }));
      expect(invalidDateRes.status).toBe(400);
    });

    it('rejects empty-string, null, or boolean ticket_price and seats_available values with 400', async () => {
      const invalidInputs = [
        { ticket_price: '' },
        { ticket_price: null },
        { ticket_price: false },
        { seats_available: '' },
        { seats_available: null },
        { seats_available: true },
      ];

      for (let i = 0; i < invalidInputs.length; i += 1) {
        const res = await request(ctx.app)
          .post('/api/events')
          .set('Authorization', `Bearer ${adminToken}`)
          .send(
            buildEventPayload({
              event_code: `BAD-NUM-${i}`,
              ...invalidInputs[i],
            })
          );

        expect(res.status).toBe(400);
      }
    });
  });

  describe('Upcoming Events Listing & Details (GET /api/events, GET /api/events/:id)', () => {
    it('lists only upcoming events ordered chronologically via GET /api/events', async () => {
      await createEventAsAdmin(ctx.app, adminToken, {
        event_code: 'PAST-01',
        name: 'Yesterday Concert',
        venue: 'Old Hall',
        category: 'concert',
        event_date: pastIso(2),
        ticket_price: 500,
        seats_available: 50,
      });

      await createEventAsAdmin(ctx.app, adminToken, {
        event_code: 'UP-LATE',
        name: 'Later Symphony',
        venue: 'Grand Theatre',
        category: 'theatre',
        event_date: futureIso(12),
        ticket_price: 1200,
        seats_available: 80,
      });

      await createEventAsAdmin(ctx.app, adminToken, {
        event_code: 'UP-EARLY',
        name: 'Earlier Symphony',
        venue: 'Grand Theatre',
        category: 'theatre',
        event_date: futureIso(4),
        ticket_price: 1000,
        seats_available: 80,
      });

      const res = await request(ctx.app).get('/api/events');

      expect(res.status).toBe(200);
      expect(res.body.events.map((event) => event.event_code)).toEqual(['UP-EARLY', 'UP-LATE']);
    });

    it('returns event details publicly for valid IDs and 404 for unknown event IDs', async () => {
      const event = await createEventAsAdmin(ctx.app, adminToken, { event_code: 'DET-01' });

      const foundRes = await request(ctx.app).get(`/api/events/${event.id}`);
      expect(foundRes.status).toBe(200);
      expect(foundRes.body.event.id).toBe(event.id);

      const missingRes = await request(ctx.app).get('/api/events/999999');
      expect(missingRes.status).toBe(404);
    });
  });

  describe('Event Update & Deletion (PUT /api/events/:id, DELETE /api/events/:id)', () => {
    it('updates event details, checks unique event code case-insensitively, and rejects invalid numeric updates', async () => {
      const e1 = await createEventAsAdmin(ctx.app, adminToken, {
        event_code: 'UPD-01',
        name: 'Original Name',
        venue: 'Venue A',
        category: 'concert',
        event_date: futureIso(6),
        ticket_price: 500,
        seats_available: 40,
      });

      await createEventAsAdmin(ctx.app, adminToken, {
        event_code: 'UPD-02',
        name: 'Second Event',
        venue: 'Venue B',
        category: 'sports',
        event_date: futureIso(8),
        ticket_price: 700,
        seats_available: 60,
      });

      const collision = await request(ctx.app)
        .put(`/api/events/${e1.id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ event_code: 'upd-02' });
      expect(collision.status).toBe(409);

      const emptyPriceUpdate = await request(ctx.app)
        .put(`/api/events/${e1.id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ ticket_price: '' });
      expect(emptyPriceUpdate.status).toBe(400);

      const nullSeatsUpdate = await request(ctx.app)
        .put(`/api/events/${e1.id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ seats_available: null });
      expect(nullSeatsUpdate.status).toBe(400);

      const updated = await request(ctx.app)
        .put(`/api/events/${e1.id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ event_code: 'UPD-01', name: 'Updated Concert Name', ticket_price: 650 });
      expect(updated.status).toBe(200);
      expect(updated.body.event.name).toBe('Updated Concert Name');
      expect(updated.body.event.ticket_price).toBe(650);
    });

    it('deletes events cleanly and returns 404 when updating or deleting non-existent events', async () => {
      const event = await createEventAsAdmin(ctx.app, adminToken, { event_code: 'DEL-01' });

      const delRes = await request(ctx.app)
        .delete(`/api/events/${event.id}`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(delRes.status).toBe(200);

      const getDeleted = await request(ctx.app)
        .get(`/api/events/${event.id}`)
        .set('Authorization', `Bearer ${userToken}`);
      expect(getDeleted.status).toBe(404);

      const updateMissing = await request(ctx.app)
        .put(`/api/events/${event.id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'Ghost Event' });
      expect(updateMissing.status).toBe(404);

      const deleteMissing = await request(ctx.app)
        .delete(`/api/events/${event.id}`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(deleteMissing.status).toBe(404);
    });
  });
});
