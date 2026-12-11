import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CategoryStrip } from '../components/CategoryStrip';
import { EventCard } from '../components/EventCard';
import { BookingModal } from '../components/BookingModal';
import { useAuth } from '../hooks/useAuth';
import { eventApi } from '../services/eventApi';
import { getErrorMessage } from '../services/api';
import type { BookingItem, EventItem, EventSearchFilters } from '../types';
import {
  CATEGORY_LABELS,
  formatCurrency,
  formatEventDate,
  formatEventTime,
  getEventImageUrl,
  isPastEvent,
} from '../utils/formatters';

const INITIAL_FILTERS: EventSearchFilters = {
  name: '',
  venue: '',
  category: 'all',
  date_from: '',
  date_to: '',
  min_price: '',
  max_price: '',
};

export function HomePage() {
  const { isAuthenticated, isLoading: authLoading } = useAuth();

  const [filters, setFilters] = useState<EventSearchFilters>(INITIAL_FILTERS);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [events, setEvents] = useState<EventItem[]>([]);
  const [featuredEvent, setFeaturedEvent] = useState<EventItem | null>(null);
  const [loadingEvents, setLoadingEvents] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const [selectedEvent, setSelectedEvent] = useState<EventItem | null>(null);
  const [bookingModalOpen, setBookingModalOpen] = useState(false);

  const hasActiveFilters = Boolean(
    filters.name?.trim() ||
      filters.venue?.trim() ||
      (filters.category && filters.category !== 'all') ||
      filters.date_from ||
      filters.date_to ||
      filters.min_price ||
      filters.max_price
  );

  const loadEvents = useCallback(
    async (activeFilters: EventSearchFilters) => {
      if (!isAuthenticated) {
        setEvents([]);
        setFeaturedEvent(null);
        return;
      }

      setLoadingEvents(true);
      setFetchError(null);
      try {
        const filtering = Boolean(
          activeFilters.name?.trim() ||
            activeFilters.venue?.trim() ||
            (activeFilters.category && activeFilters.category !== 'all') ||
            activeFilters.date_from ||
            activeFilters.date_to ||
            activeFilters.min_price ||
            activeFilters.max_price
        );

        const data = filtering
          ? await eventApi.search(activeFilters)
          : await eventApi.listUpcoming();
        setEvents(data);
        if (!filtering) {
          setFeaturedEvent(data[0] || null);
        }
      } catch (err) {
        setFetchError(getErrorMessage(err, 'Unable to load upcoming events'));
      } finally {
        setLoadingEvents(false);
      }
    },
    [isAuthenticated]
  );

  useEffect(() => {
    if (!authLoading && isAuthenticated) {
      loadEvents(filters);
    } else if (!authLoading && !isAuthenticated) {
      setEvents([]);
      setFeaturedEvent(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authLoading, isAuthenticated]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) return;
    loadEvents(filters);
    document.getElementById('events-section')?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleCategorySelect = (category: string) => {
    const next = { ...filters, category };
    setFilters(next);
    if (isAuthenticated) {
      loadEvents(next);
    }
  };

  const handleClearFilters = () => {
    setFilters(INITIAL_FILTERS);
    if (isAuthenticated) {
      loadEvents(INITIAL_FILTERS);
    }
  };

  const handleBookingSuccess = (booking: BookingItem) => {
    setEvents((prev) =>
      prev.map((evt) =>
        evt.id === booking.event_id
          ? { ...evt, seats_available: Math.max(0, evt.seats_available - booking.tickets) }
          : evt
      )
    );
    setFeaturedEvent((prev) =>
      prev && prev.id === booking.event_id
        ? { ...prev, seats_available: Math.max(0, prev.seats_available - booking.tickets) }
        : prev
    );
  };

  const featuredSoldOut = featuredEvent ? featuredEvent.seats_available <= 0 : false;
  const featuredStarted = featuredEvent ? isPastEvent(featuredEvent.event_date) : false;

  return (
    <div>
      {/* Editorial Box-Office Hero */}
      <section className="border-b border-[var(--color-border)] bg-[var(--color-bg)]">
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-12">
          <div className="flex flex-col gap-6 border-b border-[var(--color-border)] pb-8 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <h1 className="text-[44px] font-bold uppercase leading-[0.98] tracking-tight text-[var(--color-ink)] sm:text-[64px]">
                Box Office &amp; Live Events
              </h1>
            </div>

            <div className="w-full max-w-xl">
              <search>
                <form onSubmit={handleSearchSubmit} className="flex gap-2">
                  <label htmlFor="hero-search-input" className="visually-hidden">
                    Search events by name, artist, or venue
                  </label>
                  <input
                    id="hero-search-input"
                    name="q"
                    type="search"
                    value={filters.name || ''}
                    onChange={(e) => setFilters((f) => ({ ...f, name: e.target.value }))}
                    placeholder="Search events, artists, or venues"
                    className="input-editorial flex-1"
                  />
                  <button type="submit" className="btn-primary shrink-0 px-6">
                    Search
                  </button>
                </form>
              </search>
            </div>
          </div>

          {/* Featured Upcoming Event */}
          {featuredEvent ? (
            <div className="mt-8 grid items-stretch gap-6 lg:grid-cols-12">
              <div className="lg:col-span-7">
                <Link
                  to={`/events/${featuredEvent.id}`}
                  className="block h-full overflow-hidden rounded-[4px] border border-[var(--color-border)] bg-[var(--color-surface-muted)] transition-colors hover:border-[var(--color-ink)]"
                >
                  <img
                    src={getEventImageUrl(featuredEvent.image_url, featuredEvent.category)}
                    alt={`${featuredEvent.name} at ${featuredEvent.venue}`}
                    className="aspect-[16/9] h-full w-full object-cover"
                  />
                </Link>
              </div>

              <div className="flex flex-col justify-between rounded-[4px] border border-[var(--color-border)] p-6 lg:col-span-5">
                <div>
                  <p className="text-[14px] font-semibold uppercase tracking-wider text-[var(--color-ink-secondary)]">
                    Featured · {CATEGORY_LABELS[featuredEvent.category]}
                  </p>
                  <h2 className="mt-2 text-[32px] font-bold uppercase leading-none text-[var(--color-ink)] sm:text-[40px]">
                    <Link
                      to={`/events/${featuredEvent.id}`}
                      className="hover:underline underline-offset-4"
                    >
                      {featuredEvent.name}
                    </Link>
                  </h2>

                  <dl className="mt-6 space-y-2 border-t border-[var(--color-border)] pt-4 text-[16px]">
                    <div className="flex justify-between gap-4">
                      <dt className="text-[var(--color-ink-secondary)]">Date</dt>
                      <dd className="text-right font-medium text-[var(--color-ink)]">
                        {formatEventDate(featuredEvent.event_date)} ·{' '}
                        {formatEventTime(featuredEvent.event_date)}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-4">
                      <dt className="text-[var(--color-ink-secondary)]">Venue</dt>
                      <dd className="text-right font-medium text-[var(--color-ink)]">
                        {featuredEvent.venue}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-4">
                      <dt className="text-[var(--color-ink-secondary)]">Price</dt>
                      <dd className="text-right font-semibold text-[var(--color-ink)]">
                        {formatCurrency(featuredEvent.ticket_price)}
                      </dd>
                    </div>
                    {!featuredSoldOut && !featuredStarted && featuredEvent.seats_available < 100 && (
                      <div className="flex justify-between gap-4">
                        <dt className="text-[var(--color-ink-secondary)]">Availability</dt>
                        <dd className="text-right font-semibold text-[var(--color-accent)]">
                          {featuredEvent.seats_available} seats left
                        </dd>
                      </div>
                    )}
                  </dl>
                </div>

                <div className="mt-6 flex flex-wrap gap-2 border-t border-[var(--color-border)] pt-4">
                  <button
                    type="button"
                    disabled={featuredSoldOut || featuredStarted}
                    onClick={() => {
                      setSelectedEvent(featuredEvent);
                      setBookingModalOpen(true);
                    }}
                    className="btn-primary flex-1"
                  >
                    {featuredStarted ? 'Started' : featuredSoldOut ? 'Sold Out' : 'Book'}
                  </button>
                  <Link to={`/events/${featuredEvent.id}`} className="btn-secondary">
                    Details
                  </Link>
                </div>
              </div>
            </div>
          ) : !authLoading && !isAuthenticated ? (
            <div className="mt-8 flex flex-col items-start justify-between gap-4 rounded-[4px] border border-[var(--color-border)] p-6 sm:flex-row sm:items-center">
              <div>
                <h2 className="text-[28px] font-bold uppercase text-[var(--color-ink)]">
                  Sign in to view listings &amp; book seats
                </h2>
                <p className="mt-1 text-[16px] text-[var(--color-ink-secondary)]">
                  Access upcoming concerts, sports, theatre, and conferences with real-time seat
                  availability.
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap gap-2">
                <Link to="/login" className="btn-primary">
                  Sign In
                </Link>
                <Link to="/register" className="btn-secondary">
                  Register
                </Link>
              </div>
            </div>
          ) : null}
        </div>
      </section>

      {/* Single-Row Category Tabs */}
      <CategoryStrip
        activeCategory={filters.category || 'all'}
        onSelectCategory={handleCategorySelect}
      />

      {/* Upcoming Events & Filters */}
      <section
        id="events-section"
        aria-labelledby="upcoming-events-heading"
        className="mx-auto max-w-7xl px-4 py-8 sm:px-6"
      >
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2
              id="upcoming-events-heading"
              className="text-[32px] font-bold uppercase tracking-tight text-[var(--color-ink)]"
            >
              Upcoming Listings
            </h2>
            <p className="mt-1 text-[16px] text-[var(--color-ink-secondary)]">
              {isAuthenticated
                ? `${events.length} upcoming ${events.length === 1 ? 'event' : 'events'}`
                : 'Sign in to browse and filter upcoming events.'}
            </p>
          </div>

          {isAuthenticated && (
            <div className="flex items-center gap-2">
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleClearFilters}
                  className="btn-secondary min-h-[40px] px-4 py-1.5"
                >
                  Clear Filters
                </button>
              )}
              <button
                type="button"
                aria-expanded={showAdvanced}
                onClick={() => setShowAdvanced((s) => !s)}
                className="btn-secondary min-h-[40px] px-4 py-1.5"
              >
                {showAdvanced ? 'Hide Filters' : 'Filters'}
              </button>
            </div>
          )}
        </div>

        {/* Advanced Filter Bar */}
        {isAuthenticated && showAdvanced && (
          <form
            onSubmit={handleSearchSubmit}
            className="mb-8 grid gap-4 rounded-[4px] border border-[var(--color-border)] p-4 sm:grid-cols-2 lg:grid-cols-5"
          >
            <div>
              <label htmlFor="filter-venue" className="mb-1 block text-[14px] font-medium">
                Venue
              </label>
              <input
                id="filter-venue"
                type="text"
                value={filters.venue || ''}
                onChange={(e) => setFilters((f) => ({ ...f, venue: e.target.value }))}
                placeholder="City or venue"
                className="input-editorial"
              />
            </div>

            <div>
              <label htmlFor="filter-date-from" className="mb-1 block text-[14px] font-medium">
                From Date
              </label>
              <input
                id="filter-date-from"
                type="date"
                value={filters.date_from || ''}
                onChange={(e) => setFilters((f) => ({ ...f, date_from: e.target.value }))}
                className="input-editorial"
              />
            </div>

            <div>
              <label htmlFor="filter-date-to" className="mb-1 block text-[14px] font-medium">
                To Date
              </label>
              <input
                id="filter-date-to"
                type="date"
                value={filters.date_to || ''}
                onChange={(e) => setFilters((f) => ({ ...f, date_to: e.target.value }))}
                className="input-editorial"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="filter-min-price" className="mb-1 block text-[14px] font-medium">
                  Min ₹
                </label>
                <input
                  id="filter-min-price"
                  type="number"
                  min={0}
                  value={filters.min_price || ''}
                  onChange={(e) => setFilters((f) => ({ ...f, min_price: e.target.value }))}
                  placeholder="0"
                  className="input-editorial"
                />
              </div>
              <div>
                <label htmlFor="filter-max-price" className="mb-1 block text-[14px] font-medium">
                  Max ₹
                </label>
                <input
                  id="filter-max-price"
                  type="number"
                  min={0}
                  value={filters.max_price || ''}
                  onChange={(e) => setFilters((f) => ({ ...f, max_price: e.target.value }))}
                  placeholder="5000"
                  className="input-editorial"
                />
              </div>
            </div>

            <div className="flex items-end">
              <button type="submit" className="btn-primary w-full">
                Apply Filters
              </button>
            </div>
          </form>
        )}

        {/* Events Grid / States */}
        {!authLoading && !isAuthenticated ? null : fetchError ? (
          <div
            role="alert"
            className="rounded-[4px] border border-[var(--color-danger-border)] p-6 text-center text-[16px] text-[var(--color-danger-ink)]"
          >
            <p className="font-medium">{fetchError}</p>
            <button
              type="button"
              onClick={() => loadEvents(filters)}
              className="btn-secondary mt-4"
            >
              Try Again
            </button>
          </div>
        ) : loadingEvents ? (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3, 4, 5, 6].map((idx) => (
              <div
                key={idx}
                className="h-96 rounded-[4px] border border-[var(--color-border)] bg-[var(--color-surface-muted)]"
              />
            ))}
          </div>
        ) : events.length === 0 ? (
          <div className="rounded-[4px] border border-[var(--color-border)] p-8 text-center">
            <p className="text-[20px] font-semibold text-[var(--color-ink)]">
              No matching upcoming events found
            </p>
            <p className="mt-1 text-[16px] text-[var(--color-ink-secondary)]">
              Try adjusting your search keywords, category tab, or price range.
            </p>
            {hasActiveFilters && (
              <button type="button" onClick={handleClearFilters} className="btn-primary mt-4">
                Reset All Filters
              </button>
            )}
          </div>
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {events.map((evt) => (
              <EventCard
                key={evt.id}
                event={evt}
                onBookClick={(clickedEvent) => {
                  setSelectedEvent(clickedEvent);
                  setBookingModalOpen(true);
                }}
              />
            ))}
          </div>
        )}
      </section>

      <BookingModal
        event={selectedEvent}
        open={bookingModalOpen}
        onClose={() => setBookingModalOpen(false)}
        onSuccess={handleBookingSuccess}
      />
    </div>
  );
}
