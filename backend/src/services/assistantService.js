import { BadRequestError, ForbiddenError, NotFoundError } from '../utils/errors.js';
import {
  normalizeCategoryInput,
  parseMessageDeterministically,
} from './assistantParser.js';

const DEFAULT_COVER_BY_CATEGORY = {
  concert: '/images/covers/concert-01.jpg',
  sports: '/images/covers/sports-01.jpg',
  theatre: '/images/covers/theatre-01.jpg',
  conference: '/images/covers/conference-01.jpg',
};

const ADMIN_ONLY_INTENTS = new Set([
  'admin_create_event',
  'admin_add_seats',
  'admin_update_event',
  'admin_delete_event',
  'admin_stats',
  'admin_recent_bookings',
  'admin_list_events',
]);

function findMatchingEvent(events, { eventId, eventCode, queryText }) {
  if (eventId) {
    return events.find((ev) => Number(ev.id) === Number(eventId)) || null;
  }
  if (eventCode) {
    const codeMatch = events.find(
      (ev) => ev.event_code.toLowerCase() === eventCode.trim().toLowerCase()
    );
    if (codeMatch) return codeMatch;
  }
  if (!queryText) return null;

  const normalizedQuery = queryText.trim().toLowerCase();
  const exact = events.find((ev) => ev.name.toLowerCase() === normalizedQuery);
  if (exact) return exact;

  const sortedByNameLen = [...events].sort((a, b) => b.name.length - a.name.length);
  return (
    sortedByNameLen.find(
      (ev) =>
        normalizedQuery.includes(ev.name.toLowerCase()) ||
        ev.name.toLowerCase().includes(normalizedQuery) ||
        normalizedQuery.includes(ev.event_code.toLowerCase())
    ) || null
  );
}

function buildRoleSuggestions(role) {
  if (role === 'admin') {
    return [
      'Show admin stats',
      'Create event Jazz Night, code CON-2027-JAZ, category concert, venue Blue Note, date 2027-06-15T19:30:00Z, price 1499, seats 100',
      'Show upcoming events',
      'Open admin dashboard',
    ];
  }
  return [
    'Show upcoming events',
    'Find music concerts under 2000',
    'Track my bookings',
    'Take me to my bookings page',
  ];
}

function formatMissingFieldsPrompt(draft, missingFields) {
  const captured = Object.entries(draft)
    .filter(([, v]) => v !== undefined && v !== '')
    .map(([k, v]) => `${k}: ${v}`)
    .join(', ');
  const prefix = captured ? `Got (${captured}). ` : '';
  return `${prefix}Please provide the remaining event details: ${missingFields.join(', ')}. Example: "code CON-2027-MID, venue Courtyard Bengaluru, date 2027-06-20T19:30:00Z, price 899, seats 150".`;
}

function normalizeGroqParsedIntent(raw) {
  if (!raw || typeof raw.intent !== 'string' || !raw.intent.trim()) {
    return null;
  }
  const nested =
    raw.parameters && typeof raw.parameters === 'object' ? raw.parameters : {};
  const merged = { ...nested, ...raw };

  return {
    ...merged,
    intent: merged.intent.trim(),
    event_id: merged.event_id ?? merged.eventId,
    event_code: merged.event_code ?? merged.eventCode ?? merged.code,
    event_name: merged.event_name ?? merged.eventName ?? merged.name,
    tickets: merged.tickets ?? merged.quantity,
    booking_id: merged.booking_id ?? merged.bookingId,
    seats: merged.seats ?? merged.seat_count,
  };
}

export function createAssistantService({
  eventRepository,
  eventService,
  bookingService,
  groqClient = null,
}) {
  function assertAdmin(user) {
    if (user?.role !== 'admin') {
      throw new ForbiddenError('Admin privileges are required for this action');
    }
  }

  async function resolveEventFromParsed(parsed, rawMessage, preferredOwnerId = null) {
    const allEvents = await eventRepository.findAll();
    const prioritizedEvents =
      preferredOwnerId !== null && preferredOwnerId !== undefined
        ? [
            ...allEvents.filter((ev) => Number(ev.created_by) === Number(preferredOwnerId)),
            ...allEvents.filter((ev) => Number(ev.created_by) !== Number(preferredOwnerId)),
          ]
        : allEvents;
    const event = findMatchingEvent(prioritizedEvents, {
      eventId: parsed.event_id,
      eventCode: parsed.event_code,
      queryText: parsed.event_name || rawMessage,
    });
    if (!event) {
      throw new NotFoundError(
        'Could not find a matching event. Try specifying the event code or full name.'
      );
    }
    return event;
  }

  async function executeIntent({ intent, parsed, user, trimmedMessage, context }) {
    const userId = Number(user?.id);
    const userRole = user?.role || 'user';

    switch (intent) {
      case 'navigate': {
        let targetPath = parsed.path;
        let label = 'Requested Page';
        let event = null;

        if (!targetPath) {
          event = await resolveEventFromParsed(parsed, trimmedMessage);
          targetPath = `/events/${event.id}`;
          label = event.name;
        } else if (targetPath === '/bookings') {
          label = 'My Bookings';
        } else if (targetPath === '/admin') {
          label = 'Box Office Admin';
        } else if (targetPath === '/') {
          label = 'Upcoming Events';
        }

        return {
          intent: 'navigate',
          reply: `Navigating you to ${label} (${targetPath}).`,
          action: { type: 'navigate', path: targetPath, label },
          data: event ? { event } : {},
          suggestions: buildRoleSuggestions(userRole),
        };
      }

      case 'list_events':
      case 'search_events': {
        const filters = parsed.filters && typeof parsed.filters === 'object' ? parsed.filters : {};
        const hasFilters = Object.values(filters).some((v) => v !== undefined && v !== '');
        const events = hasFilters
          ? await eventService.search(filters)
          : await eventService.listUpcoming();

        return {
          intent: hasFilters ? 'search_events' : 'list_events',
          reply: events.length
            ? `Found ${events.length} upcoming event(s): ${events
                .slice(0, 4)
                .map((e) => `${e.name} (${e.event_code}, ₹${e.ticket_price}, ${e.seats_available} seats)`)
                .join('; ')}.`
            : 'No upcoming events matched those filters.',
          action: { type: 'show_events', path: hasFilters ? '/' : undefined },
          data: { events, filters },
          suggestions: events.slice(0, 2).map((e) => `Book 2 tickets for ${e.event_code}`),
        };
      }

      case 'book_tickets': {
        const event = await resolveEventFromParsed(parsed, trimmedMessage);

        if (parsed.tickets === undefined || parsed.tickets === null || parsed.tickets === '') {
          return {
            intent: 'clarify_booking',
            reply: `How many tickets would you like to book for "${event.name}" (₹${event.ticket_price} each, ${event.seats_available} seats available)?`,
            pendingAction: {
              type: 'book_tickets',
              eventId: event.id,
              eventName: event.name,
              eventCode: event.event_code,
            },
            data: { event },
            suggestions: ['1 ticket', '2 tickets', '3 tickets', 'Cancel'],
          };
        }

        const booking = await bookingService.bookTickets({
          userId,
          eventId: event.id,
          tickets: parsed.tickets,
        });
        const updatedEvent = await eventService.getById(event.id);

        return {
          intent: 'book_tickets',
          reply: `Confirmed! Booked ${booking.tickets} ticket(s) for "${event.name}" (Booking #${booking.id}, Total ₹${booking.total_price}). Remaining seats: ${updatedEvent.seats_available}.`,
          action: { type: 'booking_created', path: '/bookings', refresh: ['events', 'bookings'] },
          data: { booking, event: updatedEvent },
          suggestions: [
            `Track booking #${booking.id}`,
            `Cancel booking #${booking.id}`,
            'Open my bookings',
          ],
        };
      }

      case 'track_bookings': {
        const allBookings = await bookingService.getMyBookings(userId);
        const bookings = parsed.booking_id
          ? allBookings.filter((b) => Number(b.id) === Number(parsed.booking_id))
          : allBookings;

        if (parsed.booking_id && bookings.length === 0) {
          throw new NotFoundError(`Booking #${parsed.booking_id} was not found in your account`);
        }

        return {
          intent: 'track_bookings',
          reply: bookings.length
            ? bookings
                .slice(0, 5)
                .map(
                  (b) =>
                    `#${b.id}: ${b.event?.name || `Event #${b.event_id}`} — ${b.tickets} ticket(s), ₹${b.total_price} (${b.status})`
                )
                .join(' | ')
            : 'You do not have any bookings yet.',
          action: { type: 'show_bookings' },
          data: { bookings },
          suggestions: bookings
            .filter((b) => b.status === 'confirmed')
            .slice(0, 2)
            .map((b) => `Cancel booking #${b.id}`),
        };
      }

      case 'cancel_booking': {
        let targetBookingId = parsed.booking_id;
        if (!targetBookingId) {
          const myBookings = await bookingService.getMyBookings(userId);
          const confirmed = myBookings.filter((b) => b.status === 'confirmed');
          const queryLower = (parsed.event_name || trimmedMessage).toLowerCase();
          const matched =
            confirmed.find(
              (b) => b.event?.name && queryLower.includes(b.event.name.toLowerCase())
            ) || (confirmed.length === 1 ? confirmed[0] : null);

          if (!matched) {
            throw new NotFoundError(
              'Could not identify which confirmed booking to cancel. Please include the booking ID (e.g., "Cancel booking #1").'
            );
          }
          targetBookingId = matched.id;
        }

        const booking = await bookingService.cancelBooking({
          bookingId: targetBookingId,
          userId,
        });

        return {
          intent: 'cancel_booking',
          reply: `Booking #${booking.id} has been cancelled and ${booking.tickets} seat(s) were restored.`,
          action: { type: 'booking_cancelled', refresh: ['events', 'bookings'] },
          data: { booking },
          suggestions: ['Track my bookings', 'Show upcoming events'],
        };
      }

      case 'admin_create_event': {
        const incomingDraft =
          parsed.event_payload && typeof parsed.event_payload === 'object'
            ? parsed.event_payload
            : {};
        const mergedDraft = {
          ...(context?.pendingAction?.type === 'admin_create_event'
            ? context.pendingAction.draft || {}
            : {}),
          ...incomingDraft,
        };

        const requiredFields = [
          'name',
          'event_code',
          'category',
          'venue',
          'event_date',
          'ticket_price',
          'seats_available',
        ];
        const missingFields = requiredFields.filter(
          (field) =>
            mergedDraft[field] === undefined ||
            mergedDraft[field] === null ||
            mergedDraft[field] === ''
        );

        if (missingFields.length > 0) {
          return {
            intent: 'clarify_create_event',
            reply: formatMissingFieldsPrompt(mergedDraft, missingFields),
            pendingAction: {
              type: 'admin_create_event',
              draft: mergedDraft,
              missingFields,
            },
            suggestions: ['Cancel'],
          };
        }

        const normalizedCat = normalizeCategoryInput(mergedDraft.category) || mergedDraft.category;
        const payload = {
          ...mergedDraft,
          category: normalizedCat,
          image_url:
            mergedDraft.image_url ||
            DEFAULT_COVER_BY_CATEGORY[normalizedCat] ||
            '/images/covers/concert-01.jpg',
        };

        const event = await eventService.create(payload, userId);

        return {
          intent: 'admin_create_event',
          reply: `Created event "${event.name}" (${event.event_code}) at ${event.venue} with ${event.seats_available} seats at ₹${event.ticket_price}.`,
          action: { type: 'event_created', path: '/admin', refresh: ['events', 'admin'] },
          data: { event },
          suggestions: [
            `Add 50 seats to event ${event.id}`,
            'Show admin stats',
            'Open admin dashboard',
          ],
        };
      }

      case 'admin_add_seats': {
        const event = await resolveEventFromParsed(parsed, trimmedMessage, userId);
        const updated = await eventService.addSeats(event.id, { seats: parsed.seats }, userId);

        return {
          intent: 'admin_add_seats',
          reply: `Added ${parsed.seats} seat(s) to "${updated.name}" (${updated.event_code}). Seats available: ${updated.seats_available}.`,
          action: { type: 'seats_added', refresh: ['events', 'admin'] },
          data: { event: updated },
          suggestions: ['Show admin stats', `Delete event ${updated.id}`],
        };
      }

      case 'admin_update_event': {
        const event = await resolveEventFromParsed(parsed, trimmedMessage, userId);
        const patch =
          parsed.update_patch && typeof parsed.update_patch === 'object' ? parsed.update_patch : {};
        if (Object.keys(patch).length === 0) {
          throw new BadRequestError(
            'Specify at least one field to update (for example: "Update event 1 price to 1599").'
          );
        }
        const updated = await eventService.update(event.id, patch, userId);

        return {
          intent: 'admin_update_event',
          reply: `Updated "${updated.name}" (${updated.event_code}) successfully.`,
          action: { type: 'event_updated', refresh: ['events', 'admin'] },
          data: { event: updated },
          suggestions: ['Show admin stats', 'Open admin dashboard'],
        };
      }

      case 'admin_delete_event': {
        const event = await resolveEventFromParsed(parsed, trimmedMessage, userId);
        const deletion = await eventService.delete(event.id, userId);

        return {
          intent: 'admin_delete_event',
          reply: `Deleted event "${event.name}" (${event.event_code}).`,
          action: { type: 'event_deleted', refresh: ['events', 'admin'] },
          data: { deletion, eventId: event.id },
          suggestions: ['Show admin stats', 'Open admin dashboard'],
        };
      }

      case 'admin_stats': {
        const stats = await bookingService.getAdminStats(userId);
        return {
          intent: 'admin_stats',
          reply: `Admin Overview: ${stats.total_events} total event(s) (${stats.upcoming_events} upcoming), ${stats.tickets_sold} tickets sold, ${stats.confirmed_bookings} confirmed / ${stats.cancelled_bookings} cancelled, Net revenue: ₹${stats.total_revenue}.`,
          action: { type: 'show_admin_stats' },
          data: { stats },
          suggestions: ['Show recent bookings', 'Open admin dashboard'],
        };
      }

      case 'admin_recent_bookings': {
        const bookings = await bookingService.getRecentBookings(15, userId);
        return {
          intent: 'admin_recent_bookings',
          reply: bookings.length
            ? `Latest ${bookings.length} booking(s): ${bookings
                .slice(0, 5)
                .map(
                  (b) =>
                    `#${b.id} (${b.event?.name || `Event #${b.event_id}`}, ${b.tickets}x, ₹${b.total_price}, ${b.status})`
                )
                .join(' | ')}.`
            : 'No bookings recorded yet.',
          action: { type: 'show_bookings' },
          data: { bookings },
          suggestions: ['Show admin stats', 'Open admin dashboard'],
        };
      }

      case 'admin_list_events': {
        const events = await eventService.listAllAdmin(userId);
        return {
          intent: 'admin_list_events',
          reply: `Loaded ${events.length} total event(s) in Admin catalog.`,
          action: { type: 'show_events' },
          data: { events },
          suggestions: ['Show admin stats', 'Open admin dashboard'],
        };
      }

      case 'chat':
      case 'help':
      default: {
        const fallbackHelp =
          userRole === 'admin'
            ? 'I am NaviBoo, your Eventix AI Assistant. I can help you search & book tickets, track or cancel bookings, navigate pages, create/update/delete events, add seats, and inspect admin analytics.'
            : 'I am NaviBoo, your Eventix AI Assistant. I can help you search upcoming events, book tickets, track or cancel your bookings, and navigate across Eventix.';
        return {
          intent: parsed.intent === 'chat' ? 'chat' : 'help',
          reply: parsed.reply || fallbackHelp,
          action: null,
          data: {},
          suggestions: buildRoleSuggestions(userRole),
        };
      }
    }
  }

  return {
    async handleMessage({ user, message, context = {} }) {
      if (typeof message !== 'string' || !message.trim()) {
        throw new BadRequestError('message is required');
      }

      const trimmedMessage = message.trim();
      const userId = Number(user?.id);
      const userRole = user?.role || 'user';

      let provider = 'local';
      let parsed = null;
      const deterministicParsed = parseMessageDeterministically({
        message: trimmedMessage,
        context,
      });

      if (groqClient?.isEnabled) {
        const [upcomingEvents, userBookings] = await Promise.all([
          eventService.listUpcoming().catch(() => []),
          bookingService.getMyBookings(userId).catch(() => []),
        ]);
        const groqParsed = normalizeGroqParsedIntent(
          await groqClient.parseIntent({
            message: trimmedMessage,
            userRole,
            context,
            upcomingEvents,
            userBookings,
          })
        );
        if (groqParsed) {
          parsed = {
            ...deterministicParsed,
            ...Object.fromEntries(
              Object.entries(groqParsed).filter(
                ([, value]) => value !== undefined && value !== null && value !== ''
              )
            ),
          };
          provider = 'groq';
        }
      }

      if (!parsed) {
        parsed = deterministicParsed;
      }

      const intent = parsed.intent || 'help';

      if (ADMIN_ONLY_INTENTS.has(intent) || (intent === 'navigate' && parsed.path === '/admin')) {
        assertAdmin(user);
      }

      const result = await executeIntent({
        intent,
        parsed,
        user,
        trimmedMessage,
        context,
      });

      if (provider === 'groq' && groqClient?.isEnabled) {
        const groundedReply = await groqClient.formatReply({
          message: trimmedMessage,
          intent: result.intent,
          executionData: result.data,
          fallbackReply: result.reply,
        });
        if (groundedReply) {
          result.reply = groundedReply;
        } else if (
          typeof parsed.reply === 'string' &&
          parsed.reply.trim() &&
          result.intent === 'chat'
        ) {
          result.reply = parsed.reply.trim();
        }
      }

      return {
        provider,
        groqStatus: groqClient?.getLastStatus?.() || (groqClient?.isEnabled ? 'ok' : 'disabled'),
        pendingAction: null,
        ...result,
      };
    },
  };
}
