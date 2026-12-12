import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { errorHandler } from './middleware/errorHandler.js';

function resolveCorsOptions(corsOriginConfig) {
  const raw = typeof corsOriginConfig === 'string' ? corsOriginConfig.trim() : '';
  if (!raw || raw === '*') {
    return { origin: true, credentials: true };
  }

  const allowedOrigins = raw
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);

  return {
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error(`Origin ${origin} is not allowed by CORS`));
    },
    credentials: true,
  };
}

export function createApp({ db, config, routes = {}, beforeRequest = null }) {
  const app = express();

  app.use(helmet());
  app.use(cors(resolveCorsOptions(config.corsOrigin)));
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.status(200).json({ status: 'ok', service: 'eventix-api' });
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
