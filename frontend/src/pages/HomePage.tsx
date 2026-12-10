import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  ArrowRight,
  Calendar,
  Lock,
  MapPin,
  Search,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import { HeroTicketScene } from '../three/HeroTicketScene';
import { CategoryStrip } from '../components/CategoryStrip';
import { EventCard } from '../components/EventCard';
import { BookingModal } from '../components/BookingModal';
import { useAuth } from '../hooks/useAuth';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { eventApi } from '../services/eventApi';
import { getErrorMessage } from '../services/api';
import type { BookingItem, EventItem, EventSearchFilters } from '../types';

gsap.registerPlugin(ScrollTrigger);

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
  const reducedMotion = useReducedMotion();

  const heroRef = useRef<HTMLElement | null>(null);
  const gridRef = useRef<HTMLDivElement | null>(null);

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

  // Hero GSAP entrance animations
  useEffect(() => {
    if (reducedMotion || !heroRef.current) return;
    const ctx = gsap.context(() => {
      gsap.from('.hero-reveal', {
        y: 26,
        opacity: 0,
        duration: 0.72,
        stagger: 0.1,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
      });
    }, heroRef);
    return () => ctx.revert();
  }, [reducedMotion]);

  // Staggered event card reveal on load / filter change
  useEffect(() => {
    if (reducedMotion || !gridRef.current || events.length === 0) return;
    const ctx = gsap.context(() => {
      gsap.from('.event-card', {
        y: 24,
        opacity: 0,
        duration: 0.52,
        stagger: 0.065,
        ease: 'power2.out',
        clearProps: 'transform,opacity',
      });
    }, gridRef);
    return () => ctx.revert();
  }, [events, reducedMotion]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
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
    <div>
      {/* Clean & Fresh + Minimal Glassmorphism Hero Section */}
      <section
        ref={heroRef}
        className="mx-auto max-w-7xl px-4 pt-8 pb-6 sm:px-6 sm:pt-12 lg:pt-14"
      >
        <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-8">
          <div className="lg:col-span-6">
            <div className="hero-reveal inline-flex items-center gap-2 rounded-full border border-[var(--color-border-subtle)] bg-white/80 px-3.5 py-1.5 text-xs font-semibold text-[var(--color-ink-secondary)] shadow-xs backdrop-blur-md">
              <Sparkles className="h-3.5 w-3.5 text-[var(--color-accent)]" aria-hidden="true" />
              <span>Book • Enjoy • Explore</span>
            </div>

            <h1 className="hero-reveal mt-5 text-4xl font-extrabold leading-[1.08] tracking-tight sm:text-5xl lg:text-6xl">
              Find Your <br className="hidden sm:inline" />
              Next <span className="text-[var(--color-accent)]">Event</span>
            </h1>

            <p className="hero-reveal mt-4 max-w-lg text-lg font-medium text-[var(--color-ink-muted)]">
              Simple. Fast. Reliable. Discover live concerts, championship sports, theatre, and
              conferences with real-time seat confirmation.
            </p>

            {/* Primary Search Bar (<search> semantic landmark) */}
            <search className="hero-reveal mt-7">
              <form
                onSubmit={handleSearchSubmit}
                className="glass-panel-strong flex items-center gap-2 rounded-2xl p-2"
              >
                <div className="relative flex-1">
                  <Search
                    className="pointer-events-none absolute top-1/2 left-3.5 h-5 w-5 -translate-y-1/2 text-[var(--color-ink-muted)]"
                    aria-hidden="true"
                  />
                  <label htmlFor="hero-search-input" className="visually-hidden">
                    Search events by name or keyword
                  </label>
                  <input
                    id="hero-search-input"
                    name="q"
                    type="search"
                    value={filters.name || ''}
                    onChange={(e) => setFilters((f) => ({ ...f, name: e.target.value }))}
                    placeholder="Search events, artists, or venues..."
                    className="w-full rounded-xl bg-transparent py-3 pr-3 pl-11 text-base text-[var(--color-ink-primary)] placeholder:text-[var(--color-ink-muted)] focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  aria-label="Search events"
                  className="btn-primary h-12 w-12 shrink-0 rounded-xl p-0 sm:w-auto sm:px-5"
                >
                  <ArrowRight className="h-5 w-5" aria-hidden="true" />
                  <span className="hidden sm:inline">Search</span>
                </button>
              </form>
            </search>

            <div className="hero-reveal mt-5 flex flex-wrap items-center gap-3 text-sm text-[var(--color-ink-muted)]">
              <button
                type="button"
                onClick={() => setShowAdvanced((s) => !s)}
                aria-expanded={showAdvanced}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--color-border-subtle)] bg-white/80 px-3.5 py-1.5 text-xs font-semibold text-[var(--color-ink-secondary)] transition hover:border-[var(--color-accent)] hover:text-[var(--color-ink-primary)]"
              >
                <SlidersHorizontal className="h-3.5 w-3.5 text-[var(--color-accent)]" aria-hidden="true" />
                {showAdvanced ? 'Hide Filters' : 'Date, Venue & Price Filters'}
              </button>
              <span>•</span>
              <span>Instant seat lock</span>
              <span>•</span>
              <span>Free pre-event cancellation</span>
            </div>
          </div>

          {/* Interactive Three.js 3D Experience */}
          <div className="hero-reveal lg:col-span-6">
            <HeroTicketScene />
          </div>
        </div>
      </section>

      {/* Popular Categories Strip */}
      <CategoryStrip
        activeCategory={filters.category || 'all'}
        onSelectCategory={handleCategorySelect}
      />

      {/* Upcoming Events & Advanced Filtering Section */}
      <section
        id="events-section"
        aria-labelledby="upcoming-events-heading"
        className="mx-auto max-w-7xl px-4 py-6 sm:px-6"
      >
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 id="upcoming-events-heading" className="text-2xl font-extrabold sm:text-3xl">
              Upcoming Events
            </h2>
            <p className="mt-1 text-sm text-[var(--color-ink-muted)]">
              {isAuthenticated
                ? `${events.length} upcoming ${events.length === 1 ? 'event' : 'events'} ready to book`
                : 'Sign in to browse live schedules, real-time seat counts, and instant booking'}
            </p>
          </div>

          {isAuthenticated && (
            <div className="flex items-center gap-2.5">
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleClearFilters}
                  className="btn-secondary min-h-[40px] rounded-full px-4 py-1.5 text-xs"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                  Clear Filters
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowAdvanced((s) => !s)}
                className="btn-secondary min-h-[40px] rounded-full px-4 py-1.5 text-xs"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                {showAdvanced ? 'Hide Filters' : 'Filters'}
              </button>
            </div>
          )}
        </div>

        {/* Advanced Filter Bar */}
        {isAuthenticated && showAdvanced && (
          <form
            onSubmit={handleSearchSubmit}
            className="glass-panel mb-8 grid gap-4 rounded-2xl p-5 sm:grid-cols-2 lg:grid-cols-5"
          >
            <div>
              <label htmlFor="filter-venue" className="mb-1 block text-xs font-semibold">
                Venue
              </label>
              <div className="relative">
                <MapPin
                  className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--color-ink-muted)]"
                  aria-hidden="true"
                />
                <input
                  id="filter-venue"
                  type="text"
                  value={filters.venue || ''}
                  onChange={(e) => setFilters((f) => ({ ...f, venue: e.target.value }))}
                  placeholder="City or venue"
                  className="input-fresh min-h-[42px] py-2 pl-9 text-sm"
                />
              </div>
            </div>

            <div>
              <label htmlFor="filter-date-from" className="mb-1 block text-xs font-semibold">
                From Date
              </label>
              <div className="relative">
                <Calendar
                  className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--color-ink-muted)]"
                  aria-hidden="true"
                />
                <input
                  id="filter-date-from"
                  type="date"
                  value={filters.date_from || ''}
                  onChange={(e) => setFilters((f) => ({ ...f, date_from: e.target.value }))}
                  className="input-fresh min-h-[42px] py-2 pl-9 text-sm"
                />
              </div>
            </div>

            <div>
              <label htmlFor="filter-date-to" className="mb-1 block text-xs font-semibold">
                To Date
              </label>
              <input
                id="filter-date-to"
                type="date"
                value={filters.date_to || ''}
                onChange={(e) => setFilters((f) => ({ ...f, date_to: e.target.value }))}
                className="input-fresh min-h-[42px] py-2 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="filter-min-price" className="mb-1 block text-xs font-semibold">
                  Min ₹
                </label>
                <input
                  id="filter-min-price"
                  type="number"
                  min={0}
                  value={filters.min_price || ''}
                  onChange={(e) => setFilters((f) => ({ ...f, min_price: e.target.value }))}
                  placeholder="0"
                  className="input-fresh min-h-[42px] py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="filter-max-price" className="mb-1 block text-xs font-semibold">
                  Max ₹
                </label>
                <input
                  id="filter-max-price"
                  type="number"
                  min={0}
                  value={filters.max_price || ''}
                  onChange={(e) => setFilters((f) => ({ ...f, max_price: e.target.value }))}
                  placeholder="5000"
                  className="input-fresh min-h-[42px] py-2 text-sm"
                />
              </div>
            </div>

            <div className="flex items-end gap-2">
              <button type="submit" className="btn-primary min-h-[42px] w-full rounded-xl">
                Apply Filters
              </button>
            </div>
          </form>
        )}

        {/* Auth Gate vs Events Grid */}
        {!authLoading && !isAuthenticated ? (
          <div className="glass-panel-strong rounded-3xl p-8 text-center sm:p-12">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--color-accent-soft)] text-[var(--color-accent)]">
              <Lock className="h-7 w-7" aria-hidden="true" />
            </div>
            <h3 className="mt-4 text-xl font-bold sm:text-2xl">
              Sign in to explore &amp; book live events
            </h3>
            <p className="mx-auto mt-2 max-w-md text-sm text-[var(--color-ink-muted)]">
              Eventix protects all event discovery and ticket booking routes with JWT
              authentication. Sign in with your account or try our 1-click demo credentials.
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <Link to="/login" className="btn-primary rounded-xl px-6">
                Sign In to Explore
              </Link>
              <Link to="/register" className="btn-secondary rounded-xl px-6">
                Create Free Account
              </Link>
            </div>
          </div>
        ) : fetchError ? (
          <div
            role="alert"
            className="rounded-2xl border border-[var(--color-danger-border)] bg-[var(--color-danger-bg)] p-6 text-center text-[var(--color-danger-ink)]"
          >
            <p className="font-semibold">{fetchError}</p>
            <button
              type="button"
              onClick={() => loadEvents(filters)}
              className="btn-secondary mt-3 rounded-xl"
            >
              Try Again
            </button>
          </div>
        ) : loadingEvents ? (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3, 4, 5, 6].map((idx) => (
              <div
                key={idx}
                className="h-96 animate-pulse rounded-2xl border border-[var(--color-border-subtle)] bg-white/70"
              />
            ))}
          </div>
        ) : events.length === 0 ? (
          <div className="glass-panel rounded-3xl p-10 text-center">
            <p className="text-lg font-bold text-[var(--color-ink-primary)]">
              No matching upcoming events found
            </p>
            <p className="mt-1 text-sm text-[var(--color-ink-muted)]">
              Try adjusting your search keywords, category, or price range.
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleClearFilters}
                className="btn-primary mt-5 rounded-xl"
              >
                Reset All Filters
              </button>
            )}
          </div>
        ) : (
          <div ref={gridRef} className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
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
