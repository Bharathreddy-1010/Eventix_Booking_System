import {
  compareTimestampExpr,
  timestampColumnExpr,
  toIsoTimestamp,
} from '../database/sqlHelpers.js';

function mapEventRow(row) {
  if (!row) return null;
  const ticketPriceCents = Number(row.ticket_price_cents);
  return {
    id: Number(row.id),
    created_by:
      row.created_by !== null && row.created_by !== undefined ? Number(row.created_by) : null,
    event_code: row.event_code,
    name: row.name,
    description: row.description,
    venue: row.venue,
    category: row.category,
    event_date: toIsoTimestamp(row.event_date),
    ticket_price: Number((ticketPriceCents / 100).toFixed(2)),
    ticket_price_cents: ticketPriceCents,
    seats_available: Number(row.seats_available),
    total_seats: Number(row.total_seats),
    image_url: row.image_url,
    created_at: toIsoTimestamp(row.created_at),
    updated_at: toIsoTimestamp(row.updated_at),
  };
}

export function createEventRepository(db) {
  const { dialect } = db;

  return {
    async findById(id) {
      const row = await db.get('SELECT * FROM events WHERE id = $1', [id]);
      return mapEventRow(row);
    },

    async findByCode(eventCode) {
      const row = await db.get(
        'SELECT * FROM events WHERE LOWER(event_code) = LOWER($1)',
        [eventCode]
      );
      return mapEventRow(row);
    },

    async create(data) {
      const row = await db.get(
        `INSERT INTO events (
           created_by, event_code, name, description, venue, category,
           event_date, ticket_price_cents, seats_available, total_seats, image_url
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
         RETURNING *`,
        [
          data.createdBy ?? null,
          data.eventCode,
          data.name,
          data.description,
          data.venue,
          data.category,
          data.eventDate,
          data.ticketPriceCents,
          data.seatsAvailable,
          data.totalSeats,
          data.imageUrl,
        ]
      );
      return mapEventRow(row);
    },

    async update(id, data) {
      const nowIso = new Date().toISOString();
      const row = await db.get(
        `UPDATE events
         SET
           event_code = $1,
           name = $2,
           description = $3,
           venue = $4,
           category = $5,
           event_date = $6,
           ticket_price_cents = $7,
           seats_available = $8,
           total_seats = $9,
           image_url = $10,
           updated_at = $11
         WHERE id = $12
         RETURNING *`,
        [
          data.eventCode,
          data.name,
          data.description,
          data.venue,
          data.category,
          data.eventDate,
          data.ticketPriceCents,
          data.seatsAvailable,
          data.totalSeats,
          data.imageUrl,
          nowIso,
          id,
        ]
      );
      return mapEventRow(row);
    },

    async addSeats(id, seats) {
      const nowIso = new Date().toISOString();
      const row = await db.get(
        `UPDATE events
         SET
           seats_available = seats_available + $1,
           total_seats = total_seats + $2,
           updated_at = $3
         WHERE id = $4
         RETURNING *`,
        [seats, seats, nowIso, id]
      );
      return mapEventRow(row);
    },

    async delete(id) {
      const result = await db.query('DELETE FROM events WHERE id = $1', [id]);
      return result.rowCount > 0;
    },

    async hasBookings(id) {
      const row = await db.get(
        'SELECT COUNT(*) AS count FROM bookings WHERE event_id = $1',
        [id]
      );
      return Number(row?.count || 0) > 0;
    },

    async findUpcoming(nowIso) {
      const rows = await db.all(
        `SELECT * FROM events
         WHERE ${compareTimestampExpr(dialect, 'event_date', '>', '$1')}
         ORDER BY ${timestampColumnExpr(dialect, 'event_date')} ASC`,
        [nowIso]
      );
      return rows.map(mapEventRow);
    },

    async findAll({ ownerId = null } = {}) {
      if (ownerId !== null && ownerId !== undefined) {
        const rows = await db.all(
          `SELECT * FROM events
           WHERE created_by = $1
           ORDER BY ${timestampColumnExpr(dialect, 'event_date')} DESC`,
          [ownerId]
        );
        return rows.map(mapEventRow);
      }

      const rows = await db.all(
        `SELECT * FROM events
         ORDER BY ${timestampColumnExpr(dialect, 'event_date')} DESC`
      );
      return rows.map(mapEventRow);
    },

    async search({
      nowIso,
      name,
      venue,
      category,
      dateFrom,
      dateTo,
      minPriceCents,
      maxPriceCents,
      includePast = false,
    }) {
      const clauses = [];
      const params = [];
      const pushParam = (value) => {
        params.push(value);
        return `$${params.length}`;
      };

      if (!includePast) {
        clauses.push(compareTimestampExpr(dialect, 'event_date', '>', pushParam(nowIso)));
      }
      if (name) {
        const ref = pushParam(`%${name.toLowerCase()}%`);
        clauses.push(`(LOWER(name) LIKE ${ref} OR LOWER(event_code) LIKE ${ref} OR LOWER(venue) LIKE ${ref})`);
      }
      if (venue) {
        clauses.push(`LOWER(venue) LIKE ${pushParam(`%${venue.toLowerCase()}%`)}`);
      }
      if (category) {
        clauses.push(`LOWER(category) = ${pushParam(category.toLowerCase())}`);
      }
      if (dateFrom) {
        clauses.push(compareTimestampExpr(dialect, 'event_date', '>=', pushParam(dateFrom)));
      }
      if (dateTo) {
        clauses.push(compareTimestampExpr(dialect, 'event_date', '<=', pushParam(dateTo)));
      }
      if (minPriceCents !== undefined) {
        clauses.push(`ticket_price_cents >= ${pushParam(minPriceCents)}`);
      }
      if (maxPriceCents !== undefined) {
        clauses.push(`ticket_price_cents <= ${pushParam(maxPriceCents)}`);
      }

      const whereSql = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
      const rows = await db.all(
        `SELECT * FROM events ${whereSql} ORDER BY ${timestampColumnExpr(dialect, 'event_date')} ASC`,
        params
      );
      return rows.map(mapEventRow);
    },
  };
}
