function mapEventRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    event_code: row.event_code,
    name: row.name,
    description: row.description,
    venue: row.venue,
    category: row.category,
    event_date: row.event_date,
    ticket_price: Number((row.ticket_price_cents / 100).toFixed(2)),
    ticket_price_cents: row.ticket_price_cents,
    seats_available: row.seats_available,
    total_seats: row.total_seats,
    image_url: row.image_url,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export function createEventRepository(db) {
  const findByIdStmt = db.prepare('SELECT * FROM events WHERE id = ?');
  const findByCodeStmt = db.prepare('SELECT * FROM events WHERE event_code = ? COLLATE NOCASE');
  const insertStmt = db.prepare(`
    INSERT INTO events (
      event_code, name, description, venue, category,
      event_date, ticket_price_cents, seats_available, total_seats, image_url
    )
    VALUES (
      @eventCode, @name, @description, @venue, @category,
      @eventDate, @ticketPriceCents, @seatsAvailable, @totalSeats, @imageUrl
    )
  `);

  const updateStmt = db.prepare(`
    UPDATE events
    SET
      event_code = @eventCode,
      name = @name,
      description = @description,
      venue = @venue,
      category = @category,
      event_date = @eventDate,
      ticket_price_cents = @ticketPriceCents,
      seats_available = @seatsAvailable,
      total_seats = @totalSeats,
      image_url = @imageUrl,
      updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    WHERE id = @id
  `);

  const addSeatsStmt = db.prepare(`
    UPDATE events
    SET
      seats_available = seats_available + @seats,
      total_seats = total_seats + @seats,
      updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    WHERE id = @id
  `);

  const deleteStmt = db.prepare('DELETE FROM events WHERE id = ?');
  const countBookingsStmt = db.prepare('SELECT COUNT(*) AS count FROM bookings WHERE event_id = ?');

  return {
    findById(id) {
      return mapEventRow(findByIdStmt.get(id));
    },

    findByCode(eventCode) {
      return mapEventRow(findByCodeStmt.get(eventCode));
    },

    create(data) {
      const result = insertStmt.run(data);
      return this.findById(result.lastInsertRowid);
    },

    update(id, data) {
      updateStmt.run({ id, ...data });
      return this.findById(id);
    },

    addSeats(id, seats) {
      addSeatsStmt.run({ id, seats });
      return this.findById(id);
    },

    delete(id) {
      return deleteStmt.run(id).changes > 0;
    },

    hasBookings(id) {
      const row = countBookingsStmt.get(id);
      return Number(row?.count || 0) > 0;
    },

    findUpcoming(nowIso) {
      const rows = db
        .prepare(
          `SELECT * FROM events
           WHERE datetime(event_date) > datetime(?)
           ORDER BY datetime(event_date) ASC`
        )
        .all(nowIso);
      return rows.map(mapEventRow);
    },

    findAll() {
      const rows = db
        .prepare('SELECT * FROM events ORDER BY datetime(event_date) DESC')
        .all();
      return rows.map(mapEventRow);
    },

    search({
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

      if (!includePast) {
        clauses.push('datetime(event_date) > datetime(?)');
        params.push(nowIso);
      }
      if (name) {
        clauses.push('(LOWER(name) LIKE ? OR LOWER(event_code) LIKE ? OR LOWER(venue) LIKE ?)');
        const q = `%${name.toLowerCase()}%`;
        params.push(q, q, q);
      }
      if (venue) {
        clauses.push('LOWER(venue) LIKE ?');
        params.push(`%${venue.toLowerCase()}%`);
      }
      if (category) {
        clauses.push('LOWER(category) = ?');
        params.push(category.toLowerCase());
      }
      if (dateFrom) {
        clauses.push('datetime(event_date) >= datetime(?)');
        params.push(dateFrom);
      }
      if (dateTo) {
        clauses.push('datetime(event_date) <= datetime(?)');
        params.push(dateTo);
      }
      if (minPriceCents !== undefined) {
        clauses.push('ticket_price_cents >= ?');
        params.push(minPriceCents);
      }
      if (maxPriceCents !== undefined) {
        clauses.push('ticket_price_cents <= ?');
        params.push(maxPriceCents);
      }

      const whereSql = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
      const rows = db
        .prepare(`SELECT * FROM events ${whereSql} ORDER BY datetime(event_date) ASC`)
        .all(...params);
      return rows.map(mapEventRow);
    },
  };
}
