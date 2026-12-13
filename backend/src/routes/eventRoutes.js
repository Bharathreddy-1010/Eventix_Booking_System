import { Router } from 'express';
import { createEventRepository } from '../models/eventRepository.js';
import { createEventService } from '../services/eventService.js';
import { createEventController } from '../controllers/eventController.js';
import { requireRole } from '../middleware/roleMiddleware.js';

export function createEventRouter({ db, authenticate, bookingController = null }) {
  const eventRepository = createEventRepository(db);
  const eventService = createEventService({ eventRepository });
  const eventController = createEventController(eventService);

  const router = Router();

  // Public event discovery endpoints (no login required to browse upcoming listings)
  // Search must be registered before /:id
  router.get('/search', eventController.search);
  router.get('/', eventController.listUpcoming);
  router.get('/:id', eventController.getById);

  // Protected admin management & booking endpoints
  router.post('/', authenticate, requireRole('admin'), eventController.create);
  router.put('/:id', authenticate, requireRole('admin'), eventController.update);
  router.delete('/:id', authenticate, requireRole('admin'), eventController.remove);
  router.post('/:id/add-seats', authenticate, requireRole('admin'), eventController.addSeats);

  if (bookingController) {
    router.post('/:id/book', authenticate, bookingController.book);
  }

  return router;
}
