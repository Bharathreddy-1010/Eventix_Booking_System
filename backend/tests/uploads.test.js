import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { buildIsolatedTestContext } from './setup/testApp.js';
import { futureIso, setupAdminAndUser } from './setup/fixtures.js';
import { createAuthMiddleware } from '../src/middleware/authMiddleware.js';
import { createAuthRouter } from '../src/routes/authRoutes.js';
import { createEventRouter } from '../src/routes/eventRoutes.js';
import { createUploadRouter } from '../src/routes/uploadRoutes.js';

// Minimal 1x1 transparent PNG
const SAMPLE_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
const SAMPLE_PNG_DATA_URL = `data:image/png;base64,${SAMPLE_PNG_BASE64}`;

describe('Event Cover Image Upload API (/api/uploads)', () => {
  let ctx;
  let adminToken;
  let userToken;

  beforeEach(async () => {
    ctx = await buildIsolatedTestContext((db, config) => {
      const authenticate = createAuthMiddleware(config);
      return {
        authRouter: createAuthRouter({ db, config, authenticate }),
        eventRouter: createEventRouter({ db, authenticate }),
        uploadRouter: createUploadRouter({ db, authenticate }),
      };
    });

    ({ adminToken, userToken } = await setupAdminAndUser(ctx.app, ctx.db));
  });

  afterEach(async () => {
    await ctx.cleanup();
  });

  it('requires authentication and admin role to upload cover images', async () => {
    const unauth = await request(ctx.app)
      .post('/api/uploads/image')
      .send({ dataUrl: SAMPLE_PNG_DATA_URL });
    expect(unauth.status).toBe(401);

    const forbidden = await request(ctx.app)
      .post('/api/uploads/image')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ dataUrl: SAMPLE_PNG_DATA_URL });
    expect(forbidden.status).toBe(403);
  });

  it('stores uploaded admin cover image persistently and serves it publicly to other users', async () => {
    const uploadRes = await request(ctx.app)
      .post('/api/uploads/image')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ dataUrl: SAMPLE_PNG_DATA_URL, filename: 'banner.png' });

    expect(uploadRes.status).toBe(201);
    expect(uploadRes.body.image).toMatchObject({
      id: expect.any(String),
      url: expect.stringMatching(/^\/api\/uploads\/[a-zA-Z0-9-]+$/),
      mime_type: 'image/png',
    });

    // Attach uploaded URL to an event created by admin
    const eventRes = await request(ctx.app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        event_code: 'UPL-2026-01',
        name: 'Custom Poster Concert',
        venue: 'Bengaluru Arena',
        category: 'concert',
        event_date: futureIso(12),
        ticket_price: 1200,
        seats_available: 100,
        image_url: uploadRes.body.image.url,
      });
    expect(eventRes.status).toBe(201);
    expect(eventRes.body.event.image_url).toBe(uploadRes.body.image.url);

    // Other users can read the event and load its image via <img> without an auth header
    const userEventRes = await request(ctx.app)
      .get(`/api/events/${eventRes.body.event.id}`)
      .set('Authorization', `Bearer ${userToken}`);
    expect(userEventRes.status).toBe(200);
    expect(userEventRes.body.event.image_url).toBe(uploadRes.body.image.url);

    const imgRes = await request(ctx.app).get(userEventRes.body.event.image_url);
    expect(imgRes.status).toBe(200);
    expect(imgRes.headers['content-type']).toContain('image/png');
    expect(imgRes.headers['cross-origin-resource-policy']).toBe('cross-origin');
    expect(imgRes.headers['x-content-type-options']).toBe('nosniff');
    expect(Buffer.compare(imgRes.body, Buffer.from(SAMPLE_PNG_BASE64, 'base64'))).toBe(0);

    // Reopen persisted database and confirm uploaded image still resolves cleanly
    const reopenedDb = await ctx.reopen();
    try {
      const persistedRow = await reopenedDb.get(
        'SELECT id, mime_type FROM uploaded_images WHERE id = $1',
        [uploadRes.body.image.id]
      );
      expect(persistedRow).toMatchObject({
        id: uploadRes.body.image.id,
        mime_type: 'image/png',
      });
    } finally {
      await reopenedDb.close();
    }
  });

  it('rejects unsupported MIME types (e.g. svg/html), malformed payloads, and images over 2MB', async () => {
    const svgAttempt = await request(ctx.app)
      .post('/api/uploads/image')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ dataUrl: 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=' });
    expect(svgAttempt.status).toBe(400);

    const malformed = await request(ctx.app)
      .post('/api/uploads/image')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ dataUrl: 'not-a-data-url' });
    expect(malformed.status).toBe(400);

    const hugeBase64 = Buffer.alloc(2 * 1024 * 1024 + 100, 1).toString('base64');
    const oversized = await request(ctx.app)
      .post('/api/uploads/image')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ dataUrl: `data:image/jpeg;base64,${hugeBase64}` });
    expect(oversized.status).toBe(400);

    const missingImg = await request(ctx.app).get('/api/uploads/nonexistent-id-123');
    expect(missingImg.status).toBe(404);
  });
});
