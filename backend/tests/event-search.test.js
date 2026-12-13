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

describe('Event Search & Filtering API (/api/events/search)', () => {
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

    await createEventAsAdmin(ctx.app, adminToken, {
      event_code: 'SRCH-PAST',
      name: 'Arijit Retro Classics',
      venue: 'Bengaluru Palace',
      category: 'concert',
      event_date: pastIso(3),
      ticket_price: 1200,
      seats_available: 100,
    });

    await createEventAsAdmin(ctx.app, adminToken, {
      event_code: 'SRCH-01',
      name: 'Arijit Singh Live',
      venue: 'Bengaluru Palace',
      category: 'concert',
      event_date: futureIso(5),
      ticket_price: 1500,
      seats_available: 200,
    });

    await createEventAsAdmin(ctx.app, adminToken, {
      event_code: 'SRCH-02',
      name: 'India vs Australia T20',
      venue: 'Ahmedabad Stadium',
      category: 'sports',
      event_date: futureIso(15),
      ticket_price: 3000,
      seats_available: 500,
    });

    await createEventAsAdmin(ctx.app, adminToken, {
      event_code: 'SRCH-03',
      name: 'Hamlet Modern Stage',
      venue: 'Mumbai Theatre',
      category: 'theatre',
      event_date: futureIso(25),
      ticket_price: 800,
      seats_available: 90,
    });

    await createEventAsAdmin(ctx.app, adminToken, {
      event_code: 'SRCH-04',
      name: 'Bengaluru AI Engineering Summit',
      venue: 'Bengaluru Tech Hub',
      category: 'conference',
      event_date: futureIso(30),
      ticket_price: 2200,
      seats_available: 150,
    });
  });

  afterEach(async () => {
    await ctx.cleanup();
  });

  it('allows public search and filtering of upcoming events without authentication', async () => {
    const res = await request(ctx.app).get('/api/events/search?name=Arijit');
    expect(res.status).toBe(200);
    expect(res.body.events.map((event) => event.event_code)).toEqual(['SRCH-01']);
  });

  it('excludes past events from search results even when filters match', async () => {
    const res = await request(ctx.app)
      .get('/api/events/search?name=Arijit&category=concert')
      .set('Authorization', `Bearer ${userToken}`);

    expect(res.status).toBe(200);
    expect(res.body.events.map((event) => event.event_code)).toEqual(['SRCH-01']);
  });

  it('filters by event name (name or q) and venue case-insensitively', async () => {
    const byName = await request(ctx.app)
      .get('/api/events/search?name=hamlet')
      .set('Authorization', `Bearer ${userToken}`);
    expect(byName.status).toBe(200);
    expect(byName.body.events.map((event) => event.event_code)).toEqual(['SRCH-03']);

    const byAliasQ = await request(ctx.app)
      .get('/api/events/search?q=arijit')
      .set('Authorization', `Bearer ${userToken}`);
    expect(byAliasQ.status).toBe(200);
    expect(byAliasQ.body.events.map((event) => event.event_code)).toEqual(['SRCH-01']);

    const byVenue = await request(ctx.app)
      .get('/api/events/search?venue=bengaluru')
      .set('Authorization', `Bearer ${userToken}`);
    expect(byVenue.status).toBe(200);
    expect(byVenue.body.events.map((event) => event.event_code)).toEqual(['SRCH-01', 'SRCH-04']);
  });

  it('filters by category, treats ALL case-insensitively as unfiltered, and rejects invalid categories', async () => {
    const sportsRes = await request(ctx.app)
      .get('/api/events/search?category=SPORTS')
      .set('Authorization', `Bearer ${userToken}`);
    expect(sportsRes.status).toBe(200);
    expect(sportsRes.body.events.map((event) => event.event_code)).toEqual(['SRCH-02']);

    const allRes = await request(ctx.app)
      .get('/api/events/search?category=ALL')
      .set('Authorization', `Bearer ${userToken}`);
    expect(allRes.status).toBe(200);
    expect(allRes.body.events).toHaveLength(4);

    const invalidCatRes = await request(ctx.app)
      .get('/api/events/search?category=unknown')
      .set('Authorization', `Bearer ${userToken}`);
    expect(invalidCatRes.status).toBe(400);
  });

  it('filters by inclusive price range, date range, and combined parameters', async () => {
    const byPrice = await request(ctx.app)
      .get('/api/events/search?min_price=800&max_price=1500')
      .set('Authorization', `Bearer ${userToken}`);
    expect(byPrice.status).toBe(200);
    expect(byPrice.body.events.map((event) => event.event_code)).toEqual(['SRCH-01', 'SRCH-03']);

    const dateFrom = encodeURIComponent(futureIso(10));
    const dateTo = encodeURIComponent(futureIso(26));
    const byDate = await request(ctx.app)
      .get(`/api/events/search?date_from=${dateFrom}&date_to=${dateTo}`)
      .set('Authorization', `Bearer ${userToken}`);
    expect(byDate.status).toBe(200);
    expect(byDate.body.events.map((event) => event.event_code)).toEqual(['SRCH-02', 'SRCH-03']);

    const combined = await request(ctx.app)
      .get('/api/events/search?venue=Bengaluru&category=conference&min_price=2000')
      .set('Authorization', `Bearer ${userToken}`);
    expect(combined.status).toBe(200);
    expect(combined.body.events.map((event) => event.event_code)).toEqual(['SRCH-04']);
  });

  it('rejects inverted price/date ranges and malformed search filter parameters with 400', async () => {
    const invertedPrice = await request(ctx.app)
      .get('/api/events/search?min_price=2500&max_price=1000')
      .set('Authorization', `Bearer ${userToken}`);
    expect(invertedPrice.status).toBe(400);

    const invertedDate = await request(ctx.app)
      .get(
        `/api/events/search?date_from=${encodeURIComponent(futureIso(20))}&date_to=${encodeURIComponent(futureIso(5))}`
      )
      .set('Authorization', `Bearer ${userToken}`);
    expect(invertedDate.status).toBe(400);

    const badPrice = await request(ctx.app)
      .get('/api/events/search?min_price=-50')
      .set('Authorization', `Bearer ${userToken}`);
    expect(badPrice.status).toBe(400);

    const badDate = await request(ctx.app)
      .get('/api/events/search?date_from=not-a-date')
      .set('Authorization', `Bearer ${userToken}`);
    expect(badDate.status).toBe(400);
  });
});
