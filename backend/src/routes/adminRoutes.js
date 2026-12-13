import { Router } from 'express';
import { requireRole } from '../middleware/roleMiddleware.js';
import { createEventRepository } from '../models/eventRepository.js';
import { createEventService } from '../services/eventService.js';
import { createBookingRepository } from '../models/bookingRepository.js';
import { createBookingService } from '../services/bookingService.js';

export function createAdminRouter({ db, authenticate }) {
  const eventRepository = createEventRepository(db);
  const eventService = createEventService({ eventRepository });
  const bookingRepository = createBookingRepository(db);
  const bookingService = createBookingService({ bookingRepository });

  const router = Router();
  router.use(authenticate, requireRole('admin'));

  router.get('/events', async (req, res, next) => {
    try {
      const events = await eventService.listAllAdmin(req.user.id);
      res.status(200).json({ events });
    } catch (err) {
      next(err);
    }
  });

  router.get('/stats', async (req, res, next) => {
    try {
      const stats = await bookingService.getAdminStats(req.user.id);
      res.status(200).json({ stats });
    } catch (err) {
      next(err);
    }
  });

  router.get('/bookings', async (req, res, next) => {
    try {
      const limit = Math.min(Math.max(Number(req.query.limit) || 25, 1), 100);
      const bookings = await bookingService.getRecentBookings(limit, req.user.id);
      res.status(200).json({ bookings });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
