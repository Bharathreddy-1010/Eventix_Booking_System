import { Link } from 'react-router-dom';
import type { EventItem } from '../types';
import {
  CATEGORY_LABELS,
  formatCurrency,
  formatEventDay,
  formatEventMonth,
  formatEventTime,
  getEventImageUrl,
  isPastEvent,
} from '../utils/formatters';

interface EventCardProps {
  event: EventItem;
  onBookClick: (event: EventItem) => void;
}

export function EventCard({ event, onBookClick }: EventCardProps) {
  const soldOut = event.seats_available <= 0;
  const started = isPastEvent(event.event_date);
  const disabled = soldOut || started;
  const lowSeats = !soldOut && !started && event.seats_available < 100;

  return (
    <article className="event-card box-card box-card-interactive relative flex h-full flex-col overflow-hidden">
      <div className="aspect-[16/10] w-full overflow-hidden border-b border-[var(--color-border)] bg-[var(--color-surface-muted)]">
        <img
          src={getEventImageUrl(event.image_url, event.category)}
          alt={`${event.name} at ${event.venue}`}
          loading="lazy"
          className="h-full w-full object-cover"
        />
      </div>

      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-start gap-4">
          {/* Prominent Box-Office Date Block */}
          <div className="w-12 shrink-0 border-r border-[var(--color-border)] pr-3 text-center">
            <div className="text-[11px] font-semibold uppercase tracking-widest text-[var(--color-accent-eyebrow)]">
              {formatEventMonth(event.event_date)}
            </div>
            <div
              className="mt-0.5 text-[30px] font-medium leading-none text-[var(--color-ink)]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {formatEventDay(event.event_date)}
            </div>
          </div>

          <div className="min-w-0 flex-1">
            <h3 className="text-[22px] font-medium leading-snug text-[var(--color-ink)]">
              <Link
                to={`/events/${event.id}`}
                className="after:absolute after:inset-0 hover:underline underline-offset-4"
              >
                {event.name}
              </Link>
            </h3>
            <p className="mt-1.5 truncate text-[15px] text-[var(--color-ink-secondary)]">
              {event.venue}
            </p>
            <p className="mt-0.5 text-[14px] text-[var(--color-ink-muted)]">
              {formatEventTime(event.event_date)}
            </p>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-border)] pt-4">
          <div className="min-w-0">
            <div className="text-[15px] text-[var(--color-ink)]">
              <span className="text-[var(--color-ink-secondary)]">
                {CATEGORY_LABELS[event.category]}
              </span>
              <span className="mx-1.5 text-[var(--color-ink-muted)]" aria-hidden="true">
                ·
              </span>
              <span className="font-semibold text-[var(--color-ink)]">
                {formatCurrency(event.ticket_price)}
              </span>
            </div>
            {lowSeats && (
              <p className="mt-0.5 text-[13px] font-medium text-[var(--color-accent)]">
                {event.seats_available} seats left
              </p>
            )}
            {soldOut && !started && (
              <p className="mt-0.5 text-[13px] font-medium text-[var(--color-danger-ink)]">
                Sold out
              </p>
            )}
          </div>

          <button
            type="button"
            disabled={disabled}
            onClick={() => onBookClick(event)}
            className="btn-primary relative z-10 min-h-[40px] px-4 py-1.5"
          >
            {started ? 'Started' : soldOut ? 'Sold Out' : 'Book →'}
          </button>
        </div>
      </div>
    </article>
  );
}
