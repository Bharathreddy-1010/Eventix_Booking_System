import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
} from '../utils/errors.js';
import {
  compareTimestampExpr,
  scalarMaxFn,
  timestampColumnExpr,
  toIsoTimestamp,
} from '../database/sqlHelpers.js';

function mapBookingRow(row) {
  if (!row) return null;
  const priceAtBookingCents = Number(row.ticket_price_at_booking_cents);
  const totalPriceCents = Number(row.total_price_cents);

  const booking = {
    id: Number(row.id),
    user_id: Number(row.user_id),
    event_id: Number(row.event_id),
    tickets: Number(row.tickets),
    ticket_price_at_booking: Number((priceAtBookingCents / 100).toFixed(2)),
    total_price: Number((totalPriceCents / 100).toFixed(2)),
    booking_date: toIsoTimestamp(row.booking_date),
    status: row.status,
    cancelled_at: toIsoTimestamp(row.cancelled_at),
  };

  if (row.event_name !== undefined) {
    booking.event = {
      id: Number(row.event_id),
      event_code: row.event_code,
      name: row.event_name,
      venue: row.event_venue,
      category: row.event_category,
      event_date: toIsoTimestamp(row.event_date),
      image_url: row.event_image_url,
    };
  }

  if (row.user_email !== undefined) {
    booking.user_name = row.user_name;
    booking.user_email = row.user_email;
  }

  return booking;
}

/** Return true when an event start timestamp is at or before the current instant. */
function hasEventStarted(eventDateValue, nowIso) {
  return new Date(eventDateValue).getTime() <= Date.parse(nowIso);
}

/** Verify an event exists, has not started, and has sufficient seats for booking. */
function assertEventBookable(event, tickets, nowIso) {
  if (!event) {
    throw new NotFoundError('Event not found');
  }

  if (hasEventStarted(event.event_date, nowIso)) {
    throw new BadRequestError('Past or already started events cannot be booked');
  }

  if (Number(event.seats_available) <= 0) {
    throw new ConflictError('This event is sold out', 'EVENT_SOLD_OUT');
  }

  if (Number(event.seats_available) < tickets) {
    throw new ConflictError(
      `Only ${event.seats_available} seat(s) available for this event`
    );
  }
}

/** Verify booking existence, caller ownership, confirmed status, and pre-event cutoff. */
function assertBookingCancellable(booking, userId, nowIso) {
  if (!booking) {
    throw new NotFoundError('Booking not found');
  }

  if (Number(booking.user_id) !== Number(userId)) {
    throw new ForbiddenError('Only the booking owner can cancel this booking');
  }

  if (booking.status === 'cancelled') {
    throw new ConflictError('This booking is already cancelled');
  }

  if (hasEventStarted(booking.event_date, nowIso)) {
    throw new BadRequestError('Bookings cannot be cancelled after the event has started');
  }
}

/** Compute booking total in integer cents while preventing safe-integer overflow. */
function calculateTotalPriceCents(priceCents, tickets) {
  const totalPriceCents = priceCents * tickets;
  if (!Number.isSafeInteger(totalPriceCents) || totalPriceCents < 0) {
    throw new BadRequestError('Calculated booking total exceeds supported limits');
  }
  return totalPriceCents;
}

const BOOKING_WITH_EVENT_BY_ID_SQL = `
  SELECT
    b.*,
    e.event_code,
    e.name AS event_name,
    e.venue AS event_venue,
    e.category AS event_category,
    e.event_date AS event_date,
    e.image_url AS event_image_url
  FROM bookings b
  JOIN events e ON e.id = b.event_id
  WHERE b.id = $1
`;

export function createBookingRepository(db) {
  const { dialect } = db;

  return {
    bookTicketsAtomic({ userId, eventId, tickets, nowIso }) {
      return db.withTransaction(async (tx) => {
        const user = await tx.get('SELECT id FROM users WHERE id = $1', [userId]);
        if (!user) {
          throw new UnauthorizedError('Authenticated user account no longer exists');
        }

        const lockClause = tx.dialect === 'postgres' ? ' FOR UPDATE' : '';
        const event = await tx.get(
          `SELECT * FROM events WHERE id = $1${lockClause}`,
          [eventId]
        );
        assertEventBookable(event, tickets, nowIso);

        const updateRes = await tx.query(
          `UPDATE events
           SET seats_available = seats_available - $1,
               updated_at = $2
           WHERE id = $3 AND seats_available >= $4`,
          [tickets, nowIso, eventId, tickets]
        );

        if (updateRes.rowCount !== 1) {
          throw new ConflictError('Insufficient seats available');
        }

        const priceCents = Number(event.ticket_price_cents);
        const totalPriceCents = calculateTotalPriceCents(priceCents, tickets);

        const inserted = await tx.get(
          `INSERT INTO bookings (
             user_id, event_id, tickets,
             ticket_price_at_booking_cents, total_price_cents,
             booking_date, status
           )
           VALUES ($1, $2, $3, $4, $5, $6, 'confirmed')
           RETURNING id`,
          [userId, eventId, tickets, priceCents, totalPriceCents, nowIso]
        );

        const row = await tx.get(BOOKING_WITH_EVENT_BY_ID_SQL, [inserted.id]);
        return mapBookingRow(row);
      });
    },

    cancelBookingAtomic({ bookingId, userId, nowIso }) {
      return db.withTransaction(async (tx) => {
        const lockClause = tx.dialect === 'postgres' ? ' FOR UPDATE OF b, e' : '';
        const booking = await tx.get(
          `SELECT b.*, e.event_date
           FROM bookings b
           JOIN events e ON e.id = b.event_id
           WHERE b.id = $1${lockClause}`,
          [bookingId]
        );

        assertBookingCancellable(booking, userId, nowIso);

        const cancelRes = await tx.query(
          `UPDATE bookings
           SET status = 'cancelled',
               cancelled_at = $1
           WHERE id = $2 AND status = 'confirmed'`,
          [nowIso, bookingId]
        );

        if (cancelRes.rowCount !== 1) {
          throw new ConflictError('This booking is already cancelled');
        }

        const maxFn = scalarMaxFn(tx.dialect);
        await tx.query(
          `UPDATE events
           SET seats_available = seats_available + $1,
               total_seats = ${maxFn}(total_seats, seats_available + $2),
               updated_at = $3
           WHERE id = $4`,
          [booking.tickets, booking.tickets, nowIso, booking.event_id]
        );

        const row = await tx.get(BOOKING_WITH_EVENT_BY_ID_SQL, [bookingId]);
        return mapBookingRow(row);
      });
    },

    async findByUserId(userId) {
      const rows = await db.all(
        `SELECT
           b.*,
           e.event_code,
           e.name AS event_name,
           e.venue AS event_venue,
           e.category AS event_category,
           e.event_date AS event_date,
           e.image_url AS event_image_url
         FROM bookings b
         JOIN events e ON e.id = b.event_id
         WHERE b.user_id = $1
         ORDER BY ${timestampColumnExpr(dialect, 'b.booking_date')} DESC, b.id DESC`,
        [userId]
      );
      return rows.map(mapBookingRow);
    },

    async listRecentAdmin(limit = 25, ownerId = null) {
      const hasOwner = ownerId !== null && ownerId !== undefined;
      const params = hasOwner ? [ownerId, limit] : [limit];
      const whereClause = hasOwner ? 'WHERE e.created_by = $1' : '';
      const limitRef = hasOwner ? '$2' : '$1';

      const rows = await db.all(
        `SELECT
           b.*,
           e.event_code,
           e.name AS event_name,
           e.venue AS event_venue,
           e.category AS event_category,
           e.event_date AS event_date,
           e.image_url AS event_image_url,
           u.name AS user_name,
           u.email AS user_email
         FROM bookings b
         JOIN events e ON e.id = b.event_id
         JOIN users u ON u.id = b.user_id
         ${whereClause}
         ORDER BY ${timestampColumnExpr(dialect, 'b.booking_date')} DESC, b.id DESC
         LIMIT ${limitRef}`,
        params
      );
      return rows.map(mapBookingRow);
    },

    async getAdminStats(nowIso, ownerId = null) {
      const hasOwner = ownerId !== null && ownerId !== undefined;

      const eventStats = hasOwner
        ? await db.get(
            `SELECT
               COUNT(*) AS total_events,
               COALESCE(SUM(CASE WHEN ${compareTimestampExpr(dialect, 'event_date', '>', '$1')} THEN 1 ELSE 0 END), 0) AS upcoming_events
             FROM events
             WHERE created_by = $2`,
            [nowIso, ownerId]
          )
        : await db.get(
            `SELECT
               COUNT(*) AS total_events,
               COALESCE(SUM(CASE WHEN ${compareTimestampExpr(dialect, 'event_date', '>', '$1')} THEN 1 ELSE 0 END), 0) AS upcoming_events
             FROM events`,
            [nowIso]
          );

      const bookingStats = hasOwner
        ? await db.get(
            `SELECT
               COALESCE(SUM(CASE WHEN b.status = 'confirmed' THEN 1 ELSE 0 END), 0) AS confirmed_bookings,
               COALESCE(SUM(CASE WHEN b.status = 'cancelled' THEN 1 ELSE 0 END), 0) AS cancelled_bookings,
               COALESCE(SUM(CASE WHEN b.status = 'confirmed' THEN b.tickets ELSE 0 END), 0) AS tickets_sold,
               COALESCE(SUM(CASE WHEN b.status = 'confirmed' THEN b.total_price_cents ELSE 0 END), 0) AS revenue_cents
             FROM bookings b
             JOIN events e ON e.id = b.event_id
             WHERE e.created_by = $1`,
            [ownerId]
          )
        : await db.get(
            `SELECT
               COALESCE(SUM(CASE WHEN status = 'confirmed' THEN 1 ELSE 0 END), 0) AS confirmed_bookings,
               COALESCE(SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END), 0) AS cancelled_bookings,
               COALESCE(SUM(CASE WHEN status = 'confirmed' THEN tickets ELSE 0 END), 0) AS tickets_sold,
               COALESCE(SUM(CASE WHEN status = 'confirmed' THEN total_price_cents ELSE 0 END), 0) AS revenue_cents
             FROM bookings`
          );

      return {
        total_events: Number(eventStats?.total_events || 0),
        upcoming_events: Number(eventStats?.upcoming_events || 0),
        confirmed_bookings: Number(bookingStats?.confirmed_bookings || 0),
        cancelled_bookings: Number(bookingStats?.cancelled_bookings || 0),
        tickets_sold: Number(bookingStats?.tickets_sold || 0),
        total_revenue: Number((Number(bookingStats?.revenue_cents || 0) / 100).toFixed(2)),
      };
    },
  };
}
