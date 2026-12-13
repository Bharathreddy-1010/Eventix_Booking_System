const GROQ_CHAT_URL = 'https://api.groq.com/openai/v1/chat/completions';

function safeJsonParse(rawText) {
  if (typeof rawText !== 'string' || !rawText.trim()) {
    return null;
  }
  const cleaned = rawText
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    return null;
  }
}

/**
 * Create a lightweight Groq Chat Completions client using native fetch.
 * Gracefully degrades to null when no API key is configured or on transient network errors.
 */
export function createGroqClient({
  apiKey = '',
  model = 'openai/gpt-oss-120b',
  fetchFn = globalThis.fetch,
} = {}) {
  const trimmedKey = typeof apiKey === 'string' ? apiKey.trim() : '';
  const activeModel = typeof model === 'string' && model.trim() ? model.trim() : 'openai/gpt-oss-120b';

  async function callGroqJson(messages, { temperature = 0.1 } = {}) {
    if (!trimmedKey || typeof fetchFn !== 'function') {
      return null;
    }

    const requestBody = {
      model: activeModel,
      temperature,
      max_completion_tokens: 800,
      response_format: { type: 'json_object' },
      messages,
    };

    if (activeModel.toLowerCase().includes('gpt-oss')) {
      requestBody.reasoning_effort = 'low';
    }

    try {
      const response = await fetchFn(GROQ_CHAT_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${trimmedKey}`,
        },
        body: JSON.stringify(requestBody),
        signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout
          ? AbortSignal.timeout(4500)
          : undefined,
      });

      if (!response?.ok) {
        return null;
      }

      const payload = await response.json();
      const content = payload?.choices?.[0]?.message?.content;
      if (typeof content !== 'string') {
        return null;
      }
      return safeJsonParse(content) ?? { reply: content.trim() };
    } catch {
      return null;
    }
  }

  return {
    isEnabled: Boolean(trimmedKey),

    /** Ask Groq to map a natural-language user message into an Eventix structured action JSON. */
    async parseIntent({ message, userRole, context = {}, upcomingEvents = [], userBookings = [] }) {
      const compactEvents = upcomingEvents.slice(0, 20).map((ev) => ({
        id: ev.id,
        event_code: ev.event_code,
        name: ev.name,
        category: ev.category,
        venue: ev.venue,
        event_date: ev.event_date,
        ticket_price: ev.ticket_price,
        seats_available: ev.seats_available,
      }));

      const compactBookings = userBookings.slice(0, 10).map((b) => ({
        id: b.id,
        event_id: b.event_id,
        event_name: b.event?.name || '',
        tickets: b.tickets,
        status: b.status,
      }));

      const systemPrompt = [
        'You are NaviBoo, the AI Assistant for Eventix (an Event Ticket Booking System).',
        'Always respond with valid JSON only.',
        `Current user role: "${userRole}". Current page: "${context.currentPath || '/'}".`,
        context.pendingAction
          ? `Pending multi-turn action: ${JSON.stringify(context.pendingAction)}`
          : 'No pending multi-turn action.',
        `Upcoming events: ${JSON.stringify(compactEvents)}`,
        `User bookings: ${JSON.stringify(compactBookings)}`,
        'Return a JSON object with field "intent" set to one of:',
        '"navigate", "list_events", "search_events", "book_tickets", "track_bookings", "cancel_booking", "admin_create_event", "admin_add_seats", "admin_update_event", "admin_delete_event", "admin_stats", "admin_recent_bookings", "admin_list_events", "help", "chat".',
        'Include optional typed parameters: "path", "event_id", "event_code", "event_name", "tickets", "booking_id", "seats", "filters" ({category, venue, min_price, max_price, name}), "event_payload" ({event_code, name, category, venue, event_date, ticket_price, seats_available, description}), "update_patch" ({name, venue, category, event_date, ticket_price, seats_available, description}), and a concise optional "reply".',
      ].join('\n');

      return callGroqJson(
        [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: message },
        ],
        { temperature: 0.1 }
      );
    },

    /** Ask Groq to write a natural response grounded strictly in executed backend data. */
    async formatReply({ message, intent, executionData, fallbackReply }) {
      const result = await callGroqJson(
        [
          {
            role: 'system',
            content:
              'You are NaviBoo, the AI Assistant for Eventix. Write a crisp, helpful response grounded strictly in the provided verified database execution JSON. Never invent IDs, counts, or prices. Respond with JSON {"reply": "..."}.',
          },
          {
            role: 'user',
            content: JSON.stringify({
              userMessage: message,
              intent,
              verifiedResult: executionData,
              suggestedSummary: fallbackReply,
            }),
          },
        ],
        { temperature: 0.2 }
      );

      if (result && typeof result.reply === 'string' && result.reply.trim()) {
        return result.reply.trim();
      }
      return null;
    },
  };
}
