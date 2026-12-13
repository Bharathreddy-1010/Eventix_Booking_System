import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { eventApi } from '../services/eventApi';
import { getErrorMessage } from '../services/api';
import { EVENTIX_DATA_CHANGED_EVENT, type EventixRefreshScope } from '../services/assistantApi';
import { BookingModal } from '../components/BookingModal';
import { FullScreenBackgroundVideo } from '../components/FullScreenBackgroundVideo';
import type { BookingItem, EventItem } from '../types';
import commonAnimationVideo from '../../../animations/common animation.mp4';
import {
  CATEGORY_LABELS,
  formatCurrency,
  formatEventDate,
  formatEventDay,
  formatEventMonth,
  formatEventTime,
  getEventImageUrl,
  isPastEvent,
} from '../utils/formatters';

export function EventDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [event, setEvent] = useState<EventItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [bookingOpen, setBookingOpen] = useState(false);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    setLoading(true);
    setError(null);

    eventApi
      .getById(id)
      .then((data) => {
        if (!cancelled) setEvent(data);
      })
      .catch((err) => {
        if (!cancelled) setError(getErrorMessage(err, 'Event not found'));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [id]);

  useEffect(() => {
    if (!id) return undefined;
    const onDataChanged = (e: Event) => {
      const scopes = (e as CustomEvent<{ scopes?: EventixRefreshScope[] }>).detail?.scopes || [];
      if (scopes.includes('events')) {
        void eventApi.getById(id).then(setEvent).catch(() => {});
      }
    };
    window.addEventListener(EVENTIX_DATA_CHANGED_EVENT, onDataChanged);
    return () => window.removeEventListener(EVENTIX_DATA_CHANGED_EVENT, onDataChanged);
  }, [id]);

  useEffect(() => {
    if (isAuthenticated && event && searchParams.get('book') === '1') {
      const soldOutCheck = event.seats_available <= 0;
      const startedCheck = isPastEvent(event.event_date);
      if (!soldOutCheck && !startedCheck) {
        setBookingOpen(true);
      }
      setSearchParams({}, { replace: true });
    }
  }, [isAuthenticated, event, searchParams, setSearchParams]);

  if (loading) {
    return (
      <div className="relative">
        <FullScreenBackgroundVideo src={commonAnimationVideo} />
        <div className="relative z-10 mx-auto max-w-6xl px-4 py-8 sm:px-6">
          <div className="h-[420px] rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surface)]" />
        </div>
      </div>
    );
  }

  if (error || !event) {
    return (
      <div className="relative">
        <FullScreenBackgroundVideo src={commonAnimationVideo} />
        <div className="relative z-10 mx-auto max-w-3xl px-4 py-16 text-center sm:px-6">
          <div className="box-card p-8">
            <h1 className="text-[32px] font-medium">Event Unavailable</h1>
            <p className="mt-2 text-[15px] text-[var(--color-ink-secondary)]">
              {error || 'We could not find the requested event.'}
            </p>
            <Link to="/" className="btn-primary mt-6">
              Back to Events
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const soldOut = event.seats_available <= 0;
  const started = isPastEvent(event.event_date);
  const disabled = soldOut || started;
  const lowSeats = !soldOut && !started && event.seats_available < 100;

  const handleBookingSuccess = (booking: BookingItem) => {
    setEvent((prev) =>
      prev
        ? {
            ...prev,
            seats_available: Math.max(0, prev.seats_available - booking.tickets),
          }
        : prev
    );
  };

  return (
    <div className="relative">
      <FullScreenBackgroundVideo src={commonAnimationVideo} />

      <article className="relative z-10 mx-auto max-w-6xl px-4 py-8 pb-16 sm:px-6">
        <Link to="/" className="btn-secondary mb-6 inline-flex min-h-[40px] px-4 py-1.5 text-[14px]">
          ← Back to all events
        </Link>

      <div className="grid gap-8 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <div className="overflow-hidden rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surface)]">
            <img
              src={getEventImageUrl(event.image_url, event.category)}
              alt={`${event.name} at ${event.venue}`}
              className="aspect-[16/10] w-full object-cover"
            />
          </div>

          <div className="box-card mt-6 p-6">
            <h2 className="text-[24px] font-medium tracking-tight">About this Event</h2>
            <p className="mt-3 text-[16px] leading-relaxed text-[var(--color-ink-secondary)]">
              {event.description ||
                'Join fellow attendees for a live performance hosted at one of the premier venues in town.'}
            </p>
          </div>
        </div>

        <aside className="lg:col-span-5">
          <div className="box-card sticky top-24 p-6">
            <div className="flex items-start gap-4 border-b border-[var(--color-border)] pb-4">
              <div className="w-14 shrink-0 border-r border-[var(--color-border)] pr-3 text-center">
                <div className="text-[11px] font-semibold uppercase tracking-widest text-[var(--color-accent-eyebrow)]">
                  {formatEventMonth(event.event_date)}
                </div>
                <div
                  className="mt-0.5 text-[34px] font-medium leading-none text-[var(--color-ink)]"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  {formatEventDay(event.event_date)}
                </div>
              </div>

              <div>
                <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-[var(--color-accent-eyebrow)]">
                  {CATEGORY_LABELS[event.category]} · {event.event_code}
                </p>
                <h1 className="mt-1 text-[30px] font-medium leading-tight text-[var(--color-ink)] sm:text-[34px]">
                  {event.name}
                </h1>
              </div>
            </div>

            <dl className="mt-4 space-y-3 text-[15px]">
              <div className="flex justify-between gap-4">
                <dt className="text-[var(--color-ink-secondary)]">Date</dt>
                <dd className="text-right font-medium text-[var(--color-ink)]">
                  {formatEventDate(event.event_date)}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-[var(--color-ink-secondary)]">Time</dt>
                <dd className="text-right font-medium text-[var(--color-ink)]">
                  {formatEventTime(event.event_date)}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-[var(--color-ink-secondary)]">Venue</dt>
                <dd className="text-right font-medium text-[var(--color-ink)]">{event.venue}</dd>
              </div>
              {lowSeats && (
                <div className="flex justify-between gap-4">
                  <dt className="text-[var(--color-ink-secondary)]">Availability</dt>
                  <dd className="text-right font-semibold text-[var(--color-accent)]">
                    {event.seats_available} seats left
                  </dd>
                </div>
              )}
              {soldOut && (
                <div className="flex justify-between gap-4">
                  <dt className="text-[var(--color-ink-secondary)]">Availability</dt>
                  <dd className="text-right font-semibold text-[var(--color-danger-ink)]">
                    Sold out
                  </dd>
                </div>
              )}
            </dl>

            <div className="mt-6 flex items-center justify-between gap-4 border-t border-[var(--color-border)] pt-4">
              <div>
                <div className="text-[13px] text-[var(--color-ink-secondary)]">Ticket Price</div>
                <div
                  className="text-[32px] font-medium leading-none text-[var(--color-accent)]"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  {formatCurrency(event.ticket_price)}
                </div>
              </div>
              <button
                type="button"
                disabled={disabled}
                onClick={() => {
                  if (!isAuthenticated) {
                    navigate('/login', {
                      state: {
                        from: `/events/${event.id}?book=1`,
                        authNotice: `Please sign in or create an account to book "${event.name}".`,
                      },
                    });
                    return;
                  }
                  setBookingOpen(true);
                }}
                className="btn-primary px-6 py-3"
              >
                {started ? 'Event Started' : soldOut ? 'Sold Out' : 'Book →'}
              </button>
            </div>
          </div>
        </aside>
      </div>

      <BookingModal
        event={event}
        open={bookingOpen}
        onClose={() => setBookingOpen(false)}
        onSuccess={handleBookingSuccess}
      />
      </article>
    </div>
  );
}
