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
  const trimmedKey =
    typeof apiKey === 'string' ? apiKey.trim().replace(/^['"]|['"]$/g, '').trim() : '';
  const activeModel =
    typeof model === 'string' && model.trim()
      ? model.trim().replace(/^['"]|['"]$/g, '').trim()
      : 'openai/gpt-oss-120b';
  let lastStatus = trimmedKey ? 'ready' : 'disabled';

  async function callGroqJson(messages, { temperature = 0.1 } = {}) {
    if (!trimmedKey || typeof fetchFn !== 'function') {
      lastStatus = 'disabled';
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
          ? AbortSignal.timeout(6000)
          : undefined,
      });

      if (!response?.ok) {
        lastStatus = `http_${response?.status || 'error'}`;
        const errBody = await response?.text?.().catch(() => '');
        console.error(`[Groq API Error] status=${response?.status}`, errBody?.slice?.(0, 300) || '');
        return null;
      }

      const payload = await response.json();
      const content = payload?.choices?.[0]?.message?.content;
      if (typeof content !== 'string') {
        lastStatus = 'invalid_json';
        return null;
      }
      lastStatus = 'ok';
      return safeJsonParse(content) ?? { reply: content.trim() };
    } catch (err) {
      lastStatus = err?.name === 'TimeoutError' || err?.name === 'AbortError' ? 'timeout' : 'network_error';
      console.error('[Groq API Exception]', lastStatus, err?.message || err);
      return null;
    }
  }

  return {
    isEnabled: Boolean(trimmedKey),
    getLastStatus: () => lastStatus,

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
        'Always respond with a single flat JSON object only and ALWAYS extract all mentioned parameters (event_id, event_code, event_name, tickets, booking_id, seats, path, filters, event_payload, update_patch).',
        `Current user role: "${userRole}". Current page: "${context.currentPath || '/'}".`,
        context.pendingAction
          ? `Pending multi-turn action: ${JSON.stringify(context.pendingAction)}`
          : 'No pending multi-turn action.',
        `Upcoming events: ${JSON.stringify(compactEvents)}`,
        `User bookings: ${JSON.stringify(compactBookings)}`,
        'Allowed "intent" values:',
        '"navigate", "list_events", "search_events", "book_tickets", "track_bookings", "cancel_booking", "admin_create_event", "admin_add_seats", "admin_update_event", "admin_delete_event", "admin_stats", "admin_recent_bookings", "admin_list_events", "help", "chat".',
        'Examples:',
        '{"intent":"book_tickets","event_id":1,"event_code":"CON-2026-ARJ","tickets":2}',
        '{"intent":"search_events","filters":{"category":"concert","venue":"Bengaluru","max_price":"2000"}}',
        '{"intent":"admin_create_event","event_payload":{"event_code":"CON-2027-JAZ","name":"Jazz Night","category":"concert","venue":"Blue Note","event_date":"2027-06-15T19:30:00Z","ticket_price":1499,"seats_available":100}}',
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
