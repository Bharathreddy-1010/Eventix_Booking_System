import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowUpRight,
  Bot,
  Calendar,
  MessageSquare,
  Send,
  Ticket,
  X,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { assistantApi, emitEventixDataRefresh } from '../services/assistantApi';
import { getErrorMessage } from '../services/api';
import { formatCurrency, formatEventDate } from '../utils/formatters';
import type {
  AdminStats,
  AssistantAction,
  AssistantPendingAction,
  BookingItem,
  EventItem,
} from '../types';

interface ChatMessage {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  isError?: boolean;
  provider?: 'groq' | 'local';
  action?: AssistantAction | null;
  events?: EventItem[];
  bookings?: BookingItem[];
  stats?: AdminStats;
  suggestions?: string[];
}

function getStarterSuggestions(isAuthenticated: boolean, isAdmin: boolean): string[] {
  if (!isAuthenticated) {
    return ['Go to login', 'Go to sign up', 'Browse home events'];
  }
  if (isAdmin) {
    return [
      'Show admin stats',
      'Create event Jazz Gala, code CON-2027-JAZ, category concert, venue Blue Note, date 2027-06-15T19:30:00Z, price 1499, seats 100',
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

function getWelcomeMessage(isAuthenticated: boolean, isAdmin: boolean, name?: string): ChatMessage {
  if (!isAuthenticated) {
    return {
      id: 'welcome-guest',
      sender: 'assistant',
      text: 'Welcome to NaviBoo. You can browse upcoming events without logging in—and whenever you are ready to book tickets or track orders, I can take you straight to Login or Sign Up.',
      suggestions: getStarterSuggestions(false, false),
    };
  }

  return {
    id: `welcome-${isAdmin ? 'admin' : 'user'}`,
    sender: 'assistant',
    text: isAdmin
      ? `Hi ${name || 'Admin'}. NaviBoo Admin Mode is ready—you can create/update/delete events, add seats, inspect analytics, or book and track tickets directly here.`
      : `Hi ${name || 'there'}. I'm NaviBoo—ask me to discover events, reserve seats, track or cancel bookings, or jump to any page.`,
    suggestions: getStarterSuggestions(true, isAdmin),
  };
}

export function ChatbotWidget() {
  const { isAuthenticated, isAdmin, user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [pendingAction, setPendingAction] = useState<AssistantPendingAction | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    getWelcomeMessage(isAuthenticated, isAdmin, user?.name),
  ]);

  const messagesContainerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const authKey = `${isAuthenticated}-${isAdmin}-${user?.id ?? 'guest'}`;
  const prevAuthKeyRef = useRef(authKey);

  useEffect(() => {
    if (prevAuthKeyRef.current !== authKey) {
      prevAuthKeyRef.current = authKey;
      setPendingAction(null);
      setMessages([getWelcomeMessage(isAuthenticated, isAdmin, user?.name)]);
    }
  }, [authKey, isAuthenticated, isAdmin, user?.name]);

  useEffect(() => {
    if (open) {
      if (messagesContainerRef.current) {
        messagesContainerRef.current.scrollTop = messagesContainerRef.current.scrollHeight;
      }
      const timer = window.setTimeout(() => inputRef.current?.focus(), 60);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [open, messages]);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const latestSuggestions = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      const candidate = messages[i]?.suggestions;
      if (candidate && candidate.length > 0) {
        return candidate;
      }
    }
    return getStarterSuggestions(isAuthenticated, isAdmin);
  }, [messages, isAuthenticated, isAdmin]);

  const handleGuestNavigation = (rawText: string): ChatMessage => {
    const lower = rawText.toLowerCase();
    if (/\b(login|sign\s*in)\b/.test(lower)) {
      navigate('/login');
      return {
        id: `bot-${Date.now()}`,
        sender: 'assistant',
        text: 'Taking you to the Login page.',
        action: { type: 'navigate', path: '/login', label: 'Login' },
        suggestions: ['Go to sign up', 'Browse home events'],
      };
    }
    if (/\b(register|sign\s*up|create\s*account)\b/.test(lower)) {
      navigate('/register');
      return {
        id: `bot-${Date.now()}`,
        sender: 'assistant',
        text: 'Taking you to Create Account where you can register as a User or Admin.',
        action: { type: 'navigate', path: '/register', label: 'Sign Up' },
        suggestions: ['Go to login', 'Browse home events'],
      };
    }
    if (/\b(home|events|browse|explore)\b/.test(lower)) {
      navigate('/');
      return {
        id: `bot-${Date.now()}`,
        sender: 'assistant',
        text: 'Navigating to the Eventix home showcase.',
        action: { type: 'navigate', path: '/', label: 'Home' },
        suggestions: ['Go to login', 'Go to sign up'],
      };
    }

    return {
      id: `bot-${Date.now()}`,
      sender: 'assistant',
      text: 'Please sign in first so I can access upcoming events, reserve seats, track bookings, or run admin operations for your account.',
      action: { type: 'navigate', path: '/login', label: 'Sign In' },
      suggestions: ['Go to login', 'Go to sign up'],
    };
  };

  const sendMessage = async (rawText: string) => {
    const text = rawText.trim();
    if (!text || sending) return;

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      sender: 'user',
      text,
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');

    if (!isAuthenticated) {
      const guestReply = handleGuestNavigation(text);
      setMessages((prev) => [...prev, guestReply]);
      return;
    }

    setSending(true);
    try {
      const response = await assistantApi.chat(text, {
        currentPath: location.pathname,
        pendingAction,
      });

      setPendingAction(response.pendingAction || null);

      const botMsg: ChatMessage = {
        id: `bot-${Date.now()}`,
        sender: 'assistant',
        text: response.reply,
        provider: response.provider,
        action: response.action,
        events: response.data?.events,
        bookings: response.data?.bookings,
        stats: response.data?.stats,
        suggestions: response.suggestions,
      };
      setMessages((prev) => [...prev, botMsg]);

      if (response.action?.refresh?.length) {
        emitEventixDataRefresh(response.action.refresh);
      }

      if (response.action?.type === 'navigate' && response.action.path) {
        navigate(response.action.path);
      }
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          sender: 'assistant',
          text: getErrorMessage(err, 'Unable to process that request right now.'),
          isError: true,
          suggestions: getStarterSuggestions(isAuthenticated, isAdmin),
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendMessage(input);
  };

  return (
    <div className="fixed right-4 bottom-4 z-40 sm:right-6 sm:bottom-6">
      {open ? (
        <section
          role="dialog"
          data-lenis-prevent
          aria-label="NaviBoo AI Assistant"
          className="flex h-[min(600px,calc(100vh-5.5rem))] w-[calc(100vw-2rem)] max-w-[420px] flex-col overflow-hidden rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-ink)] shadow-2xl"
        >
          {/* Header */}
          <header className="flex items-center justify-between border-b border-[var(--color-border)] bg-[var(--color-bg)] px-4 py-3">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-[8px] bg-[var(--color-accent)] text-[var(--color-on-accent)]">
                <Bot className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-base leading-tight font-bold">NaviBoo</h2>
                <p className="text-[11px] font-medium tracking-wider text-[var(--color-ink-secondary)] uppercase">
                  {isAuthenticated
                    ? isAdmin
                      ? 'Admin Assistant'
                      : 'Booking & Discovery'
                    : 'Guest Navigation'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close NaviBoo"
              className="rounded-[6px] border border-[var(--color-border)] p-1.5 text-[var(--color-ink-secondary)] transition-colors hover:border-[var(--color-ink-secondary)] hover:text-[var(--color-ink)]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </header>

          {/* Messages */}
          <div
            ref={messagesContainerRef}
            data-lenis-prevent
            className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-4"
          >
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${msg.sender === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[88%] rounded-[10px] px-3.5 py-2.5 text-[14px] leading-relaxed ${
                    msg.sender === 'user'
                      ? 'bg-[var(--color-accent)] font-medium text-[var(--color-on-accent)]'
                      : msg.isError
                        ? 'border border-[var(--color-danger-border)] bg-[var(--color-danger-bg)] text-[var(--color-danger-ink)]'
                        : 'border border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-[var(--color-ink)]'
                  }`}
                >
                  <p className="whitespace-pre-wrap">{msg.text}</p>
                  {msg.provider === 'groq' && (
                    <span className="mt-1.5 inline-block text-[10px] font-semibold tracking-wider text-[var(--color-ink-muted)] uppercase">
                      Powered by Groq
                    </span>
                  )}
                </div>

                {/* Inline Event Results */}
                {msg.events && msg.events.length > 0 && (
                  <div className="mt-2 w-full space-y-2">
                    {msg.events.slice(0, 4).map((ev) => (
                      <button
                        key={ev.id}
                        type="button"
                        onClick={() => navigate(`/events/${ev.id}`)}
                        className="flex w-full items-center justify-between gap-3 rounded-[8px] border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-2 text-left transition-colors hover:border-[var(--color-accent)]"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-[13px] font-semibold text-[var(--color-ink)]">
                            {ev.name}
                          </p>
                          <p className="mt-0.5 flex items-center gap-1.5 truncate text-[12px] text-[var(--color-ink-secondary)]">
                            <Calendar className="h-3 w-3 shrink-0" aria-hidden="true" />
                            <span>
                              {formatEventDate(ev.event_date)} · {ev.seats_available} seats
                            </span>
                          </p>
                        </div>
                        <span className="shrink-0 text-[13px] font-semibold text-[var(--color-accent)]">
                          {formatCurrency(ev.ticket_price)}
                        </span>
                      </button>
                    ))}
                  </div>
                )}

                {/* Inline Booking Results */}
                {msg.bookings && msg.bookings.length > 0 && (
                  <div className="mt-2 w-full space-y-2">
                    {msg.bookings.slice(0, 4).map((booking) => (
                      <div
                        key={booking.id}
                        className="flex items-center justify-between gap-2 rounded-[8px] border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-2 text-[12px]"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-[var(--color-ink)]">
                            #{booking.id} · {booking.event?.name || `Event #${booking.event_id}`}
                          </p>
                          <p className="text-[var(--color-ink-secondary)]">
                            {booking.tickets} ticket(s) · {formatCurrency(booking.total_price)}
                          </p>
                        </div>
                        <span
                          className={`shrink-0 rounded-[4px] border px-2 py-0.5 text-[10px] font-semibold uppercase ${
                            booking.status === 'confirmed'
                              ? 'border-[var(--color-success-border)] bg-[var(--color-success-bg)] text-[var(--color-success-ink)]'
                              : 'border-[var(--color-danger-border)] bg-[var(--color-danger-bg)] text-[var(--color-danger-ink)]'
                          }`}
                        >
                          {booking.status}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {/* Inline Admin Stats */}
                {msg.stats && (
                  <div className="mt-2 grid w-full grid-cols-2 gap-2">
                    <div className="rounded-[8px] border border-[var(--color-border)] bg-[var(--color-bg)] p-2.5">
                      <p className="text-[11px] text-[var(--color-ink-muted)] uppercase">Events</p>
                      <p className="text-sm font-bold text-[var(--color-ink)]">
                        {msg.stats.total_events} ({msg.stats.upcoming_events} upcoming)
                      </p>
                    </div>
                    <div className="rounded-[8px] border border-[var(--color-border)] bg-[var(--color-bg)] p-2.5">
                      <p className="text-[11px] text-[var(--color-ink-muted)] uppercase">
                        Revenue
                      </p>
                      <p className="text-sm font-bold text-[var(--color-accent)]">
                        {formatCurrency(msg.stats.total_revenue)}
                      </p>
                    </div>
                  </div>
                )}

                {/* Navigation CTA */}
                {msg.action?.path && (
                  <button
                    type="button"
                    onClick={() => navigate(msg.action!.path!)}
                    className="mt-2 inline-flex items-center gap-1.5 rounded-[6px] border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-2.5 py-1 text-[12px] font-medium text-[var(--color-ink)] transition-colors hover:border-[var(--color-accent)] hover:text-[var(--color-accent)]"
                  >
                    <Ticket className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Open {msg.action.label || msg.action.path}</span>
                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            ))}

            {sending && (
              <div className="flex items-start">
                <div className="rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-3.5 py-2 text-[13px] text-[var(--color-ink-secondary)]">
                  Thinking...
                </div>
              </div>
            )}
          </div>

          {/* Quick Suggestion Chips */}
          {latestSuggestions.length > 0 && (
            <div className="flex gap-1.5 overflow-x-auto border-t border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-2">
              {latestSuggestions.map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  disabled={sending}
                  onClick={() => void sendMessage(suggestion)}
                  className="shrink-0 rounded-[6px] border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 py-1 text-[12px] text-[var(--color-ink-secondary)] transition-colors hover:border-[var(--color-accent)] hover:text-[var(--color-ink)] disabled:opacity-50"
                >
                  {suggestion.length > 36 ? `${suggestion.slice(0, 34)}...` : suggestion}
                </button>
              ))}
            </div>
          )}

          {/* Input */}
          <form
            onSubmit={handleSubmit}
            className="flex items-center gap-2 border-t border-[var(--color-border)] bg-[var(--color-bg)] p-3"
          >
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                pendingAction?.type === 'admin_create_event'
                  ? 'Enter remaining event details...'
                  : pendingAction?.type === 'book_tickets'
                    ? 'Enter number of tickets...'
                    : 'Ask to book, track, navigate, or create event...'
              }
              aria-label="Message NaviBoo"
              className="flex-1 rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-[14px] text-[var(--color-ink)] placeholder:text-[var(--color-ink-muted)] focus:border-[var(--color-accent)] focus:outline-none"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              aria-label="Send message"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] bg-[var(--color-accent)] text-[var(--color-on-accent)] transition-colors hover:bg-[var(--color-accent-hover)] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
            </button>
          </form>
        </section>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Open NaviBoo AI Assistant"
          className="inline-flex items-center gap-2.5 rounded-[10px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-4 py-3 text-[14px] font-semibold text-[var(--color-ink)] shadow-xl transition-colors hover:border-[var(--color-accent)]"
        >
          <span className="flex h-7 w-7 items-center justify-center rounded-[6px] bg-[var(--color-accent)] text-[var(--color-on-accent)]">
            <MessageSquare className="h-4 w-4" aria-hidden="true" />
          </span>
          <span>NaviBoo</span>
        </button>
      )}
    </div>
  );
}
