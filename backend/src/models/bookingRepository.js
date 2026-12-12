import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
} from '../utils/errors.js';

function mapBookingRow(row) {
  if (!row) return null;
  const booking = {
    id: row.id,
    user_id: row.user_id,
    event_id: row.event_id,
    tickets: row.tickets,
    ticket_price_at_booking: Number((row.ticket_price_at_booking_cents / 100).toFixed(2)),
    total_price: Number((row.total_price_cents / 100).toFixed(2)),
    booking_date: row.booking_date,
    status: row.status,
    cancelled_at: row.cancelled_at || null,
  };

  if (row.event_name !== undefined) {
    booking.event = {
      id: row.event_id,
      event_code: row.event_code,
      name: row.event_name,
      venue: row.event_venue,
      category: row.event_category,
      event_date: row.event_date,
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
function hasEventStarted(eventDateIso, nowIso) {
  return new Date(eventDateIso).getTime() <= Date.parse(nowIso);
}

/** Verify an event exists, has not started, and has sufficient seats for booking. */
function assertEventBookable(event, tickets, nowIso) {
  if (!event) {
    throw new NotFoundError('Event not found');
  }

  if (hasEventStarted(event.event_date, nowIso)) {
    throw new BadRequestError('Past or already started events cannot be booked');
  }

  if (event.seats_available <= 0) {
    throw new ConflictError('This event is sold out', 'EVENT_SOLD_OUT');
  }

  if (event.seats_available < tickets) {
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

  if (booking.user_id !== userId) {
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

export function createBookingRepository(db) {
  const getBookingWithEventStmt = db.prepare(`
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
    WHERE b.id = ?
  `);

  const listByUserStmt = db.prepare(`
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
    WHERE b.user_id = ?
    ORDER BY datetime(b.booking_date) DESC, b.id DESC
  `);

  const listRecentAdminStmt = db.prepare(`
    SELECT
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
    ORDER BY datetime(b.booking_date) DESC, b.id DESC
    LIMIT ?
  `);

  const bookTx = db.transaction(({ userId, eventId, tickets, nowIso }) => {
    const user = db.prepare('SELECT id FROM users WHERE id = ?').get(userId);
    if (!user) {
      throw new UnauthorizedError('Authenticated user account no longer exists');
    }

    const event = db.prepare('SELECT * FROM events WHERE id = ?').get(eventId);
    assertEventBookable(event, tickets, nowIso);

    const updateRes = db
      .prepare(
        `UPDATE events
         SET seats_available = seats_available - ?,
             updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
         WHERE id = ? AND seats_available >= ?`
      )
      .run(tickets, eventId, tickets);

    if (updateRes.changes !== 1) {
      throw new ConflictError('Insufficient seats available');
    }

    const priceCents = event.ticket_price_cents;
    const totalPriceCents = calculateTotalPriceCents(priceCents, tickets);

    const insertRes = db
      .prepare(
        `INSERT INTO bookings (
           user_id, event_id, tickets,
           ticket_price_at_booking_cents, total_price_cents,
           booking_date, status
         )
         VALUES (?, ?, ?, ?, ?, ?, 'confirmed')`
      )
      .run(userId, eventId, tickets, priceCents, totalPriceCents, nowIso);

    return mapBookingRow(getBookingWithEventStmt.get(insertRes.lastInsertRowid));
  });

  const cancelTx = db.transaction(({ bookingId, userId, nowIso }) => {
    const booking = db
      .prepare(
        `SELECT b.*, e.event_date
         FROM bookings b
         JOIN events e ON e.id = b.event_id
         WHERE b.id = ?`
      )
      .get(bookingId);

    assertBookingCancellable(booking, userId, nowIso);

    const cancelRes = db
      .prepare(
        `UPDATE bookings
         SET status = 'cancelled',
             cancelled_at = ?
         WHERE id = ? AND status = 'confirmed'`
      )
      .run(nowIso, bookingId);

    if (cancelRes.changes !== 1) {
      throw new ConflictError('This booking is already cancelled');
    }

    db.prepare(
      `UPDATE events
       SET seats_available = seats_available + ?,
           total_seats = MAX(total_seats, seats_available + ?),
           updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
       WHERE id = ?`
    ).run(booking.tickets, booking.tickets, booking.event_id);

    return mapBookingRow(getBookingWithEventStmt.get(bookingId));
  });

  return {
    bookTicketsAtomic(params) {
      return bookTx.immediate(params);
    },

    cancelBookingAtomic(params) {
      return cancelTx.immediate(params);
    },

    findByUserId(userId) {
      return listByUserStmt.all(userId).map(mapBookingRow);
    },

    listRecentAdmin(limit = 25) {
      return listRecentAdminStmt.all(limit).map(mapBookingRow);
    },

    getAdminStats(nowIso) {
      const eventStats = db
        .prepare(
          `SELECT
             COUNT(*) AS total_events,
             SUM(CASE WHEN datetime(event_date) > datetime(?) THEN 1 ELSE 0 END) AS upcoming_events
           FROM events`
        )
        .get(nowIso);

      const bookingStats = db
        .prepare(
          `SELECT
             SUM(CASE WHEN status = 'confirmed' THEN 1 ELSE 0 END) AS confirmed_bookings,
             SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END) AS cancelled_bookings,
             COALESCE(SUM(CASE WHEN status = 'confirmed' THEN tickets ELSE 0 END), 0) AS tickets_sold,
             COALESCE(SUM(CASE WHEN status = 'confirmed' THEN total_price_cents ELSE 0 END), 0) AS revenue_cents
           FROM bookings`
        )
        .get();

      return {
        total_events: Number(eventStats?.total_events || 0),
        upcoming_events: Number(eventStats?.upcoming_events || 0),
        confirmed_bookings: Number(bookingStats?.confirmed_bookings || 0),
        cancelled_bookings: Number(bookingStats?.cancelled_bookings || 0),
        tickets_sold: Number(bookingStats?.tickets_sold || 0),
        total_revenue: Number(((bookingStats?.revenue_cents || 0) / 100).toFixed(2)),
      };
    },
  };
}
