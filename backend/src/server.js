import { getConfig } from './config/env.js';
import { createDatabaseConnection } from './database/connection.js';
import { runMigrations } from './database/migrations.js';
import { seedDatabase } from './database/seed.js';
import { createApp } from './app.js';
import { createAuthMiddleware } from './middleware/authMiddleware.js';
import { createAuthRouter } from './routes/authRoutes.js';
import { createEventRouter } from './routes/eventRoutes.js';
import { createBookingRouter } from './routes/bookingRoutes.js';
import { createAdminRouter } from './routes/adminRoutes.js';
import { createEventRepository } from './models/eventRepository.js';
import { createBookingRepository } from './models/bookingRepository.js';
import { createBookingService } from './services/bookingService.js';
import { createBookingController } from './controllers/bookingController.js';

export function bootstrapServer() {
  const config = getConfig();
  const db = createDatabaseConnection(config.dbPath);
  runMigrations(db);

  if (config.nodeEnv !== 'test') {
    seedDatabase(db, config);
  }

  const authenticate = createAuthMiddleware(config);
  const eventRepository = createEventRepository(db);
  const bookingRepository = createBookingRepository(db);
  const bookingService = createBookingService({ bookingRepository, eventRepository });
  const bookingController = createBookingController(bookingService);

  const app = createApp({
    db,
    config,
    routes: {
      authRouter: createAuthRouter({ db, config, authenticate }),
      eventRouter: createEventRouter({ db, authenticate, bookingController }),
      bookingRouter: createBookingRouter({ authenticate, bookingController }),
      adminRouter: createAdminRouter({ db, authenticate }),
    },
  });

  const server = app.listen(config.port, () => {
    console.log(`Eventix API listening on http://localhost:${config.port}`);
  });

  const shutdown = () => {
    server.close(() => {
      db.close();
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  return { app, server, db };
}

bootstrapServer();
