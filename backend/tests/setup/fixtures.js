import bcrypt from 'bcryptjs';
import request from 'supertest';

export function futureIso(daysAhead = 7) {
  return new Date(Date.now() + daysAhead * 24 * 60 * 60 * 1000).toISOString();
}

export function pastIso(daysAgo = 2) {
  return new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000).toISOString();
}

/** Seed a user directly into DB (needed for admin accounts or direct fixture setup). */
export async function seedDirectUser(
  db,
  { name = 'Admin User', email = 'admin@eventix.com', password = 'AdminPass123!', role = 'admin' } = {}
) {
  const passwordHash = bcrypt.hashSync(password, 10);
  const row = await db.get(
    `INSERT INTO users (name, email, password_hash, role)
     VALUES ($1, $2, $3, $4)
     RETURNING id, name, email, role`,
    [name, email.trim().toLowerCase(), passwordHash, role]
  );

  return {
    id: Number(row.id),
    name: row.name,
    email: row.email,
    password,
    role: row.role,
  };
}

/** Seed an admin, register a regular user, and return tokens + user records for API tests. */
export async function setupAdminAndUser(app, db) {
  const admin = await seedDirectUser(db, {
    name: 'Admin User',
    email: 'admin@eventix.com',
    password: 'AdminPass123!',
    role: 'admin',
  });

  const adminLogin = await request(app).post('/api/auth/login').send({
    email: admin.email,
    password: admin.password,
  });

  const userReg = await request(app).post('/api/auth/register').send({
    name: 'Regular User',
    email: 'user@eventix.com',
    password: 'UserPass123!',
  });

  return {
    admin,
    adminToken: adminLogin.body.token,
    user: userReg.body.user,
    userToken: userReg.body.token,
  };
}

let eventCounter = 0;

/** Build a valid event creation payload with unique defaults. */
export function buildEventPayload(overrides = {}) {
  eventCounter += 1;
  return {
    event_code: `EVT-${String(eventCounter).padStart(4, '0')}`,
    name: `Live Showcase ${eventCounter}`,
    description: 'Curated live event experience',
    venue: 'Bengaluru Palace Grounds',
    category: 'concert',
    event_date: futureIso(10),
    ticket_price: 999,
    seats_available: 100,
    ...overrides,
  };
}

/** Create an event via POST /api/events as an admin and return the created event record. */
export async function createEventAsAdmin(app, adminToken, overrides = {}) {
  const res = await request(app)
    .post('/api/events')
    .set('Authorization', `Bearer ${adminToken}`)
    .send(buildEventPayload(overrides));

  if (res.status !== 201) {
    throw new Error(`Expected 201 creating event, got ${res.status}: ${JSON.stringify(res.body)}`);
  }

  return res.body.event;
}
