import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { buildIsolatedTestContext } from './setup/testApp.js';
import { createAuthRouter } from '../src/routes/authRoutes.js';
import { createAuthMiddleware } from '../src/middleware/authMiddleware.js';

describe('Authentication API (/api/auth)', () => {
  let ctx;

  beforeEach(() => {
    ctx = buildIsolatedTestContext((db, config) => ({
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

  describe('User Registration (POST /api/auth/register)', () => {
    it('registers a new user, hashes password with bcrypt, and returns a JWT token', async () => {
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
        .prepare('SELECT email, password_hash, role FROM users WHERE email = ?')
        .get('aarav@example.com');
      expect(row).toBeTruthy();
      expect(row.role).toBe('user');
      expect(row.password_hash).not.toBe('Password123!');
      expect(bcrypt.compareSync('Password123!', row.password_hash)).toBe(true);
    });

    it('normalizes trimmed and uppercase email addresses on registration', async () => {
      const res = await request(ctx.app)
        .post('/api/auth/register')
        .send({
          name: '  Neha Kapoor  ',
          email: '  NEHA.Kapoor@Example.COM  ',
          password: 'Password123!',
        });

      expect(res.status).toBe(201);
      expect(res.body.user.name).toBe('Neha Kapoor');
      expect(res.body.user.email).toBe('neha.kapoor@example.com');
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

      const countRow = ctx.db
        .prepare('SELECT COUNT(*) AS count FROM users WHERE email = ? COLLATE NOCASE')
        .get('maya@example.com');
      expect(countRow.count).toBe(1);
    });

    it('rejects invalid email formats (including consecutive dots) with 400', async () => {
      for (const badEmail of ['not-an-email', 'missing@tld', '@example.com', 'user@domain..com']) {
        const res = await request(ctx.app).post('/api/auth/register').send({
          name: 'Valid Name',
          email: badEmail,
          password: 'Password123!',
        });
        expect(res.status).toBe(400);
      }
    });

    it('rejects missing required fields or short/whitespace-only names with 400', async () => {
      const missingFields = await request(ctx.app).post('/api/auth/register').send({
        email: 'missing@example.com',
      });
      expect(missingFields.status).toBe(400);

      const blankName = await request(ctx.app).post('/api/auth/register').send({
        name: '   ',
        email: 'blankname@example.com',
        password: 'Password123!',
      });
      expect(blankName.status).toBe(400);
    });

    it('rejects short passwords and whitespace-only passwords with 400', async () => {
      const shortPass = await request(ctx.app).post('/api/auth/register').send({
        name: 'Valid User',
        email: 'short@example.com',
        password: '123',
      });
      expect(shortPass.status).toBe(400);

      const blankPass = await request(ctx.app).post('/api/auth/register').send({
        name: 'Valid User',
        email: 'blankpass@example.com',
        password: '      ',
      });
      expect(blankPass.status).toBe(400);
    });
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
