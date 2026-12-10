export function createBookingController(bookingService) {
  return {
    book(req, res, next) {
      try {
        const booking = bookingService.bookTickets({
          userId: req.user.id,
          eventId: req.params.id,
          tickets: req.body?.tickets,
        });
        res.status(201).json({ booking });
      } catch (err) {
        next(err);
      }
    },

    myBookings(req, res, next) {
      try {
        const bookings = bookingService.getMyBookings(req.user.id);
        res.status(200).json({ bookings });
      } catch (err) {
        next(err);
      }
    },

    cancel(req, res, next) {
      try {
        const booking = bookingService.cancelBooking({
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
