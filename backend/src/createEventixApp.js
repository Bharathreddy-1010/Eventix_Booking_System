import { createApp } from './app.js';
import { createAuthMiddleware } from './middleware/authMiddleware.js';
import { createAuthRouter } from './routes/authRoutes.js';
import { createEventRouter } from './routes/eventRoutes.js';
import { createBookingRouter } from './routes/bookingRoutes.js';
import { createAdminRouter } from './routes/adminRoutes.js';
import { createAssistantRouter } from './routes/assistantRoutes.js';
import { createUploadRouter } from './routes/uploadRoutes.js';
import { createEventRepository } from './models/eventRepository.js';
import { createBookingRepository } from './models/bookingRepository.js';
import { createBookingService } from './services/bookingService.js';
import { createBookingController } from './controllers/bookingController.js';

/** Assemble the full Eventix Express application with all domain routers wired. */
export function buildEventixApp({ db, config, beforeRequest = null, fetchFn = null }) {
  const authenticate = createAuthMiddleware(config);
  const eventRepository = createEventRepository(db);
  const bookingRepository = createBookingRepository(db);
  const bookingService = createBookingService({ bookingRepository, eventRepository });
  const bookingController = createBookingController(bookingService);

  return createApp({
    db,
    config,
    beforeRequest,
    routes: {
      authRouter: createAuthRouter({ db, config, authenticate }),
      eventRouter: createEventRouter({ db, authenticate, bookingController }),
      bookingRouter: createBookingRouter({ authenticate, bookingController }),
      adminRouter: createAdminRouter({ db, authenticate }),
      assistantRouter: createAssistantRouter({ db, authenticate, config, fetchFn }),
      uploadRouter: createUploadRouter({ db, authenticate }),
    },
  });
}
