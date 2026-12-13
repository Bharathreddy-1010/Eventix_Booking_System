import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { bookingApi } from '../services/bookingApi';
import { getErrorMessage } from '../services/api';
import { EVENTIX_DATA_CHANGED_EVENT, type EventixRefreshScope } from '../services/assistantApi';
import { ModalDialog } from '../components/ModalDialog';
import { FullScreenBackgroundVideo } from '../components/FullScreenBackgroundVideo';
import type { BookingItem } from '../types';
import commonAnimationVideo from '../../../animations/common animation.mp4';
import {
  CATEGORY_LABELS,
  formatCurrency,
  formatDateTimeFull,
  formatEventDay,
  formatEventMonth,
  formatEventTime,
  getEventImageUrl,
  isPastEvent,
} from '../utils/formatters';

export function MyBookingsPage() {
  const [bookings, setBookings] = useState<BookingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const [cancelTarget, setCancelTarget] = useState<BookingItem | null>(null);
  const [cancelling, setCancelling] = useState(false);

  const loadBookings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await bookingApi.getMyBookings();
      setBookings(data);
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to load your bookings'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBookings();
  }, [loadBookings]);

  useEffect(() => {
    const onDataChanged = (e: Event) => {
      const scopes = (e as CustomEvent<{ scopes?: EventixRefreshScope[] }>).detail?.scopes || [];
      if (scopes.includes('bookings')) {
        void loadBookings();
      }
    };
    window.addEventListener(EVENTIX_DATA_CHANGED_EVENT, onDataChanged);
    return () => window.removeEventListener(EVENTIX_DATA_CHANGED_EVENT, onDataChanged);
  }, [loadBookings]);

  const handleConfirmCancel = async () => {
    if (!cancelTarget) return;
    setCancelling(true);
    setError(null);
    try {
      const updated = await bookingApi.cancel(cancelTarget.id);
      setBookings((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
      setStatusNotice(
        `Booking #${updated.id} for "${updated.event.name}" cancelled. ${updated.tickets} seat(s) restored.`
      );
      setCancelTarget(null);
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to cancel booking'));
      setCancelTarget(null);
    } finally {
      setCancelling(false);
    }
  };

  return (
    <div className="relative">
      <FullScreenBackgroundVideo src={commonAnimationVideo} />

      <section className="relative z-10 mx-auto max-w-5xl px-4 py-8 pb-16 sm:px-6 sm:py-12">
        <div className="box-card mb-8 flex flex-wrap items-end justify-between gap-4 px-6 py-5">
          <div>
            <p className="text-[12px] font-semibold uppercase tracking-[0.16em] text-[var(--color-accent-eyebrow)]">
              Ticket Ledger
            </p>
            <h1 className="mt-1 text-[38px] font-medium tracking-tight">My Bookings</h1>
            <p className="mt-1 text-[15px] text-[var(--color-ink-secondary)]">
              Confirmed tickets and cancellation history.
            </p>
          </div>
          <Link to="/" className="btn-secondary">
            Browse Events
          </Link>
        </div>

      {statusNotice && (
        <div
          role="status"
          aria-live="polite"
          className="mb-6 rounded-[8px] border border-[var(--color-success-border)] bg-[var(--color-success-bg)] px-4 py-3 text-[15px] font-medium text-[var(--color-success-ink)]"
        >
          {statusNotice}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="mb-6 rounded-[8px] border border-[var(--color-danger-border)] bg-[var(--color-danger-bg)] px-4 py-3 text-[15px] font-medium text-[var(--color-danger-ink)]"
        >
          {error}
        </div>
      )}

      {loading ? (
        <div className="space-y-4">
          {[1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="h-36 rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surface)]"
            />
          ))}
        </div>
      ) : bookings.length === 0 ? (
        <div className="box-card p-12 text-center">
          <h2 className="text-[28px] font-medium">No bookings yet</h2>
          <p className="mt-2 text-[15px] text-[var(--color-ink-secondary)]">
            Once you reserve tickets for an event, your passes will appear here.
          </p>
          <Link to="/" className="btn-primary mt-6">
            Discover Events →
          </Link>
        </div>
      ) : (
        <ul className="space-y-4">
          {bookings.map((booking) => {
            const isCancelled = booking.status === 'cancelled';
            const started = isPastEvent(booking.event.event_date);
            const canCancel = !isCancelled && !started;

            return (
              <li
                key={booking.id}
                className="box-card flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:gap-6"
              >
                <img
                  src={getEventImageUrl(booking.event.image_url, booking.event.category)}
                  alt={booking.event.name}
                  className="h-36 w-full shrink-0 rounded-[8px] border border-[var(--color-border)] object-cover sm:h-28 sm:w-44"
                />

                <div className="flex flex-1 items-start gap-4">
                  <div className="w-12 shrink-0 border-r border-[var(--color-border)] pr-3 text-center">
                    <div className="text-[11px] font-semibold uppercase tracking-widest text-[var(--color-accent-eyebrow)]">
                      {formatEventMonth(booking.event.event_date)}
                    </div>
                    <div
                      className="mt-0.5 text-[28px] font-medium leading-none text-[var(--color-ink)]"
                      style={{ fontFamily: 'var(--font-display)' }}
                    >
                      {formatEventDay(booking.event.event_date)}
                    </div>
                  </div>

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-[13px]">
                      <span
                        className={`font-semibold uppercase tracking-wider ${
                          isCancelled
                            ? 'text-[var(--color-danger-ink)]'
                            : 'text-[var(--color-success-ink)]'
                        }`}
                      >
                        {booking.status}
                      </span>
                      <span className="text-[var(--color-ink-muted)]" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-[var(--color-ink-secondary)]">
                        {CATEGORY_LABELS[booking.event.category]}
                      </span>
                      <span className="text-[var(--color-ink-muted)]" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-[var(--color-ink-muted)]">#{booking.id}</span>
                    </div>

                    <h2 className="text-[22px] font-medium leading-snug">
                      <Link
                        to={`/events/${booking.event_id}`}
                        className="hover:underline underline-offset-4"
                      >
                        {booking.event.name}
                      </Link>
                    </h2>

                    <p className="text-[15px] text-[var(--color-ink-secondary)]">
                      {booking.event.venue} · {formatEventTime(booking.event.event_date)}
                    </p>

                    <p className="text-[13px] text-[var(--color-ink-muted)]">
                      Booked {formatDateTimeFull(booking.booking_date)} · {booking.tickets} ×{' '}
                      {formatCurrency(booking.ticket_price_at_booking)}
                    </p>
                    {booking.payment_label && (
                      <p className="text-[12px] text-[var(--color-ink-secondary)]">
                        Paid via {booking.payment_label}
                        {booking.payment_reference ? ` · ${booking.payment_reference}` : ''}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-row items-center justify-between gap-4 border-t border-[var(--color-border)] pt-3 sm:flex-col sm:items-end sm:border-t-0 sm:pt-0">
                  <div className="sm:text-right">
                    <div className="text-[13px] text-[var(--color-ink-secondary)]">Total</div>
                    <div
                      className="text-[26px] font-medium leading-none text-[var(--color-accent)]"
                      style={{ fontFamily: 'var(--font-display)' }}
                    >
                      {formatCurrency(booking.total_price)}
                    </div>
                  </div>

                  {canCancel ? (
                    <button
                      type="button"
                      onClick={() => setCancelTarget(booking)}
                      className="btn-secondary min-h-[38px] border-[var(--color-danger-border)] text-[var(--color-danger-ink)] hover:border-[var(--color-danger-ink)]"
                    >
                      Cancel Booking
                    </button>
                  ) : (
                    <span className="text-[13px] font-medium text-[var(--color-ink-muted)]">
                      {isCancelled ? 'Seats restored' : 'Event started'}
                    </span>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <ModalDialog
        open={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        title="Cancel this booking?"
        subtitle={cancelTarget ? `${cancelTarget.event.name} (${cancelTarget.tickets} tickets)` : ''}
      >
        <p className="text-[15px] text-[var(--color-ink-secondary)]">
          Cancelling marks booking #{cancelTarget?.id} as cancelled and returns{' '}
          <strong className="text-[var(--color-ink)]">{cancelTarget?.tickets}</strong> seat(s) to
          event inventory.
        </p>
        <div className="mt-6 flex gap-2">
          <button
            type="button"
            autoFocus
            onClick={() => setCancelTarget(null)}
            className="btn-secondary flex-1"
          >
            Keep Booking
          </button>
          <button
            type="button"
            disabled={cancelling}
            onClick={handleConfirmCancel}
            className="btn-primary flex-1"
          >
            {cancelling ? 'Cancelling...' : 'Confirm Cancellation'}
          </button>
        </div>
      </ModalDialog>
      </section>
    </div>
  );
}
