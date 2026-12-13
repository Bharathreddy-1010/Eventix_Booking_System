import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from '../utils/errors.js';

const VALID_CATEGORIES = ['concert', 'conference', 'sports', 'theatre'];

function parsePositiveId(rawId) {
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0) {
    throw new BadRequestError('Invalid event ID');
  }
  return id;
}

function normalizeCategory(category) {
  const normalized = typeof category === 'string' ? category.trim().toLowerCase() : '';
  if (!VALID_CATEGORIES.includes(normalized)) {
    throw new BadRequestError(
      `Category must be one of: ${VALID_CATEGORIES.join(', ')}`
    );
  }
  return normalized;
}

function parseIsoDate(rawDate, fieldName = 'event_date') {
  if (typeof rawDate !== 'string' || !rawDate.trim()) {
    throw new BadRequestError(`${fieldName} is required`);
  }
  const parsed = new Date(rawDate);
  if (Number.isNaN(parsed.getTime())) {
    throw new BadRequestError(`${fieldName} must be a valid ISO date/time`);
  }
  return parsed.toISOString();
}

/** Parse a strict finite number while rejecting null, booleans, objects, and blank strings. */
function parseStrictNumber(rawValue, errorMessage) {
  if (
    rawValue === null ||
    rawValue === undefined ||
    typeof rawValue === 'boolean' ||
    (typeof rawValue === 'string' && !rawValue.trim()) ||
    (typeof rawValue !== 'number' && typeof rawValue !== 'string')
  ) {
    throw new BadRequestError(errorMessage);
  }

  const num = Number(rawValue);
  if (!Number.isFinite(num)) {
    throw new BadRequestError(errorMessage);
  }

  return num;
}

function parsePriceCents(rawPrice, fieldName = 'ticket_price') {
  const errorMessage = `${fieldName} must be a non-negative number`;
  const num = parseStrictNumber(rawPrice, errorMessage);
  if (num < 0) {
    throw new BadRequestError(errorMessage);
  }
  return Math.round(num * 100);
}

function parseWholeSeats(rawSeats, { min = 0, fieldName = 'seats_available' } = {}) {
  const errorMessage = `${fieldName} must be a whole number of at least ${min}`;
  const num = parseStrictNumber(rawSeats, errorMessage);
  if (!Number.isSafeInteger(num) || num < min) {
    throw new BadRequestError(errorMessage);
  }
  return num;
}

function parseOptionalPriceCents(rawValue, fieldName) {
  if (rawValue === undefined || rawValue === '') {
    return undefined;
  }
  return parsePriceCents(rawValue, fieldName);
}

/** Validate and normalize incoming query parameters for event search. */
function parseSearchCriteria(query = {}) {
  const nameSource = query.name ?? query.q;
  const name = typeof nameSource === 'string' ? nameSource.trim() : '';
  const venue = typeof query.venue === 'string' ? query.venue.trim() : '';
  const rawCategory = typeof query.category === 'string' ? query.category.trim().toLowerCase() : '';
  const category = rawCategory && rawCategory !== 'all' ? normalizeCategory(rawCategory) : '';

  const dateFrom = query.date_from ? parseIsoDate(query.date_from, 'date_from') : undefined;
  const dateTo = query.date_to ? parseIsoDate(query.date_to, 'date_to') : undefined;
  if (dateFrom && dateTo && dateFrom > dateTo) {
    throw new BadRequestError('date_from cannot be after date_to');
  }

  const minPriceCents = parseOptionalPriceCents(query.min_price, 'min_price');
  const maxPriceCents = parseOptionalPriceCents(query.max_price, 'max_price');
  if (minPriceCents !== undefined && maxPriceCents !== undefined && minPriceCents > maxPriceCents) {
    throw new BadRequestError('min_price cannot exceed max_price');
  }

  return {
    name,
    venue,
    category,
    dateFrom,
    dateTo,
    minPriceCents,
    maxPriceCents,
  };
}

export function createEventService({ eventRepository }) {
  /** Parse an event ID and fetch its record, throwing NotFoundError if absent. */
  async function requireExistingEvent(rawId) {
    const id = parsePositiveId(rawId);
    const existing = await eventRepository.findById(id);
    if (!existing) {
      throw new NotFoundError('Event not found');
    }
    return existing;
  }

  /** Verify the acting admin owns the target event when an actor ID is provided. */
  function assertEventOwnership(existing, actorUserId) {
    if (actorUserId === null || actorUserId === undefined) {
      return;
    }
    if (Number(existing.created_by) !== Number(actorUserId)) {
      throw new ForbiddenError("You do not have permission to manage another admin's event");
    }
  }

  return {
    listUpcoming() {
      return eventRepository.findUpcoming(new Date().toISOString());
    },

    listAllAdmin(ownerId = null) {
      return eventRepository.findAll({ ownerId });
    },

    getById(rawId) {
      return requireExistingEvent(rawId);
    },

    search(query = {}) {
      const criteria = parseSearchCriteria(query);
      return eventRepository.search({
        nowIso: new Date().toISOString(),
        ...criteria,
      });
    },

    async create(payload = {}, actorUserId = null) {
      const eventCode =
        typeof payload.event_code === 'string' ? payload.event_code.trim().toUpperCase() : '';
      const name = typeof payload.name === 'string' ? payload.name.trim() : '';
      const description =
        typeof payload.description === 'string' ? payload.description.trim() : '';
      const venue = typeof payload.venue === 'string' ? payload.venue.trim() : '';
      const imageUrl = typeof payload.image_url === 'string' ? payload.image_url.trim() : '';

      if (!eventCode) {
        throw new BadRequestError('event_code is required');
      }
      if (!name) {
        throw new BadRequestError('name is required');
      }
      if (!venue) {
        throw new BadRequestError('venue is required');
      }

      const category = normalizeCategory(payload.category);
      const eventDate = parseIsoDate(payload.event_date, 'event_date');
      const ticketPriceCents = parsePriceCents(payload.ticket_price);
      const seatsAvailable = parseWholeSeats(payload.seats_available, {
        min: 0,
        fieldName: 'seats_available',
      });
      const totalSeats =
        payload.total_seats !== undefined
          ? parseWholeSeats(payload.total_seats, { min: seatsAvailable, fieldName: 'total_seats' })
          : seatsAvailable;

      const duplicate = await eventRepository.findByCode(eventCode);
      if (duplicate) {
        throw new ConflictError(`An event with event code "${eventCode}" already exists`);
      }

      const createdBy =
        actorUserId !== null && actorUserId !== undefined ? Number(actorUserId) : null;

      return eventRepository.create({
        createdBy,
        eventCode,
        name,
        description,
        venue,
        category,
        eventDate,
        ticketPriceCents,
        seatsAvailable,
        totalSeats,
        imageUrl,
      });
    },

    async update(rawId, payload = {}, actorUserId = null) {
      const existing = await requireExistingEvent(rawId);
      assertEventOwnership(existing, actorUserId);
      const id = existing.id;

      const eventCode =
        payload.event_code !== undefined
          ? String(payload.event_code).trim().toUpperCase()
          : existing.event_code;
      if (!eventCode) {
        throw new BadRequestError('event_code cannot be empty');
      }

      if (eventCode.toLowerCase() !== existing.event_code.toLowerCase()) {
        const collision = await eventRepository.findByCode(eventCode);
        if (collision && collision.id !== id) {
          throw new ConflictError(`An event with event code "${eventCode}" already exists`);
        }
      }

      const name =
        payload.name !== undefined ? String(payload.name).trim() : existing.name;
      if (!name) {
        throw new BadRequestError('name cannot be empty');
      }

      const venue =
        payload.venue !== undefined ? String(payload.venue).trim() : existing.venue;
      if (!venue) {
        throw new BadRequestError('venue cannot be empty');
      }

      const description =
        payload.description !== undefined
          ? String(payload.description).trim()
          : existing.description;
      const imageUrl =
        payload.image_url !== undefined
          ? String(payload.image_url).trim()
          : existing.image_url;
      const category =
        payload.category !== undefined
          ? normalizeCategory(payload.category)
          : existing.category;
      const eventDate =
        payload.event_date !== undefined
          ? parseIsoDate(payload.event_date, 'event_date')
          : existing.event_date;
      const ticketPriceCents =
        payload.ticket_price !== undefined
          ? parsePriceCents(payload.ticket_price)
          : existing.ticket_price_cents;
      const seatsAvailable =
        payload.seats_available !== undefined
          ? parseWholeSeats(payload.seats_available, {
              min: 0,
              fieldName: 'seats_available',
            })
          : existing.seats_available;
      const totalSeats =
        payload.total_seats !== undefined
          ? parseWholeSeats(payload.total_seats, {
              min: seatsAvailable,
              fieldName: 'total_seats',
            })
          : Math.max(existing.total_seats, seatsAvailable);

      return eventRepository.update(id, {
        eventCode,
        name,
        description,
        venue,
        category,
        eventDate,
        ticketPriceCents,
        seatsAvailable,
        totalSeats,
        imageUrl,
      });
    },

    async addSeats(rawId, payload = {}, actorUserId = null) {
      const existing = await requireExistingEvent(rawId);
      assertEventOwnership(existing, actorUserId);
      const seats = parseWholeSeats(payload.seats, { min: 1, fieldName: 'seats' });
      if (!Number.isSafeInteger(existing.total_seats + seats)) {
        throw new BadRequestError('Added seats exceed maximum supported capacity');
      }
      return eventRepository.addSeats(existing.id, seats);
    },

    async delete(rawId, actorUserId = null) {
      const existing = await requireExistingEvent(rawId);
      assertEventOwnership(existing, actorUserId);
      const id = existing.id;

      if (await eventRepository.hasBookings(id)) {
        throw new ConflictError(
          'Cannot delete an event that has existing bookings; cancel or archive instead'
        );
      }

      await eventRepository.delete(id);
      return { deleted: true, id };
    },
  };
}
