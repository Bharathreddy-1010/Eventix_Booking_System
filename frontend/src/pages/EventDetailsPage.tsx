import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  Clock,
  MapPin,
  ShieldCheck,
  Ticket,
  Users,
} from 'lucide-react';
import { eventApi } from '../services/eventApi';
import { getErrorMessage } from '../services/api';
import { BookingModal } from '../components/BookingModal';
import type { BookingItem, EventItem } from '../types';
import {
  CATEGORY_LABELS,
  formatCurrency,
  formatEventDate,
  formatEventTime,
  getEventImageUrl,
  isPastEvent,
} from '../utils/formatters';

export function EventDetailsPage() {
  const { id } = useParams<{ id: string }>();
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

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="h-[420px] animate-pulse rounded-3xl bg-white/80" />
      </div>
    );
  }

  if (error || !event) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center sm:px-6">
        <div className="glass-panel-strong rounded-3xl p-10">
          <h1 className="text-2xl font-bold">Event Unavailable</h1>
          <p className="mt-2 text-sm text-[var(--color-ink-muted)]">
            {error || 'We could not find the requested event.'}
          </p>
          <Link to="/" className="btn-primary mt-6 rounded-xl">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to Events
          </Link>
        </div>
      </div>
    );
  }

  const soldOut = event.seats_available <= 0;
  const started = isPastEvent(event.event_date);
  const disabled = soldOut || started;
  const totalSeats = Math.max(event.total_seats, event.seats_available, 1);
  const soldPercent = Math.min(
    100,
    Math.round(((totalSeats - event.seats_available) / totalSeats) * 100)
  );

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
    <article className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <Link
        to="/"
        className="mb-6 inline-flex items-center gap-2 text-sm font-semibold text-[var(--color-ink-secondary)] transition hover:text-[var(--color-accent-text)]"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Back to all events
      </Link>

      <div className="grid gap-8 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <div className="relative overflow-hidden rounded-3xl border border-[var(--color-border-subtle)] bg-white shadow-lg">
            <img
              src={getEventImageUrl(event.image_url, event.category)}
              alt={`${event.name} at ${event.venue}`}
              className="aspect-[16/10] w-full object-cover"
            />
            <div className="absolute top-4 left-4 flex flex-wrap gap-2">
              <span className="glass-panel-strong rounded-full px-3.5 py-1 text-xs font-bold text-[var(--color-ink-primary)]">
                {CATEGORY_LABELS[event.category]}
              </span>
              <span className="rounded-full bg-black/60 px-3 py-1 text-xs font-semibold text-white backdrop-blur-sm">
                {event.event_code}
              </span>
            </div>
          </div>

          <div className="mt-8 rounded-3xl border border-[var(--color-border-subtle)] bg-white p-6 shadow-xs sm:p-8">
            <h2 className="text-xl font-bold">About this Event</h2>
            <p className="mt-3 leading-relaxed text-[var(--color-ink-secondary)]">
              {event.description ||
                'Join fellow attendees for an extraordinary live experience hosted at one of the premier venues in town.'}
            </p>
          </div>
        </div>

        <aside className="lg:col-span-5">
          <div className="glass-panel-strong sticky top-24 rounded-3xl p-6 sm:p-8">
            <h1 className="text-2xl font-extrabold sm:text-3xl">{event.name}</h1>

            <div className="mt-5 space-y-3.5 text-sm text-[var(--color-ink-secondary)]">
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--color-accent-soft)] text-[var(--color-accent)]">
                  <Calendar className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <div className="text-xs text-[var(--color-ink-muted)]">Date</div>
                  <div className="font-semibold text-[var(--color-ink-primary)]">
                    {formatEventDate(event.event_date)}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--color-bg-subtle)] text-[var(--color-ink-primary)]">
                  <Clock className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <div className="text-xs text-[var(--color-ink-muted)]">Doors Open</div>
                  <div className="font-semibold text-[var(--color-ink-primary)]">
                    {formatEventTime(event.event_date)}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--color-bg-subtle)] text-[var(--color-ink-primary)]">
                  <MapPin className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <div className="text-xs text-[var(--color-ink-muted)]">Venue</div>
                  <div className="font-semibold text-[var(--color-ink-primary)]">{event.venue}</div>
                </div>
              </div>
            </div>

            <div className="mt-6 rounded-2xl border border-[var(--color-border-subtle)] bg-white/80 p-4">
              <div className="flex items-center justify-between text-sm">
                <span className="inline-flex items-center gap-1.5 font-medium text-[var(--color-ink-secondary)]">
                  <Users className="h-4 w-4 text-[var(--color-accent)]" aria-hidden="true" />
                  Seat Availability
                </span>
                <span className="font-bold text-[var(--color-ink-primary)]">
                  {event.seats_available} / {totalSeats} left
                </span>
              </div>
              <div className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-[var(--color-bg-subtle)]">
                <div
                  className="h-full rounded-full bg-[var(--color-accent)] transition-all duration-300"
                  style={{ width: `${Math.max(4, 100 - soldPercent)}%` }}
                />
              </div>
            </div>

            <div className="mt-6 flex items-baseline justify-between border-t border-[var(--color-border-subtle)] pt-5">
              <div>
                <div className="text-xs text-[var(--color-ink-muted)]">Ticket Price</div>
                <div className="text-3xl font-extrabold text-[var(--color-accent-text)]">
                  {formatCurrency(event.ticket_price)}
                </div>
              </div>
              <button
                type="button"
                disabled={disabled}
                onClick={() => setBookingOpen(true)}
                className="btn-primary rounded-xl px-6 py-3"
              >
                <Ticket className="h-4 w-4" aria-hidden="true" />
                {started ? 'Event Started' : soldOut ? 'Sold Out' : 'Book Tickets'}
              </button>
            </div>

            <p className="mt-4 flex items-center gap-2 text-xs text-[var(--color-ink-muted)]">
              <ShieldCheck className="h-4 w-4 text-[var(--color-success-ink)]" aria-hidden="true" />
              Instant confirmation • Free cancellation before event start
            </p>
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
  );
}
