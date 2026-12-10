import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { buildTestContext } from './helpers/testApp.js';
import { createAuthRouter } from '../src/routes/authRoutes.js';
import { createAuthMiddleware } from '../src/middleware/authMiddleware.js';

describe('Authentication API (/api/auth)', () => {
  let ctx;

  beforeEach(() => {
    ctx = buildTestContext((db, config) => ({
      authRouter: createAuthRouter({
        db,
        config,
        authenticate: createAuthMiddleware(config),
      }),
    }));
  });

  afterEach(() => {
    ctx.cleanup();
  });

  it('registers a new user with hashed password and returns a JWT token', async () => {
    const res = await request(ctx.app)
      .post('/api/auth/register')
      .send({
        name: 'Aarav Sharma',
        email: 'aarav@example.com',
        password: 'Password123!',
      });

    expect(res.status).toBe(201);
    expect(res.body.token).toEqual(expect.any(String));
    expect(res.body.user).toMatchObject({
      id: expect.any(Number),
      name: 'Aarav Sharma',
      email: 'aarav@example.com',
      role: 'user',
    });
    expect(res.body.user.password_hash).toBeUndefined();

    const row = ctx.db
      .prepare('SELECT password_hash, role FROM users WHERE email = ?')
      .get('aarav@example.com');
    expect(row.role).toBe('user');
    expect(row.password_hash).not.toBe('Password123!');
    expect(row.password_hash.startsWith('$2')).toBe(true);
  });

  it('prevents privilege escalation when role is supplied on public registration', async () => {
    const res = await request(ctx.app)
      .post('/api/auth/register')
      .send({
        name: 'Sneaky User',
        email: 'sneaky@example.com',
        password: 'Password123!',
        role: 'admin',
      });

    expect(res.status).toBe(201);
    expect(res.body.user.role).toBe('user');
  });

  it('rejects duplicate email registration (case-insensitive) with 409', async () => {
    await request(ctx.app).post('/api/auth/register').send({
      name: 'Maya Rao',
      email: 'maya@example.com',
      password: 'Password123!',
    });

    const dup = await request(ctx.app).post('/api/auth/register').send({
      name: 'Maya Duplicate',
      email: 'MAYA@example.com',
      password: 'Password123!',
    });

    expect(dup.status).toBe(409);
    expect(dup.body.error.message).toMatch(/already exists/i);
  });

  it('rejects invalid registration payloads with 400', async () => {
    const res = await request(ctx.app).post('/api/auth/register').send({
      name: '',
      email: 'not-an-email',
      password: '123',
    });

    expect(res.status).toBe(400);
  });

  it('logs in an existing user with valid credentials and returns JWT', async () => {
    await request(ctx.app).post('/api/auth/register').send({
      name: 'Rohan Mehta',
      email: 'rohan@example.com',
      password: 'SecretPass99',
    });

    const res = await request(ctx.app).post('/api/auth/login').send({
      email: 'ROHAN@example.com',
      password: 'SecretPass99',
    });

    expect(res.status).toBe(200);
    expect(res.body.token).toEqual(expect.any(String));
    expect(res.body.user).toMatchObject({
      email: 'rohan@example.com',
      role: 'user',
    });
  });

  it('rejects login with invalid password or unknown email with 401', async () => {
    await request(ctx.app).post('/api/auth/register').send({
      name: 'Rohan Mehta',
      email: 'rohan@example.com',
      password: 'SecretPass99',
    });

    const wrongPass = await request(ctx.app).post('/api/auth/login').send({
      email: 'rohan@example.com',
      password: 'WrongPassword',
    });
    expect(wrongPass.status).toBe(401);

    const unknownUser = await request(ctx.app).post('/api/auth/login').send({
      email: 'nobody@example.com',
      password: 'SecretPass99',
    });
    expect(unknownUser.status).toBe(401);
  });

  it('protects /api/auth/me with JWT authentication', async () => {
    const unauth = await request(ctx.app).get('/api/auth/me');
    expect(unauth.status).toBe(401);

    const invalid = await request(ctx.app)
      .get('/api/auth/me')
      .set('Authorization', 'Bearer not-a-valid-token');
    expect(invalid.status).toBe(401);

    const reg = await request(ctx.app).post('/api/auth/register').send({
      name: 'Priya Nair',
      email: 'priya@example.com',
      password: 'Password123!',
    });

    const me = await request(ctx.app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${reg.body.token}`);

    expect(me.status).toBe(200);
    expect(me.body.user).toMatchObject({
      id: reg.body.user.id,
      email: 'priya@example.com',
      name: 'Priya Nair',
      role: 'user',
    });
  });
});
