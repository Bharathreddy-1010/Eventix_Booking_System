export function createBookingController(bookingService) {
  return {
    async book(req, res, next) {
      try {
        const booking = await bookingService.bookTickets({
          userId: req.user.id,
          eventId: req.params.id,
          tickets: req.body?.tickets,
          paymentMethod: req.body?.payment_method,
          paymentLabel: req.body?.payment_label,
        });
        res.status(201).json({ booking });
      } catch (err) {
        next(err);
      }
    },

    async myBookings(req, res, next) {
      try {
        const bookings = await bookingService.getMyBookings(req.user.id);
        res.status(200).json({ bookings });
      } catch (err) {
        next(err);
      }
    },

    async cancel(req, res, next) {
      try {
        const booking = await bookingService.cancelBooking({
          bookingId: req.params.id,
          userId: req.user.id,
        });
        res.status(200).json({ booking });
      } catch (err) {
        next(err);
      }
    },
  };
}
