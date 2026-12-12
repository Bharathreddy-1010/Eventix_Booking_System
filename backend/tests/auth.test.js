import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { buildIsolatedTestContext } from './setup/testApp.js';
import { createAuthRouter } from '../src/routes/authRoutes.js';
import { createAuthMiddleware } from '../src/middleware/authMiddleware.js';

describe('Authentication API (/api/auth)', () => {
  let ctx;

  beforeEach(async () => {
    ctx = await buildIsolatedTestContext((db, config) => ({
      authRouter: createAuthRouter({
        db,
        config,
        authenticate: createAuthMiddleware(config),
      }),
    }));
  });

  afterEach(async () => {
    await ctx.cleanup();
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

      const row = await ctx.db.get(
        'SELECT email, password_hash, role FROM users WHERE LOWER(email) = LOWER($1)',
        ['aarav@example.com']
      );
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

    it('allows creating an admin account when role is set to admin during registration', async () => {
      const res = await request(ctx.app)
        .post('/api/auth/register')
        .send({
          name: 'Admin Organizer',
          email: 'organizer@example.com',
          password: 'Password123!',
          role: 'admin',
        });

      expect(res.status).toBe(201);
      expect(res.body.user.role).toBe('admin');

      const row = await ctx.db.get(
        'SELECT role FROM users WHERE LOWER(email) = LOWER($1)',
        ['organizer@example.com']
      );
      expect(row.role).toBe('admin');

      const meRes = await request(ctx.app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${res.body.token}`);
      expect(meRes.status).toBe(200);
      expect(meRes.body.user.role).toBe('admin');
    });

    it('normalizes valid role casing and rejects unsupported registration roles with 400', async () => {
      const upperAdmin = await request(ctx.app)
        .post('/api/auth/register')
        .send({
          name: 'Upper Admin',
          email: 'upperadmin@example.com',
          password: 'Password123!',
          role: ' ADMIN ',
        });
      expect(upperAdmin.status).toBe(201);
      expect(upperAdmin.body.user.role).toBe('admin');

      for (const badRole of ['superadmin', 'moderator', 123, null]) {
        const res = await request(ctx.app)
          .post('/api/auth/register')
          .send({
            name: 'Invalid Role User',
            email: `badrole-${String(badRole)}@example.com`,
            password: 'Password123!',
            role: badRole,
          });
        expect(res.status).toBe(400);
      }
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

      const countRow = await ctx.db.get(
        'SELECT COUNT(*) AS count FROM users WHERE LOWER(email) = LOWER($1)',
        ['maya@example.com']
      );
      expect(Number(countRow.count)).toBe(1);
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

  describe('User Login & JWT Authentication (POST /api/auth/login, GET /api/auth/me)', () => {
    it('logs in an existing user with valid credentials and returns a verifiable JWT', async () => {
      await request(ctx.app).post('/api/auth/register').send({
        name: 'Rohan Mehta',
        email: 'rohan@example.com',
        password: 'SecretPass99',
      });

      const res = await request(ctx.app).post('/api/auth/login').send({
        email: '  ROHAN@example.com  ',
        password: 'SecretPass99',
      });

      expect(res.status).toBe(200);
      expect(res.body.token).toEqual(expect.any(String));
      expect(res.body.user).toMatchObject({
        email: 'rohan@example.com',
        role: 'user',
      });
      expect(res.body.user.password_hash).toBeUndefined();

      const decoded = jwt.verify(res.body.token, ctx.config.jwtSecret);
      expect(decoded.sub).toBe(res.body.user.id);
      expect(decoded.email).toBe('rohan@example.com');
      expect(decoded.role).toBe('user');
    });

    it('rejects login with incorrect password or unknown email with 401', async () => {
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

    it('rejects login when email or password is missing with 400', async () => {
      const missingPassword = await request(ctx.app).post('/api/auth/login').send({
        email: 'rohan@example.com',
      });
      expect(missingPassword.status).toBe(400);

      const missingEmail = await request(ctx.app).post('/api/auth/login').send({
        password: 'SecretPass99',
      });
      expect(missingEmail.status).toBe(400);
    });

    it('rejects missing, malformed, tampered, or expired JWTs on protected endpoints', async () => {
      const missing = await request(ctx.app).get('/api/auth/me');
      expect(missing.status).toBe(401);

      const basicScheme = await request(ctx.app)
        .get('/api/auth/me')
        .set('Authorization', 'Basic dXNlcjpwYXNz');
      expect(basicScheme.status).toBe(401);

      const tampered = await request(ctx.app)
        .get('/api/auth/me')
        .set('Authorization', 'Bearer invalid.jwt.signature');
      expect(tampered.status).toBe(401);

      const expiredToken = jwt.sign(
        { sub: 1, email: 'expired@example.com', role: 'user' },
        ctx.config.jwtSecret,
        { expiresIn: '-10s' }
      );
      const expiredRes = await request(ctx.app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${expiredToken}`);
      expect(expiredRes.status).toBe(401);
    });

    it('rejects JWT tokens missing a valid numeric sub or role claim inside authMiddleware', () => {
      const authenticate = createAuthMiddleware(ctx.config);
      const badSubToken = jwt.sign(
        { sub: 'not-a-number', email: 'x@example.com', role: 'user' },
        ctx.config.jwtSecret
      );

      let capturedErr = null;
      authenticate(
        { headers: { authorization: `Bearer ${badSubToken}` } },
        {},
        (err) => {
          capturedErr = err || null;
        }
      );

      expect(capturedErr).toBeTruthy();
      expect(capturedErr.statusCode).toBe(401);
    });

    it('authenticates /api/auth/me with a valid Bearer JWT', async () => {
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
});
