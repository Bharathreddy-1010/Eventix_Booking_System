export const CATEGORY_ALIASES = {
  concert: 'concert',
  concerts: 'concert',
  music: 'concert',
  gig: 'concert',
  gigs: 'concert',
  conference: 'conference',
  conferences: 'conference',
  summit: 'conference',
  forum: 'conference',
  tech: 'conference',
  sport: 'sports',
  sports: 'sports',
  match: 'sports',
  cricket: 'sports',
  football: 'sports',
  theatre: 'theatre',
  theater: 'theatre',
  drama: 'theatre',
  play: 'theatre',
};

export function normalizeCategoryInput(raw) {
  if (!raw || typeof raw !== 'string') return '';
  return CATEGORY_ALIASES[raw.trim().toLowerCase()] || '';
}

export function detectCategoryInText(text) {
  const lower = text.toLowerCase();
  for (const [alias, canonical] of Object.entries(CATEGORY_ALIASES)) {
    if (new RegExp(`\\b${alias}\\b`, 'i').test(lower)) {
      return canonical;
    }
  }
  return '';
}

export function extractEventCodeFromText(text) {
  const explicitMatch = text.match(
    /(?:event[_\s-]?code|code)\s*[:=#]?\s*([A-Za-z0-9][A-Za-z0-9-]{2,})/i
  );
  if (explicitMatch) {
    return explicitMatch[1].toUpperCase();
  }
  const tokenMatch = text.match(/\b([A-Z]{2,6}-[A-Z0-9]{2,6}(?:-[A-Z0-9]{1,8})?)\b/);
  return tokenMatch ? tokenMatch[1].toUpperCase() : '';
}

function extractNumericId(text, regex) {
  const match = text.match(regex);
  return match ? Number(match[1]) : undefined;
}

function extractFlexibleDateIso(text) {
  const isoMatch =
    text.match(
      /(?:date|event_date|when|on)\s*[:=]?\s*(\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?)/i
    ) ||
    text.match(/\b(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)\b/);

  if (isoMatch) {
    const parsed = new Date(isoMatch[1]);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toISOString();
    }
  }

  const naturalDateMatch = text.match(
    /(?:date|event_date|when|on)\s*[:=]?\s*["']?([^,;\n"']+?)["']?(?=\s*(?:,|\bprice\b|\bseats\b|\bvenue\b|\bcode\b|$))/i
  );
  if (naturalDateMatch) {
    const parsed = new Date(naturalDateMatch[1].trim());
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toISOString();
    }
  }

  return undefined;
}

export function extractCreateFieldsFromText(text) {
  const draft = {};

  const code = extractEventCodeFromText(text);
  if (code) draft.event_code = code;

  const explicitName = text.match(
    /(?:^|[,;\n])\s*(?:event\s*)?name\s*[:=]\s*["']?([^,;\n"']+)["']?/i
  );
  const calledName = text.match(
    /(?:called|titled|named)\s+["']?([^,;\n"']+?)["']?(?=\s*(?:,|\bwith\b|\bcode\b|\bcategory\b|\bvenue\b|\bdate\b|\bprice\b|\bseats\b|$))/i
  );
  const createPrefixName = text.match(
    /\b(?:create|add)\s+(?:(?:a|an)\s+)?(?:new\s+)?(?:(?:concert|conference|sports|theatre|music)\s+)?event\s+["']?([^,;\n"']+?)["']?(?=\s*(?:,|\bcode\b|\bcategory\b|\bvenue\b|\bdate\b|\bprice\b|\bseats\b|$))/i
  );

  if (explicitName) {
    draft.name = explicitName[1].trim();
  } else if (calledName) {
    draft.name = calledName[1].trim();
  } else if (createPrefixName && !/^(with|for)$/i.test(createPrefixName[1].trim())) {
    draft.name = createPrefixName[1].trim();
  }

  const explicitCategory = text.match(/(?:category|type)\s*[:=]?\s*([A-Za-z]+)/i);
  const category = normalizeCategoryInput(explicitCategory?.[1]) || detectCategoryInText(text);
  if (category) draft.category = category;

  const venueMatch = text.match(
    /(?:venue|location)\s*[:=]?\s*["']?([^,;\n"']+?)["']?(?=\s*(?:,|\bcode\b|\bcategory\b|\bdate\b|\bprice\b|\bseats\b|$))/i
  );
  if (venueMatch) draft.venue = venueMatch[1].trim();

  const eventDate = extractFlexibleDateIso(text);
  if (eventDate) draft.event_date = eventDate;

  const priceMatch = text.match(/(?:ticket_price|price|cost|₹|rs\.?)\s*[:=]?\s*(\d+(?:\.\d+)?)/i);
  if (priceMatch) draft.ticket_price = Number(priceMatch[1]);

  const seatsMatch =
    text.match(/(?:seats_available|seats|capacity)\s*[:=]?\s*(\d+)/i) ||
    text.match(/\b(\d+)\s+seats?\b/i);
  if (seatsMatch) draft.seats_available = Number(seatsMatch[1]);

  const descMatch = text.match(/description\s*[:=]\s*["']?([^;\n"']+)["']?/i);
  if (descMatch) draft.description = descMatch[1].trim();

  return draft;
}

function parseSearchFilters(text) {
  const filters = {};
  const category = detectCategoryInText(text);
  if (category) filters.category = category;

  const maxPriceMatch = text.match(
    /(?:under|below|less than|max(?:imum)?\s*price|upto|up to)\s*₹?\s*(\d+(?:\.\d+)?)/i
  );
  if (maxPriceMatch) filters.max_price = maxPriceMatch[1];

  const minPriceMatch = text.match(
    /(?:above|over|min(?:imum)?\s*price|from)\s*₹?\s*(\d+(?:\.\d+)?)/i
  );
  if (minPriceMatch) filters.min_price = minPriceMatch[1];

  const venueMatch = text.match(
    /\b(?:in|at)\s+([A-Za-z][A-Za-z\s]{1,40}?)(?=\s+(?:under|below|above|over|less|between|on|for|price|this|next|$))/i
  );
  if (venueMatch) {
    const candidate = venueMatch[1].trim();
    if (!/^(upcoming|events?|all|my|bookings?)$/i.test(candidate)) {
      filters.venue = candidate;
    }
  }

  const explicitKeyword = text.match(/(?:search|find|about|for)\s+(?:events?\s+)?["']([^"']+)["']/i);
  if (explicitKeyword) filters.name = explicitKeyword[1].trim();

  return filters;
}

function parsePendingContinuation(trimmed, pending) {
  if (!pending) return null;

  if (pending.type === 'book_tickets' && pending.eventId) {
    if (/^(cancel|nevermind|stop|abort|no)$/i.test(trimmed)) {
      return { intent: 'help', reply: 'Booking request cancelled. How else can I help?' };
    }
    const qtyMatch = trimmed.match(/^\d+$/) || trimmed.match(/(\d+)\s*(?:tickets?|seats?)/i);
    if (qtyMatch) {
      return {
        intent: 'book_tickets',
        event_id: Number(pending.eventId),
        tickets: Number(qtyMatch[1] || qtyMatch[0]),
      };
    }
  }

  if (pending.type === 'admin_create_event') {
    if (/^(cancel|nevermind|stop|abort)$/i.test(trimmed)) {
      return { intent: 'help', reply: 'Cancelled event creation draft.' };
    }
    return {
      intent: 'admin_create_event',
      event_payload: {
        ...(pending.draft || {}),
        ...extractCreateFieldsFromText(trimmed),
      },
    };
  }

  return null;
}

/**
 * Parse natural-language Eventix requests deterministically into structured tool intents.
 * Used as the zero-latency baseline and automatic fallback when Groq API is disabled/unavailable.
 */
export function parseMessageDeterministically({ message, context = {} }) {
  const trimmed = message.trim();
  const lower = trimmed.toLowerCase();

  const continued = parsePendingContinuation(trimmed, context?.pendingAction);
  if (continued) return continued;

  if (/\b(admin\s+stats|revenue|analytics|sales\s+summary|show\s+stats)\b/i.test(lower)) {
    return { intent: 'admin_stats' };
  }
  if (/\b(recent\s+bookings|all\s+bookings|latest\s+bookings)\b/i.test(lower)) {
    return { intent: 'admin_recent_bookings' };
  }
  if (/\b(admin\s+events|all\s+admin\s+events|manage\s+events)\b/i.test(lower)) {
    return { intent: 'admin_list_events' };
  }

  if (/\b(add|increase)\b.*\bseats?\b/i.test(lower)) {
    const seatsMatch =
      trimmed.match(/(?:add|increase(?:\s+seats)?(?:\s+by)?)\s+(\d+)\s+seats?/i) ||
      trimmed.match(/(\d+)\s+seats?/i) ||
      trimmed.match(/by\s+(\d+)/i);
    return {
      intent: 'admin_add_seats',
      event_id: extractNumericId(trimmed, /\bevent\s*#?\s*(\d+)\b/i),
      event_code: extractEventCodeFromText(trimmed),
      event_name: trimmed,
      seats: seatsMatch ? Number(seatsMatch[1]) : undefined,
    };
  }

  if (
    /\b(create|add)\s+(?:(?:a|an)\s+)?(?:new\s+)?(?:(?:concert|conference|sports|theatre|music)\s+)?event\b/i.test(
      lower
    )
  ) {
    return {
      intent: 'admin_create_event',
      event_payload: extractCreateFieldsFromText(trimmed),
    };
  }

  if (/\bdelete\s+event\b|\bremove\s+event\b/i.test(lower)) {
    return {
      intent: 'admin_delete_event',
      event_id: extractNumericId(trimmed, /\bevent\s*#?\s*(\d+)\b/i),
      event_code: extractEventCodeFromText(trimmed),
      event_name: trimmed,
    };
  }

  if (/\b(?:update|edit|change)\b.*\b(?:event|price|venue|date|name)\b/i.test(lower)) {
    const patch = {};
    const priceMatch = trimmed.match(/(?:price|cost)\s*(?:to|=|:)?\s*₹?\s*(\d+(?:\.\d+)?)/i);
    if (priceMatch) patch.ticket_price = Number(priceMatch[1]);

    const venueMatch = trimmed.match(/venue\s*(?:to|=|:)\s*["']?([^,;\n"']+)["']?/i);
    if (venueMatch) patch.venue = venueMatch[1].trim();

    const nameMatch = trimmed.match(/name\s*(?:to|=|:)\s*["']?([^,;\n"']+)["']?/i);
    if (nameMatch) patch.name = nameMatch[1].trim();

    return {
      intent: 'admin_update_event',
      event_id: extractNumericId(trimmed, /\bevent\s*#?\s*(\d+)\b/i),
      event_code: extractEventCodeFromText(trimmed),
      event_name: trimmed,
      update_patch: patch,
    };
  }

  if (/\bcancel\b/i.test(lower)) {
    return {
      intent: 'cancel_booking',
      booking_id: extractNumericId(trimmed, /\bbooking\s*#?\s*(\d+)\b/i),
      event_name: trimmed,
    };
  }

  if (
    (/\b(track|check|status|history|view|show|my)\b.*\b(booking|bookings|tickets?|passes?)\b/i.test(
      lower
    ) ||
      /\bbooking\s*#?\d+\b/i.test(lower)) &&
    !/\b(?:go\s+to|take\s+me\s+to|open|navigate)\b.*\bbookings?\s+page\b/i.test(lower) &&
    !/\b(?:take\s+me\s+to|go\s+to|open|navigate\s+to)\s+(?:my\s+)?bookings?\b/i.test(lower) &&
    !/\b(book|reserve|buy)\b/i.test(lower)
  ) {
    return {
      intent: 'track_bookings',
      booking_id: extractNumericId(trimmed, /\bbooking\s*#?\s*(\d+)\b/i),
    };
  }

  if (/\b(book|reserve|buy|purchase)\b/i.test(lower)) {
    const ticketsMatch =
      trimmed.match(/(\d+(?:\.\d+)?)\s*(?:tickets?|seats?|passes?)/i) ||
      trimmed.match(/\b(?:book|reserve|buy)\s+(\d+)\s+(?:for|to)\b/i);
    const eventId = extractNumericId(trimmed, /\bevent\s*#?\s*(\d+)\b/i);
    const eventCode = extractEventCodeFromText(trimmed);
    const targetPhrase = trimmed.replace(/^.*?\b(?:for|to|of)\b/i, '').trim();

    return {
      intent: 'book_tickets',
      event_id: eventId,
      event_code: eventCode,
      event_name: targetPhrase || trimmed,
      tickets: ticketsMatch ? Number(ticketsMatch[1]) : undefined,
    };
  }

  if (/\b(go\s+to|take\s+me\s+to|navigate|open|visit)\b/i.test(lower)) {
    if (/\badmin\b/i.test(lower)) return { intent: 'navigate', path: '/admin' };
    if (/\bbookings?\b|\btickets?\b/i.test(lower)) return { intent: 'navigate', path: '/bookings' };
    if (/\blogin\b|\bsign\s*in\b/i.test(lower)) return { intent: 'navigate', path: '/login' };
    if (/\bregister\b|\bsign\s*up\b/i.test(lower)) return { intent: 'navigate', path: '/register' };
    if (/\b(home|landing|upcoming\s+events|events\s+page)\b/i.test(lower)) {
      return { intent: 'navigate', path: '/' };
    }
    return {
      intent: 'navigate',
      event_id: extractNumericId(trimmed, /\bevent\s*#?\s*(\d+)\b/i),
      event_code: extractEventCodeFromText(trimmed),
      event_name: trimmed,
    };
  }

  if (
    /\b(search|find|filter|list|show|upcoming|events?|concerts?|sports|theatre|conferences?|music|under|below)\b/i.test(
      lower
    )
  ) {
    const filters = parseSearchFilters(trimmed);
    return Object.keys(filters).length > 0
      ? { intent: 'search_events', filters }
      : { intent: 'list_events', filters: {} };
  }

  return { intent: 'help' };
}
