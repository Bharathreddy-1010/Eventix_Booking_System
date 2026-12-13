import crypto from 'node:crypto';
import { BadRequestError } from '../utils/errors.js';

const ALLOWED_PAYMENT_METHODS = new Set(['upi', 'netbanking', 'card', 'wallet', 'direct']);
const DEFAULT_PAYMENT_LABELS = {
  upi: 'UPI',
  netbanking: 'Netbanking',
  card: 'Credit / Debit Card',
  wallet: 'Wallet',
  direct: 'Instant Box Office',
};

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

/** Validate payment rail and generate a server-side transaction reference ID. */
function parsePaymentDetails(rawMethod, rawLabel) {
  let paymentMethod = 'direct';
  if (rawMethod !== undefined && rawMethod !== null) {
    if (typeof rawMethod !== 'string' || !rawMethod.trim()) {
      throw new BadRequestError('Unsupported payment method');
    }
    const normalized = rawMethod.trim().toLowerCase();
    if (!ALLOWED_PAYMENT_METHODS.has(normalized)) {
      throw new BadRequestError('Unsupported payment method. Use upi, netbanking, card, or wallet.');
    }
    paymentMethod = normalized;
  }

  let paymentLabel = DEFAULT_PAYMENT_LABELS[paymentMethod];
  if (typeof rawLabel === 'string' && rawLabel.trim()) {
    paymentLabel = rawLabel.trim().slice(0, 80);
  }

  const token = crypto.randomBytes(4).toString('hex').toUpperCase();
  const paymentReference = `PAY-${paymentMethod.toUpperCase()}-${token}`;

  return { paymentMethod, paymentLabel, paymentReference };
}

export function createBookingService({ bookingRepository }) {
  return {
    bookTickets({
      userId,
      eventId: rawEventId,
      tickets: rawTickets,
      paymentMethod: rawPaymentMethod,
      paymentLabel: rawPaymentLabel,
    }) {
      const eventId = parsePositiveInt(rawEventId, 'event_id');
      const tickets = parsePositiveInt(rawTickets, 'tickets');
      const { paymentMethod, paymentLabel, paymentReference } = parsePaymentDetails(
        rawPaymentMethod,
        rawPaymentLabel
      );

      return bookingRepository.bookTicketsAtomic({
        userId,
        eventId,
        tickets,
        nowIso: new Date().toISOString(),
        paymentMethod,
        paymentLabel,
        paymentReference,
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
