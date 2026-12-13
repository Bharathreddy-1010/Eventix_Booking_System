import { BadRequestError } from '../utils/errors.js';

/** Parse and validate a strictly positive safe integer parameter from request input. */
function parsePositiveInt(value, fieldName) {
  if (typeof value !== 'number' && typeof value !== 'string') {
    throw new BadRequestError(`${fieldName} must be a whole number of at least 1`);
  }
  if (typeof value === 'string' && !value.trim()) {
    throw new BadRequestError(`${fieldName} must be a whole number of at least 1`);
  }
  const num = Number(value);
  if (!Number.isSafeInteger(num) || num < 1) {
    throw new BadRequestError(`${fieldName} must be a whole number of at least 1`);
  }
  return num;
}

export function createBookingService({ bookingRepository }) {
  return {
    bookTickets({ userId, eventId: rawEventId, tickets: rawTickets }) {
      const eventId = parsePositiveInt(rawEventId, 'event_id');
      const tickets = parsePositiveInt(rawTickets, 'tickets');

      return bookingRepository.bookTicketsAtomic({
        userId,
        eventId,
        tickets,
        nowIso: new Date().toISOString(),
      });
    },

    getMyBookings(userId) {
      return bookingRepository.findByUserId(userId);
    },

    cancelBooking({ bookingId: rawBookingId, userId }) {
      const bookingId = parsePositiveInt(rawBookingId, 'booking_id');
      return bookingRepository.cancelBookingAtomic({
        bookingId,
        userId,
        nowIso: new Date().toISOString(),
      });
    },

    getAdminStats(ownerId = null) {
      return bookingRepository.getAdminStats(new Date().toISOString(), ownerId);
    },

    getRecentBookings(limit = 25, ownerId = null) {
      return bookingRepository.listRecentAdmin(limit, ownerId);
    },
  };
}
