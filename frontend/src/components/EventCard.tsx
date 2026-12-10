import { Link } from 'react-router-dom';
import { Calendar, Clock, MapPin, Ticket, Users } from 'lucide-react';
import type { EventItem } from '../types';
import {
  CATEGORY_LABELS,
  formatCurrency,
  formatEventDate,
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

  return (
    <article className="event-card fresh-card flex h-full flex-col overflow-hidden">
      <div className="relative aspect-[16/10] w-full overflow-hidden bg-[var(--color-bg-subtle)]">
        <img
          src={getEventImageUrl(event.image_url, event.category)}
          alt={`${event.name} at ${event.venue}`}
          loading="lazy"
          className="h-full w-full object-cover transition duration-500 ease-out hover:scale-105"
        />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/45 to-transparent" />

        <span className="glass-panel-strong absolute top-3 left-3 rounded-full px-3 py-1 text-xs font-semibold text-[var(--color-ink-primary)]">
          {CATEGORY_LABELS[event.category]}
        </span>

        <span className="glass-panel-strong absolute top-3 right-3 rounded-full px-3 py-1 text-xs font-bold text-[var(--color-accent-text)]">
          {formatCurrency(event.ticket_price)}
        </span>

        <span className="absolute bottom-3 left-3 rounded-md bg-black/55 px-2 py-0.5 text-[11px] font-medium tracking-wide text-white backdrop-blur-sm">
          {event.event_code}
        </span>
      </div>

      <div className="flex flex-1 flex-col p-5">
        <h3 className="line-clamp-2 text-lg font-bold leading-snug text-[var(--color-ink-primary)]">
          <Link
            to={`/events/${event.id}`}
            className="transition hover:text-[var(--color-accent-text)]"
          >
            {event.name}
          </Link>
        </h3>

        <div className="mt-3 space-y-1.5 text-sm text-[var(--color-ink-muted)]">
          <div className="flex items-center gap-2">
            <Calendar className="h-4 w-4 shrink-0 text-[var(--color-accent)]" aria-hidden="true" />
            <span>{formatEventDate(event.event_date)}</span>
            <span aria-hidden="true">•</span>
            <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{formatEventTime(event.event_date)}</span>
          </div>
          <div className="flex items-center gap-2">
            <MapPin className="h-4 w-4 shrink-0 text-[var(--color-accent)]" aria-hidden="true" />
            <span className="truncate">{event.venue}</span>
          </div>
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 shrink-0 text-[var(--color-ink-secondary)]" aria-hidden="true" />
            <span>
              {soldOut ? (
                <strong className="font-semibold text-[var(--color-danger-ink)]">Sold out</strong>
              ) : (
                <>
                  <strong className="font-semibold text-[var(--color-ink-primary)]">
                    {event.seats_available}
                  </strong>{' '}
                  seats left
                </>
              )}
            </span>
          </div>
        </div>

        <div className="mt-5 flex items-center gap-2.5 border-t border-[var(--color-border-subtle)] pt-4">
          <Link
            to={`/events/${event.id}`}
            className="btn-secondary flex-1 rounded-xl text-center"
          >
            Details
          </Link>
          <button
            type="button"
            disabled={disabled}
            onClick={() => onBookClick(event)}
            className="btn-primary flex-1 rounded-xl"
          >
            <Ticket className="h-4 w-4" aria-hidden="true" />
            {started ? 'Started' : soldOut ? 'Sold Out' : 'Book'}
          </button>
        </div>
      </div>
    </article>
  );
}
