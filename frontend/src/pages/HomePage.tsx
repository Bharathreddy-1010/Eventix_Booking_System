import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CategoryStrip } from '../components/CategoryStrip';
import { EventCard } from '../components/EventCard';
import { BookingModal } from '../components/BookingModal';
import { useAuth } from '../hooks/useAuth';
import { FullScreenBackgroundVideo } from '../components/FullScreenBackgroundVideo';
import { eventApi } from '../services/eventApi';
import { getErrorMessage } from '../services/api';
import { EVENTIX_DATA_CHANGED_EVENT, type EventixRefreshScope } from '../services/assistantApi';
import type { BookingItem, EventItem, EventSearchFilters } from '../types';
import homeHeroVideo from '../../../animations/home page .mp4';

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
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authLoading, isAuthenticated]);

  useEffect(() => {
    const onDataChanged = (e: Event) => {
      const scopes = (e as CustomEvent<{ scopes?: EventixRefreshScope[] }>).detail?.scopes || [];
      if (isAuthenticated && scopes.includes('events')) {
        void loadEvents(filters);
      }
    };
    window.addEventListener(EVENTIX_DATA_CHANGED_EVENT, onDataChanged);
    return () => window.removeEventListener(EVENTIX_DATA_CHANGED_EVENT, onDataChanged);
  }, [isAuthenticated, filters, loadEvents]);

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
  };

  return (
    <div className="relative">
      <FullScreenBackgroundVideo
        src={homeHeroVideo}
        objectPositionClass="object-[72%_center] md:object-center"
      />

      {/* Foreground Content Layer */}
      <div className="relative z-10">
        {/* Full-Viewport Editorial Hero */}
        <section className="mx-auto flex min-h-[calc(100vh-64px)] max-w-7xl items-center px-4 py-12 sm:px-6">
          <div className="grid w-full items-center gap-8 md:grid-cols-12">
            <div className="md:col-span-6">
              <p className="text-[12px] font-semibold uppercase tracking-[0.16em] text-[var(--color-accent-eyebrow)]">
                Live Ticketing · Direct Box Office
              </p>

              <h1 className="mt-4 text-[44px] font-medium leading-[1.06] tracking-tight text-[var(--color-ink)] sm:text-[58px] lg:text-[64px]">
                Find your next <br />
                <span className="italic text-[var(--color-accent-italic)]">live event.</span>
              </h1>

              <p className="mt-4 max-w-lg text-[16px] leading-relaxed text-[var(--color-ink-secondary)]">
                Eventix gives you live seat inventory, transparent pricing, and instant booking
                confirmation across concerts, sports, theatre, and conferences.
              </p>

              {/* Simple Rectangular Search Bar */}
              <search className="mt-7 max-w-xl">
                <form
                  onSubmit={handleSearchSubmit}
                  className="flex gap-2 rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] p-1.5"
                >
                  <label htmlFor="hero-search-input" className="visually-hidden">
                    Search events by name, artist, or venue
                  </label>
                  <input
                    id="hero-search-input"
                    name="q"
                    type="search"
                    value={filters.name || ''}
                    onChange={(e) => setFilters((f) => ({ ...f, name: e.target.value }))}
                    placeholder="Search events, artists, or venues..."
                    className="min-h-[44px] flex-1 rounded-[6px] bg-transparent px-3 text-[15px] text-[var(--color-ink)] placeholder:text-[var(--color-ink-muted)] focus:outline-none"
                  />
                  <button type="submit" className="btn-primary shrink-0 px-5">
                    Search →
                  </button>
                </form>
              </search>

              <div className="mt-4 flex flex-wrap items-center gap-3">
                {isAuthenticated ? (
                  <>
                    <a href="#events-section" className="btn-primary">
                      Browse events →
                    </a>
                    <button
                      type="button"
                      aria-expanded={showAdvanced}
                      onClick={() => {
                        setShowAdvanced((s) => !s);
                        document.getElementById('events-section')?.scrollIntoView({ behavior: 'smooth' });
                      }}
                      className="btn-secondary"
                    >
                      {showAdvanced ? 'Hide Filters' : 'Filter by Date, Venue & Price'}
                    </button>
                  </>
                ) : (
                  <>
                    <Link to="/login" className="btn-primary">
                      Sign In to Book →
                    </Link>
                    <Link to="/register" className="btn-secondary">
                      Create an account
                    </Link>
                  </>
                )}
              </div>

              <div className="mt-10 grid max-w-lg grid-cols-3 gap-6 border-t border-white/15 pt-6">
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--color-ink-muted)]">
                    Categories
                  </div>
                  <div
                    className="mt-1 text-[24px] font-medium text-[var(--color-ink)]"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    4 Live
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--color-ink-muted)]">
                    Reservation
                  </div>
                  <div
                    className="mt-1 text-[24px] font-medium text-[var(--color-ink)]"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    Instant
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--color-ink-muted)]">
                    Cancellation
                  </div>
                  <div
                    className="mt-1 text-[24px] font-medium text-[var(--color-ink)]"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    Pre-Show
                  </div>
                </div>
              </div>
            </div>

            <div className="hidden md:col-span-6 md:block" aria-hidden="true" />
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
          className="mx-auto max-w-7xl px-4 pt-6 pb-16 sm:px-6"
        >
          <div className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surface)] px-6 py-4">
            <div>
              <h2
                id="upcoming-events-heading"
                className="text-[30px] font-medium tracking-tight text-[var(--color-ink)]"
              >
                Upcoming Listings
              </h2>
              <p className="mt-1 text-[15px] text-[var(--color-ink-secondary)]">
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
                    className="btn-secondary min-h-[40px] px-4 py-1.5 text-[14px]"
                  >
                    Clear Filters
                  </button>
                )}
                <button
                  type="button"
                  aria-expanded={showAdvanced}
                  onClick={() => setShowAdvanced((s) => !s)}
                  className="btn-secondary min-h-[40px] px-4 py-1.5 text-[14px]"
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
              className="mb-6 grid gap-4 rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surface)] p-5 sm:grid-cols-2 lg:grid-cols-5"
            >
              <div>
                <label
                  htmlFor="filter-venue"
                  className="mb-1.5 block text-[13px] font-medium text-[var(--color-ink-secondary)]"
                >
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
                <label
                  htmlFor="filter-date-from"
                  className="mb-1.5 block text-[13px] font-medium text-[var(--color-ink-secondary)]"
                >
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
                <label
                  htmlFor="filter-date-to"
                  className="mb-1.5 block text-[13px] font-medium text-[var(--color-ink-secondary)]"
                >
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
                  <label
                    htmlFor="filter-min-price"
                    className="mb-1.5 block text-[13px] font-medium text-[var(--color-ink-secondary)]"
                  >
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
                  <label
                    htmlFor="filter-max-price"
                    className="mb-1.5 block text-[13px] font-medium text-[var(--color-ink-secondary)]"
                  >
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
          {!authLoading && !isAuthenticated ? (
            <div className="flex flex-col items-start justify-between gap-4 rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surface)] p-6 sm:flex-row sm:items-center">
              <div>
                <h3 className="text-[24px] font-medium text-[var(--color-ink)]">
                  Sign in to view listings &amp; book seats
                </h3>
                <p className="mt-1 text-[15px] text-[var(--color-ink-secondary)]">
                  Access upcoming concerts, sports, theatre, and conferences with real-time seat
                  availability.
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap gap-2">
                <Link to="/login" className="btn-primary">
                  Login →
                </Link>
                <Link to="/register" className="btn-secondary">
                  Create an account
                </Link>
              </div>
            </div>
          ) : fetchError ? (
            <div
              role="alert"
              className="rounded-[12px] border border-[var(--color-danger-border)] bg-[var(--color-surface)] p-6 text-center text-[15px] text-[var(--color-danger-ink)]"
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
                  className="h-96 rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surface)]"
                />
              ))}
            </div>
          ) : events.length === 0 ? (
            <div className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surface)] p-8 text-center">
              <p className="text-[20px] font-medium text-[var(--color-ink)]">
                No matching upcoming events found
              </p>
              <p className="mt-1 text-[15px] text-[var(--color-ink-secondary)]">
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
      </div>

      <BookingModal
        event={selectedEvent}
        open={bookingModalOpen}
        onClose={() => setBookingModalOpen(false)}
        onSuccess={handleBookingSuccess}
      />
    </div>
  );
}
