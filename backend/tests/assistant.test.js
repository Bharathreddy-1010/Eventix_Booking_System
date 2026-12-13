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
import { createAssistantRouter } from '../src/routes/assistantRoutes.js';
import { createBookingRepository } from '../src/models/bookingRepository.js';
import { createEventRepository } from '../src/models/eventRepository.js';
import { createBookingService } from '../src/services/bookingService.js';
import { createBookingController } from '../src/controllers/bookingController.js';

describe('AI Chatbot Assistant API (/api/assistant/chat)', () => {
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
        assistantRouter: createAssistantRouter({ db, authenticate, config }),
      };
    });

    ({ adminToken, userToken } = await setupAdminAndUser(ctx.app, ctx.db));

    const otherReg = await request(ctx.app).post('/api/auth/register').send({
      name: 'Neha Sharma',
      email: 'neha@example.com',
      password: 'UserPass123!',
    });
    otherUserToken = otherReg.body.token;
  });

  afterEach(async () => {
    await ctx.cleanup();
  });

  it('rejects unauthenticated requests and blank messages', async () => {
    const unauth = await request(ctx.app)
      .post('/api/assistant/chat')
      .send({ message: 'show upcoming events' });
    expect(unauth.status).toBe(401);

    const blank = await request(ctx.app)
      .post('/api/assistant/chat')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ message: '   ' });
    expect(blank.status).toBe(400);
    expect(blank.body.error.code).toBe('BAD_REQUEST');

    const greeting = await request(ctx.app)
      .post('/api/assistant/chat')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ message: 'help' });
    expect(greeting.status).toBe(200);
    expect(greeting.body.reply).toContain('NaviBoo');
  });

  it('discovers and filters upcoming events by category, venue, and max price', async () => {
    await createEventAsAdmin(ctx.app, adminToken, {
      event_code: 'CON-BLR-01',
      name: 'Arijit Singh Symphony Live',
      venue: 'NICE Grounds, Bengaluru',
      category: 'concert',
      ticket_price: 1499,
      seats_available: 120,
    });
    await createEventAsAdmin(ctx.app, adminToken, {
      event_code: 'SPT-MUM-01',
      name: 'Mumbai Derby Final',
      venue: 'Wankhede Stadium, Mumbai',
      category: 'sports',
      ticket_price: 2999,
      seats_available: 80,
    });

    const res = await request(ctx.app)
      .post('/api/assistant/chat')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ message: 'Find music concerts in Bengaluru under 2000' });

    expect(res.status).toBe(200);
    expect(res.body.intent).toBe('search_events');
    expect(res.body.data.events).toHaveLength(1);
    expect(res.body.data.events[0].event_code).toBe('CON-BLR-01');
  });

  it('resolves navigation intents and blocks non-admins from navigating to /admin', async () => {
    const bookingsNav = await request(ctx.app)
      .post('/api/assistant/chat')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ message: 'Take me to my bookings page' });

    expect(bookingsNav.status).toBe(200);
    expect(bookingsNav.body.intent).toBe('navigate');
    expect(bookingsNav.body.action.path).toBe('/bookings');

    const event = await createEventAsAdmin(ctx.app, adminToken, {
      event_code: 'CNF-2027-DES',
      name: 'Design Summit 2027',
      category: 'conference',
    });

    const eventNav = await request(ctx.app)
      .post('/api/assistant/chat')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ message: 'Open Design Summit 2027 details' });

    expect(eventNav.status).toBe(200);
    expect(eventNav.body.intent).toBe('navigate');
    expect(eventNav.body.action.path).toBe(`/events/${event.id}`);

    const userAdminNav = await request(ctx.app)
      .post('/api/assistant/chat')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ message: 'Open admin dashboard' });
    expect(userAdminNav.status).toBe(403);

    const adminNav = await request(ctx.app)
      .post('/api/assistant/chat')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ message: 'Open admin dashboard' });
    expect(adminNav.status).toBe(200);
    expect(adminNav.body.action.path).toBe('/admin');
  });

  it('books tickets atomically by event name/code and supports clarification when quantity is omitted', async () => {
    const event = await createEventAsAdmin(ctx.app, adminToken, {
      event_code: 'CON-2027-ARJ',
      name: 'Arijit Live Arena',
      ticket_price: 1500,
      seats_available: 10,
    });

    const directBook = await request(ctx.app)
      .post('/api/assistant/chat')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ message: 'Book 3 tickets for Arijit Live Arena' });

    expect(directBook.status).toBe(200);
    expect(directBook.body.intent).toBe('book_tickets');
    expect(directBook.body.data.booking.tickets).toBe(3);
    expect(directBook.body.data.booking.total_price).toBe(4500);
    expect(directBook.body.action.refresh).toContain('bookings');

    const clarify = await request(ctx.app)
      .post('/api/assistant/chat')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ message: 'Book tickets for CON-2027-ARJ' });

    expect(clarify.status).toBe(200);
    expect(clarify.body.intent).toBe('clarify_booking');
    expect(clarify.body.pendingAction.eventId).toBe(event.id);

    const followUp = await request(ctx.app)
      .post('/api/assistant/chat')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        message: '2',
        context: { pendingAction: clarify.body.pendingAction },
      });

    expect(followUp.status).toBe(200);
    expect(followUp.body.intent).toBe('book_tickets');
    expect(followUp.body.data.booking.tickets).toBe(2);

    const afterEvent = await request(ctx.app)
      .get(`/api/events/${event.id}`)
      .set('Authorization', `Bearer ${userToken}`);
    expect(afterEvent.body.event.seats_available).toBe(5);
  });

  it('enforces insufficient seat and past event checks during chatbot booking', async () => {
    const smallEvent = await createEventAsAdmin(ctx.app, adminToken, {
      event_code: 'THT-SMALL-1',
      name: 'Intimate Theatre Night',
      category: 'theatre',
      seats_available: 2,
    });

    const tooMany = await request(ctx.app)
      .post('/api/assistant/chat')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ message: `Book 5 tickets for event ${smallEvent.id}` });
    expect(tooMany.status).toBe(409);

    const pastEvent = await createEventAsAdmin(ctx.app, adminToken, {
      event_code: 'OLD-SHOW-1',
      name: 'Retro Concert',
      event_date: pastIso(2),
      seats_available: 20,
    });

    const pastAttempt = await request(ctx.app)
      .post('/api/assistant/chat')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ message: `Book 1 ticket for event ${pastEvent.id}` });
    expect(pastAttempt.status).toBe(400);
  });

  it('tracks bookings and cancels owned bookings while restoring seats and enforcing ownership', async () => {
    const event = await createEventAsAdmin(ctx.app, adminToken, {
      event_code: 'SPT-IND-99',
      name: 'India vs England ODI',
      category: 'sports',
      ticket_price: 2000,
      seats_available: 12,
    });

    const booked = await request(ctx.app)
      .post('/api/assistant/chat')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ message: 'Reserve 4 tickets for SPT-IND-99' });
    const bookingId = booked.body.data.booking.id;

    const tracked = await request(ctx.app)
      .post('/api/assistant/chat')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ message: `Track booking #${bookingId}` });
    expect(tracked.status).toBe(200);
    expect(tracked.body.intent).toBe('track_bookings');
    expect(tracked.body.data.bookings).toHaveLength(1);
    expect(tracked.body.data.bookings[0].status).toBe('confirmed');
    expect(tracked.body.reply).toContain('India vs England ODI');

    const forbiddenCancel = await request(ctx.app)
      .post('/api/assistant/chat')
      .set('Authorization', `Bearer ${otherUserToken}`)
      .send({ message: `Cancel booking #${bookingId}` });
    expect(forbiddenCancel.status).toBe(403);

    const cancelled = await request(ctx.app)
      .post('/api/assistant/chat')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ message: `Cancel booking #${bookingId}` });
    expect(cancelled.status).toBe(200);
    expect(cancelled.body.intent).toBe('cancel_booking');
    expect(cancelled.body.data.booking.status).toBe('cancelled');

    const afterCancel = await request(ctx.app)
      .get(`/api/events/${event.id}`)
      .set('Authorization', `Bearer ${userToken}`);
    expect(afterCancel.body.event.seats_available).toBe(12);
  });

  it('allows admin to create events, add seats, update, delete, and query analytics while rejecting non-admins with 403', async () => {
    const nonAdminCreate = await request(ctx.app)
      .post('/api/assistant/chat')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        message: `Create event Jazz Gala, code CON-2027-JAZ, category concert, venue Blue Note, date ${futureIso(20)}, price 1200, seats 80`,
      });
    expect(nonAdminCreate.status).toBe(403);

    const nonAdminStats = await request(ctx.app)
      .post('/api/assistant/chat')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ message: 'Show admin stats' });
    expect(nonAdminStats.status).toBe(403);

    const createRes = await request(ctx.app)
      .post('/api/assistant/chat')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        message: `Create event Jazz Gala, code CON-2027-JAZ, category concert, venue Blue Note Bengaluru, date ${futureIso(20)}, price 1200, seats 80`,
      });

    expect(createRes.status).toBe(200);
    expect(createRes.body.intent).toBe('admin_create_event');
    expect(createRes.body.data.event.event_code).toBe('CON-2027-JAZ');
    const createdId = createRes.body.data.event.id;

    const addSeatsRes = await request(ctx.app)
      .post('/api/assistant/chat')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ message: `Add 40 seats to event ${createdId}` });
    expect(addSeatsRes.status).toBe(200);
    expect(addSeatsRes.body.intent).toBe('admin_add_seats');
    expect(addSeatsRes.body.data.event.seats_available).toBe(120);

    const updateRes = await request(ctx.app)
      .post('/api/assistant/chat')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ message: `Update event ${createdId} price to 1599` });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.intent).toBe('admin_update_event');
    expect(updateRes.body.data.event.ticket_price).toBe(1599);

    const statsRes = await request(ctx.app)
      .post('/api/assistant/chat')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ message: 'Show admin stats' });
    expect(statsRes.status).toBe(200);
    expect(statsRes.body.intent).toBe('admin_stats');
    expect(statsRes.body.data.stats.total_events).toBe(1);
    expect(statsRes.body.reply).toContain('0 tickets sold');
    expect(statsRes.body.reply).not.toContain('undefined');

    const deleteRes = await request(ctx.app)
      .post('/api/assistant/chat')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ message: `Delete event ${createdId}` });
    expect(deleteRes.status).toBe(200);
    expect(deleteRes.body.intent).toBe('admin_delete_event');
  });

  it('supports multi-turn guided event creation for admins when fields are missing initially', async () => {
    const startCreate = await request(ctx.app)
      .post('/api/assistant/chat')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ message: 'Create a new concert event called Midnight Indie' });

    expect(startCreate.status).toBe(200);
    expect(startCreate.body.intent).toBe('clarify_create_event');
    expect(startCreate.body.pendingAction.type).toBe('admin_create_event');
    expect(startCreate.body.pendingAction.missingFields.length).toBeGreaterThan(0);

    const finishCreate = await request(ctx.app)
      .post('/api/assistant/chat')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        message: `code CON-2027-MID, venue Courtyard Bengaluru, date ${futureIso(30)}, price 899, seats 150`,
        context: { pendingAction: startCreate.body.pendingAction },
      });

    expect(finishCreate.status).toBe(200);
    expect(finishCreate.body.intent).toBe('admin_create_event');
    expect(finishCreate.body.data.event.name).toBe('Midnight Indie');
    expect(finishCreate.body.data.event.event_code).toBe('CON-2027-MID');
  });

  it('uses Groq API for NLU intent parsing and natural responses when GROQ_API_KEY is configured, and falls back cleanly on error', async () => {
    const event = await createEventAsAdmin(ctx.app, adminToken, {
      event_code: 'THT-GROQ-1',
      name: 'Royal Shakespeare Night',
      category: 'theatre',
      ticket_price: 1250,
      seats_available: 15,
    });

    const groqCalls = [];
    const mockFetch = async (url, init) => {
      groqCalls.push({ url, init });
      return {
        ok: true,
        status: 200,
        json: async () => ({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  intent: 'book_tickets',
                  parameters: {
                    event_code: 'THT-GROQ-1',
                    quantity: 2,
                  },
                  reply: 'Reserved two seats for Royal Shakespeare Night via NaviBoo.',
                }),
              },
            },
          ],
        }),
      };
    };

    const groqCtx = await buildIsolatedTestContext((db, config) => {
      const authenticate = createAuthMiddleware(config);
      return {
        authRouter: createAuthRouter({ db, config, authenticate }),
        eventRouter: createEventRouter({ db, authenticate }),
        assistantRouter: createAssistantRouter({
          db,
          authenticate,
          config: {
            ...config,
            groqApiKey: 'test-groq-key',
            groqModel: 'openai/gpt-oss-120b',
          },
          fetchFn: mockFetch,
        }),
      };
    });

    try {
      const { adminToken: gAdmin, userToken: gUser } = await setupAdminAndUser(
        groqCtx.app,
        groqCtx.db
      );
      await createEventAsAdmin(groqCtx.app, gAdmin, {
        event_code: 'THT-GROQ-1',
        name: 'Royal Shakespeare Night',
        category: 'theatre',
        ticket_price: 1250,
        seats_available: 15,
      });

      const res = await request(groqCtx.app)
        .post('/api/assistant/chat')
        .set('Authorization', `Bearer ${gUser}`)
        .send({ message: 'Please grab me a pair of seats for that Shakespeare play!' });

      expect(res.status).toBe(200);
      expect(groqCalls.length).toBeGreaterThanOrEqual(1);
      expect(groqCalls[0].url).toBe('https://api.groq.com/openai/v1/chat/completions');
      expect(groqCalls[0].init.headers.Authorization).toBe('Bearer test-groq-key');
      const sentBody = JSON.parse(groqCalls[0].init.body);
      expect(sentBody.model).toBe('openai/gpt-oss-120b');
      expect(sentBody.reasoning_effort).toBe('low');
      expect(res.body.intent).toBe('book_tickets');
      expect(res.body.provider).toBe('groq');
      expect(res.body.data.booking.tickets).toBe(2);
      expect(res.body.reply).toContain('Reserved two seats');

      const failingFetch = async () => {
        throw new Error('Groq network timeout');
      };

      const fallbackCtx = await buildIsolatedTestContext((db, config) => {
        const authenticate = createAuthMiddleware(config);
        return {
          authRouter: createAuthRouter({ db, config, authenticate }),
          assistantRouter: createAssistantRouter({
            db,
            authenticate,
            config: { ...config, groqApiKey: 'test-groq-key' },
            fetchFn: failingFetch,
          }),
        };
      });

      try {
        const { userToken: fUser } = await setupAdminAndUser(fallbackCtx.app, fallbackCtx.db);
        const fallbackRes = await request(fallbackCtx.app)
          .post('/api/assistant/chat')
          .set('Authorization', `Bearer ${fUser}`)
          .send({ message: 'Take me to my bookings' });

        expect(fallbackRes.status).toBe(200);
        expect(fallbackRes.body.intent).toBe('navigate');
        expect(fallbackRes.body.action.path).toBe('/bookings');
        expect(fallbackRes.body.provider).toBe('local');
        expect(fallbackRes.body.groqStatus).toBe('network_error');
      } finally {
        await fallbackCtx.cleanup();
      }
    } finally {
      await groqCtx.cleanup();
    }

    expect(event.id).toBeGreaterThan(0);
  });

  it('merges missing deterministic parameters when Groq returns only intent and exposes non-secret groq status on /api/health', async () => {
    const healthDisabled = await request(ctx.app).get('/api/health');
    expect(healthDisabled.status).toBe(200);
    expect(healthDisabled.body.groqEnabled).toBe(false);

    const partialGroqFetch = async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        choices: [
          {
            message: {
              content: JSON.stringify({ intent: 'book_tickets' }),
            },
          },
        ],
      }),
    });

    const partialCtx = await buildIsolatedTestContext((db, config) => {
      const authenticate = createAuthMiddleware(config);
      return {
        authRouter: createAuthRouter({ db, config, authenticate }),
        eventRouter: createEventRouter({ db, authenticate }),
        assistantRouter: createAssistantRouter({
          db,
          authenticate,
          config: { ...config, groqApiKey: ' "gsk-quoted-test" ', groqModel: 'openai/gpt-oss-120b' },
          fetchFn: partialGroqFetch,
        }),
      };
    });

    try {
      const { adminToken: pAdmin, userToken: pUser } = await setupAdminAndUser(
        partialCtx.app,
        partialCtx.db
      );
      await createEventAsAdmin(partialCtx.app, pAdmin, {
        event_code: 'CON-MERGE-1',
        name: 'Indie Horizon Live',
        ticket_price: 800,
        seats_available: 10,
      });

      const res = await request(partialCtx.app)
        .post('/api/assistant/chat')
        .set('Authorization', `Bearer ${pUser}`)
        .send({ message: 'Book 2 tickets for CON-MERGE-1' });

      expect(res.status).toBe(200);
      expect(res.body.provider).toBe('groq');
      expect(res.body.groqStatus).toBe('ok');
      expect(res.body.intent).toBe('book_tickets');
      expect(res.body.data.booking.tickets).toBe(2);
    } finally {
      await partialCtx.cleanup();
    }
  });
});
