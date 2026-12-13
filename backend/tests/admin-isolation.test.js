import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { buildIsolatedTestContext } from './setup/testApp.js';
import { futureIso } from './setup/fixtures.js';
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
import { seedDatabase } from '../src/database/seed.js';

describe('Multi-Admin Event Ownership & JWT Isolation', () => {
  let ctx;
  let adminA;
  let adminAToken;
  let adminB;
  let adminBToken;
  let user1;
  let user1Token;
  let user2Token;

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

    const regA = await request(ctx.app).post('/api/auth/register').send({
      name: 'Admin Alpha',
      email: 'admin.alpha@eventix.com',
      password: 'AdminPass123!',
      role: 'admin',
    });
    adminA = regA.body.user;
    adminAToken = regA.body.token;

    const regB = await request(ctx.app).post('/api/auth/register').send({
      name: 'Admin Beta',
      email: 'admin.beta@eventix.com',
      password: 'AdminPass123!',
      role: 'admin',
    });
    adminB = regB.body.user;
    adminBToken = regB.body.token;

    const regU1 = await request(ctx.app).post('/api/auth/register').send({
      name: 'Attendee One',
      email: 'user1@eventix.com',
      password: 'UserPass123!',
      role: 'user',
    });
    user1 = regU1.body.user;
    user1Token = regU1.body.token;

    const regU2 = await request(ctx.app).post('/api/auth/register').send({
      name: 'Attendee Two',
      email: 'user2@eventix.com',
      password: 'UserPass123!',
      role: 'user',
    });
    user2Token = regU2.body.token;
  });

  afterEach(async () => {
    await ctx.cleanup();
  });

  it('isolates /api/admin/events so each admin JWT sees only events it created', async () => {
    const createA1 = await request(ctx.app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminAToken}`)
      .send({
        event_code: 'ALPHA-101',
        name: 'Alpha Symphony Night',
        venue: 'Bengaluru Palace',
        category: 'concert',
        event_date: futureIso(10),
        ticket_price: 1500,
        seats_available: 100,
      });
    expect(createA1.status).toBe(201);
    expect(createA1.body.event.created_by).toBe(adminA.id);

    const createA2 = await request(ctx.app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminAToken}`)
      .send({
        event_code: 'ALPHA-102',
        name: 'Alpha Tech Conf',
        venue: 'HICC Hyderabad',
        category: 'conference',
        event_date: futureIso(12),
        ticket_price: 2200,
        seats_available: 150,
      });
    expect(createA2.status).toBe(201);

    // Admin B starts with zero events in their admin dashboard
    const adminBInitial = await request(ctx.app)
      .get('/api/admin/events')
      .set('Authorization', `Bearer ${adminBToken}`);
    expect(adminBInitial.status).toBe(200);
    expect(adminBInitial.body.events).toHaveLength(0);

    // Admin B creates their own event
    const createB1 = await request(ctx.app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminBToken}`)
      .send({
        event_code: 'BETA-201',
        name: 'Beta Football Derby',
        venue: 'Kanteerava Stadium',
        category: 'sports',
        event_date: futureIso(15),
        ticket_price: 900,
        seats_available: 200,
      });
    expect(createB1.status).toBe(201);
    expect(createB1.body.event.created_by).toBe(adminB.id);

    // Admin A sees only ALPHA-101 & ALPHA-102; Admin B sees only BETA-201
    const listA = await request(ctx.app)
      .get('/api/admin/events')
      .set('Authorization', `Bearer ${adminAToken}`);
    expect(listA.status).toBe(200);
    expect(listA.body.events.map((e) => e.event_code).sort()).toEqual([
      'ALPHA-101',
      'ALPHA-102',
    ]);

    const listB = await request(ctx.app)
      .get('/api/admin/events')
      .set('Authorization', `Bearer ${adminBToken}`);
    expect(listB.status).toBe(200);
    expect(listB.body.events.map((e) => e.event_code)).toEqual(['BETA-201']);
  });

  it('isolates /api/admin/stats and /api/admin/bookings per admin JWT account', async () => {
    const evA = await request(ctx.app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminAToken}`)
      .send({
        event_code: 'STAT-A1',
        name: 'Admin A Live',
        venue: 'Indiranagar Stage',
        category: 'concert',
        event_date: futureIso(10),
        ticket_price: 1200,
        seats_available: 50,
      });
    const evB = await request(ctx.app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminBToken}`)
      .send({
        event_code: 'STAT-B1',
        name: 'Admin B Theatre',
        venue: 'Ranga Shankara',
        category: 'theatre',
        event_date: futureIso(14),
        ticket_price: 500,
        seats_available: 40,
      });

    // Attendee books 3 tickets for Admin A's event only
    const bookRes = await request(ctx.app)
      .post(`/api/events/${evA.body.event.id}/book`)
      .set('Authorization', `Bearer ${user1Token}`)
      .send({ tickets: 3 });
    expect(bookRes.status).toBe(201);
    expect(evB.status).toBe(201);

    const statsA = await request(ctx.app)
      .get('/api/admin/stats')
      .set('Authorization', `Bearer ${adminAToken}`);
    expect(statsA.status).toBe(200);
    expect(statsA.body.stats).toMatchObject({
      total_events: 1,
      upcoming_events: 1,
      confirmed_bookings: 1,
      tickets_sold: 3,
      total_revenue: 3600,
    });

    const bookingsA = await request(ctx.app)
      .get('/api/admin/bookings')
      .set('Authorization', `Bearer ${adminAToken}`);
    expect(bookingsA.status).toBe(200);
    expect(bookingsA.body.bookings).toHaveLength(1);
    expect(bookingsA.body.bookings[0].event.event_code).toBe('STAT-A1');

    // Admin B stats and recent bookings must reflect only Admin B's own event
    const statsB = await request(ctx.app)
      .get('/api/admin/stats')
      .set('Authorization', `Bearer ${adminBToken}`);
    expect(statsB.status).toBe(200);
    expect(statsB.body.stats).toMatchObject({
      total_events: 1,
      upcoming_events: 1,
      confirmed_bookings: 0,
      tickets_sold: 0,
      total_revenue: 0,
    });

    const bookingsB = await request(ctx.app)
      .get('/api/admin/bookings')
      .set('Authorization', `Bearer ${adminBToken}`);
    expect(bookingsB.status).toBe(200);
    expect(bookingsB.body.bookings).toHaveLength(0);
  });

  it('forbids Admin B from updating, adding seats, or deleting Admin A events with 403', async () => {
    const evA = await request(ctx.app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminAToken}`)
      .send({
        event_code: 'OWN-A1',
        name: 'Admin A Protected Concert',
        venue: 'NICE Grounds',
        category: 'concert',
        event_date: futureIso(10),
        ticket_price: 2000,
        seats_available: 50,
      });
    const eventId = evA.body.event.id;

    const updateAsB = await request(ctx.app)
      .put(`/api/events/${eventId}`)
      .set('Authorization', `Bearer ${adminBToken}`)
      .send({ ticket_price: 9999 });
    expect(updateAsB.status).toBe(403);

    const addSeatsAsB = await request(ctx.app)
      .post(`/api/events/${eventId}/add-seats`)
      .set('Authorization', `Bearer ${adminBToken}`)
      .send({ seats: 50 });
    expect(addSeatsAsB.status).toBe(403);

    const deleteAsB = await request(ctx.app)
      .delete(`/api/events/${eventId}`)
      .set('Authorization', `Bearer ${adminBToken}`);
    expect(deleteAsB.status).toBe(403);

    // Confirm event remained untouched
    const verifyEvent = await request(ctx.app)
      .get(`/api/events/${eventId}`)
      .set('Authorization', `Bearer ${adminAToken}`);
    expect(verifyEvent.body.event.ticket_price).toBe(2000);
    expect(verifyEvent.body.event.seats_available).toBe(50);

    // Owner Admin A still succeeds on all mutations
    const addSeatsAsA = await request(ctx.app)
      .post(`/api/events/${eventId}/add-seats`)
      .set('Authorization', `Bearer ${adminAToken}`)
      .send({ seats: 25 });
    expect(addSeatsAsA.status).toBe(200);
    expect(addSeatsAsA.body.event.seats_available).toBe(75);
  });

  it('ignores spoofed created_by in POST body and rejects tampered JWT sub claims', async () => {
    // Admin B passes spoofed created_by = adminA.id in JSON body -> backend must force adminB.id from JWT
    const spoofedBodyRes = await request(ctx.app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminBToken}`)
      .send({
        event_code: 'SPOOF-BODY-1',
        name: 'Beta Genuine Show',
        venue: 'Mumbai Arena',
        category: 'concert',
        event_date: futureIso(20),
        ticket_price: 1100,
        seats_available: 60,
        created_by: adminA.id,
      });
    expect(spoofedBodyRes.status).toBe(201);
    expect(spoofedBodyRes.body.event.created_by).toBe(adminB.id);

    // Admin A still cannot see it in Admin A's dashboard
    const adminAList = await request(ctx.app)
      .get('/api/admin/events')
      .set('Authorization', `Bearer ${adminAToken}`);
    expect(adminAList.body.events).toHaveLength(0);

    // Tampered JWT signed with wrong secret claiming adminA's ID is rejected with 401
    const forgedToken = jwt.sign(
      { sub: adminA.id, email: adminA.email, role: 'admin' },
      'wrong-secret-key',
      { expiresIn: '1h' }
    );
    const tamperedRes = await request(ctx.app)
      .get('/api/admin/events')
      .set('Authorization', `Bearer ${forgedToken}`);
    expect(tamperedRes.status).toBe(401);

    // Normal user JWT remains blocked (403) on /api/admin/events
    const userRes = await request(ctx.app)
      .get('/api/admin/events')
      .set('Authorization', `Bearer ${user1Token}`);
    expect(userRes.status).toBe(403);
  });

  it('keeps public event discovery open across admins while isolating user bookings and global event codes', async () => {
    const evA = await request(ctx.app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminAToken}`)
      .send({
        event_code: 'SHARED-CODE-1',
        name: 'Alpha Festival',
        venue: 'Delhi',
        category: 'concert',
        event_date: futureIso(8),
        ticket_price: 1000,
        seats_available: 30,
      });

    // Global event_code uniqueness still blocks Admin B from reusing SHARED-CODE-1
    const duplicateCodeAsB = await request(ctx.app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminBToken}`)
      .send({
        event_code: 'shared-code-1',
        name: 'Beta Duplicate Code',
        venue: 'Pune',
        category: 'concert',
        event_date: futureIso(9),
        ticket_price: 1200,
        seats_available: 40,
      });
    expect(duplicateCodeAsB.status).toBe(409);

    await request(ctx.app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminBToken}`)
      .send({
        event_code: 'BETA-MKT-2',
        name: 'Beta Jazz Fest',
        venue: 'Pune',
        category: 'concert',
        event_date: futureIso(10),
        ticket_price: 1300,
        seats_available: 40,
      });

    // Regular attendees can discover upcoming events from both Admin A and Admin B
    const publicList = await request(ctx.app)
      .get('/api/events')
      .set('Authorization', `Bearer ${user1Token}`);
    expect(publicList.status).toBe(200);
    expect(publicList.body.events.map((e) => e.event_code)).toEqual([
      'SHARED-CODE-1',
      'BETA-MKT-2',
    ]);

    // User 1 books Event A; User 2's /api/bookings/me cannot see or cancel User 1's booking
    const u1Book = await request(ctx.app)
      .post(`/api/events/${evA.body.event.id}/book`)
      .set('Authorization', `Bearer ${user1Token}`)
      .send({ tickets: 2 });
    expect(u1Book.status).toBe(201);
    expect(u1Book.body.booking.user_id).toBe(user1.id);

    const u2Bookings = await request(ctx.app)
      .get('/api/bookings/me')
      .set('Authorization', `Bearer ${user2Token}`);
    expect(u2Bookings.status).toBe(200);
    expect(u2Bookings.body.bookings).toHaveLength(0);

    const u2Cancel = await request(ctx.app)
      .post(`/api/bookings/${u1Book.body.booking.id}/cancel`)
      .set('Authorization', `Bearer ${user2Token}`);
    expect(u2Cancel.status).toBe(403);
  });

  it('isolates NaviBoo AI assistant admin listings, stats, bookings, and mutations per admin JWT', async () => {
    const evA = await request(ctx.app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminAToken}`)
      .send({
        event_code: 'BOT-A1',
        name: 'Alpha AI Concert',
        venue: 'Bengaluru',
        category: 'concert',
        event_date: futureIso(11),
        ticket_price: 1800,
        seats_available: 25,
      });

    // User books 2 tickets for Alpha AI Concert
    await request(ctx.app)
      .post(`/api/events/${evA.body.event.id}/book`)
      .set('Authorization', `Bearer ${user1Token}`)
      .send({ tickets: 2 });

    // Admin B queries NaviBoo admin tools -> must see 0 events, 0 tickets, 0 bookings
    const botStatsB = await request(ctx.app)
      .post('/api/assistant/chat')
      .set('Authorization', `Bearer ${adminBToken}`)
      .send({ message: 'Show admin stats' });
    expect(botStatsB.status).toBe(200);
    expect(botStatsB.body.data.stats.total_events).toBe(0);
    expect(botStatsB.body.data.stats.total_revenue).toBe(0);

    const botEventsB = await request(ctx.app)
      .post('/api/assistant/chat')
      .set('Authorization', `Bearer ${adminBToken}`)
      .send({ message: 'Show all admin events' });
    expect(botEventsB.status).toBe(200);
    expect(botEventsB.body.data.events).toHaveLength(0);

    const botBookingsB = await request(ctx.app)
      .post('/api/assistant/chat')
      .set('Authorization', `Bearer ${adminBToken}`)
      .send({ message: 'Show recent bookings' });
    expect(botBookingsB.status).toBe(200);
    expect(botBookingsB.body.data.bookings).toHaveLength(0);

    // Admin B attempting to mutate Admin A's event via NaviBoo -> 403 Forbidden
    const botSeatsB = await request(ctx.app)
      .post('/api/assistant/chat')
      .set('Authorization', `Bearer ${adminBToken}`)
      .send({ message: `Add 30 seats to event ${evA.body.event.id}` });
    expect(botSeatsB.status).toBe(403);

    const botUpdateB = await request(ctx.app)
      .post('/api/assistant/chat')
      .set('Authorization', `Bearer ${adminBToken}`)
      .send({ message: `Update event ${evA.body.event.id} price to 500` });
    expect(botUpdateB.status).toBe(403);

    const botDeleteB = await request(ctx.app)
      .post('/api/assistant/chat')
      .set('Authorization', `Bearer ${adminBToken}`)
      .send({ message: `Delete event ${evA.body.event.id}` });
    expect(botDeleteB.status).toBe(403);

    // Admin A via NaviBoo sees their own event & revenue and can create an event owned by Admin A
    const botStatsA = await request(ctx.app)
      .post('/api/assistant/chat')
      .set('Authorization', `Bearer ${adminAToken}`)
      .send({ message: 'Show admin stats' });
    expect(botStatsA.status).toBe(200);
    expect(botStatsA.body.data.stats.total_events).toBe(1);
    expect(botStatsA.body.data.stats.total_revenue).toBe(3600);

    const botCreateB = await request(ctx.app)
      .post('/api/assistant/chat')
      .set('Authorization', `Bearer ${adminBToken}`)
      .send({
        message: `Create event Beta Synth Night, code BOT-B1, category concert, venue Pune, date ${futureIso(20)}, price 1400, seats 90`,
      });
    expect(botCreateB.status).toBe(200);
    expect(botCreateB.body.data.event.created_by).toBe(adminB.id);
  });

  it('assigns seeded default events to the primary seeded admin so newly signed-up admins do not inherit them', async () => {
    await seedDatabase(ctx.db, {
      adminName: 'Primary Seed Admin',
      adminEmail: 'admin@eventix.com',
      adminPassword: 'SeedAdminPassword123!',
    });

    const seedLogin = await request(ctx.app).post('/api/auth/login').send({
      email: 'admin@eventix.com',
      password: 'SeedAdminPassword123!',
    });
    expect(seedLogin.status).toBe(200);

    const primaryAdminEvents = await request(ctx.app)
      .get('/api/admin/events')
      .set('Authorization', `Bearer ${seedLogin.body.token}`);
    expect(primaryAdminEvents.status).toBe(200);
    expect(primaryAdminEvents.body.events).toHaveLength(8);

    // Newly registered Admin A and Admin B must not see primary seeded admin events in their dashboards
    const adminAEvents = await request(ctx.app)
      .get('/api/admin/events')
      .set('Authorization', `Bearer ${adminAToken}`);
    expect(adminAEvents.status).toBe(200);
    expect(adminAEvents.body.events).toHaveLength(0);
  });
});
