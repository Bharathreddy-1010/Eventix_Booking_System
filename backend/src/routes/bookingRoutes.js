import { Router } from 'express';

export function createBookingRouter({ authenticate, bookingController }) {
  const router = Router();
  router.use(authenticate);

  router.get('/me', bookingController.myBookings);
  router.post('/:id/cancel', bookingController.cancel);

  return router;
}
