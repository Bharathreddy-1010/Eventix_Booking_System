import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { errorHandler } from './middleware/errorHandler.js';
import { ForbiddenError } from './utils/errors.js';

function isSameHostOrigin(origin, req) {
  try {
    const originHost = new URL(origin).host.toLowerCase();
    const rawHost = req.headers['x-forwarded-host'] || req.headers.host || '';
    const requestHost = String(rawHost).split(',')[0].trim().toLowerCase();
    return Boolean(requestHost && originHost === requestHost);
  } catch {
    return false;
  }
}

function createCorsDelegate(corsOriginConfig) {
  const raw = typeof corsOriginConfig === 'string' ? corsOriginConfig.trim() : '';
  const allowAll = !raw || raw === '*';
  const allowedOrigins = raw
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);

  return (req, callback) => {
    const origin = req.headers.origin;
    if (!origin || allowAll || allowedOrigins.includes(origin) || isSameHostOrigin(origin, req)) {
      return callback(null, { origin: true, credentials: true });
    }

    return callback(
      new ForbiddenError(`Origin ${origin} is not allowed by CORS`),
      { origin: false }
    );
  };
}

export function createApp({ db, config, routes = {}, beforeRequest = null }) {
  const app = express();

  app.use(helmet());
  app.use(cors(createCorsDelegate(config.corsOrigin)));
  app.use(express.json({ limit: '5mb' }));

  app.get('/api/health', (_req, res) => {
    const rawKey = typeof config?.groqApiKey === 'string' ? config.groqApiKey.trim().replace(/^['"]|['"]$/g, '') : '';
    res.status(200).json({
      status: 'ok',
      service: 'eventix-api',
      groqEnabled: Boolean(rawKey),
      groqModel: config?.groqModel || 'openai/gpt-oss-120b',
    });
  });

  if (beforeRequest) {
    app.use((req, res, next) => {
      Promise.resolve(beforeRequest(req, res))
        .then(() => next())
        .catch(next);
    });
  }

  if (routes.authRouter) {
    app.use('/api/auth', routes.authRouter);
  }
  if (routes.eventRouter) {
    app.use('/api/events', routes.eventRouter);
  }
  if (routes.bookingRouter) {
    app.use('/api/bookings', routes.bookingRouter);
  }
  if (routes.adminRouter) {
    app.use('/api/admin', routes.adminRouter);
  }
  if (routes.assistantRouter) {
    app.use('/api/assistant', routes.assistantRouter);
  }
  if (routes.uploadRouter) {
    app.use('/api/uploads', routes.uploadRouter);
  }

  app.use((_req, res) => {
    res.status(404).json({
      error: {
        code: 'NOT_FOUND',
        message: 'Endpoint not found',
      },
    });
  });

  app.use(errorHandler);
  app.locals.db = db;

  return app;
}
