import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { errorHandler } from './middleware/errorHandler.js';

export function createApp({ db, config, routes = {} }) {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: config.corsOrigin,
      credentials: true,
    })
  );
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.status(200).json({ status: 'ok', service: 'eventix-api' });
  });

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
