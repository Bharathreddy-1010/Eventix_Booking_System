import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Calendar, MapPin, Ticket, XCircle } from 'lucide-react';
import { bookingApi } from '../services/bookingApi';
import { getErrorMessage } from '../services/api';
import { ModalDialog } from '../components/ModalDialog';
import type { BookingItem } from '../types';
import {
  CATEGORY_LABELS,
  formatCurrency,
  formatDateTimeFull,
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
    <section className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold">My Bookings</h1>
          <p className="mt-1 text-sm text-[var(--color-ink-muted)]">
            Manage your confirmed passes and cancel upcoming bookings before they start.
          </p>
        </div>
        <Link to="/" className="btn-secondary rounded-xl">
          Browse More Events
        </Link>
      </div>

      {statusNotice && (
        <div
          role="status"
          aria-live="polite"
          className="mb-6 rounded-2xl border border-[var(--color-success-border)] bg-[var(--color-success-bg)] px-5 py-3.5 text-sm font-medium text-[var(--color-success-ink)]"
        >
          {statusNotice}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="mb-6 rounded-2xl border border-[var(--color-danger-border)] bg-[var(--color-danger-bg)] px-5 py-3.5 text-sm font-medium text-[var(--color-danger-ink)]"
        >
          {error}
        </div>
      )}

      {loading ? (
        <div className="space-y-4">
          {[1, 2, 3].map((idx) => (
            <div key={idx} className="h-36 animate-pulse rounded-2xl bg-white/80" />
          ))}
        </div>
      ) : bookings.length === 0 ? (
        <div className="glass-panel-strong rounded-3xl p-12 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--color-accent-soft)] text-[var(--color-accent)]">
            <Ticket className="h-7 w-7" aria-hidden="true" />
          </div>
          <h2 className="mt-4 text-xl font-bold">No bookings yet</h2>
          <p className="mt-1.5 text-sm text-[var(--color-ink-muted)]">
            Once you book tickets for an event, your passes will appear right here.
          </p>
          <Link to="/" className="btn-primary mt-6 rounded-xl">
            Discover Events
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
                className="fresh-card flex flex-col gap-5 overflow-hidden p-5 sm:flex-row sm:items-center"
              >
                <img
                  src={getEventImageUrl(booking.event.image_url, booking.event.category)}
                  alt={booking.event.name}
                  className="h-32 w-full shrink-0 rounded-2xl object-cover sm:h-28 sm:w-44"
                />

                <div className="flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-bold uppercase tracking-wide ${
                        isCancelled
                          ? 'bg-[var(--color-danger-bg)] text-[var(--color-danger-ink)]'
                          : 'bg-[var(--color-success-bg)] text-[var(--color-success-ink)]'
                      }`}
                    >
                      {booking.status}
                    </span>
                    <span className="rounded-full bg-[var(--color-bg-subtle)] px-2.5 py-0.5 text-xs font-semibold text-[var(--color-ink-secondary)]">
                      {CATEGORY_LABELS[booking.event.category]}
                    </span>
                    <span className="text-xs text-[var(--color-ink-muted)]">
                      Booking #{booking.id}
                    </span>
                  </div>

                  <h2 className="text-lg font-bold">
                    <Link
                      to={`/events/${booking.event_id}`}
                      className="hover:text-[var(--color-accent-text)]"
                    >
                      {booking.event.name}
                    </Link>
                  </h2>

                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--color-ink-muted)] sm:text-sm">
                    <span className="inline-flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5 text-[var(--color-accent)]" aria-hidden="true" />
                      {formatDateTimeFull(booking.event.event_date)}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5 text-[var(--color-accent)]" aria-hidden="true" />
                      {booking.event.venue}
                    </span>
                  </div>

                  <p className="text-xs text-[var(--color-ink-muted)]">
                    Booked on {formatDateTimeFull(booking.booking_date)} •{' '}
                    {booking.tickets} × {formatCurrency(booking.ticket_price_at_booking)}
                  </p>
                </div>

                <div className="flex flex-row items-center justify-between gap-4 border-t border-[var(--color-border-subtle)] pt-4 sm:flex-col sm:items-end sm:border-t-0 sm:pt-0">
                  <div className="sm:text-right">
                    <div className="text-xs text-[var(--color-ink-muted)]">Total</div>
                    <div className="text-xl font-extrabold text-[var(--color-ink-primary)]">
                      {formatCurrency(booking.total_price)}
                    </div>
                  </div>

                  {canCancel ? (
                    <button
                      type="button"
                      onClick={() => setCancelTarget(booking)}
                      className="btn-secondary min-h-[40px] rounded-xl border-[var(--color-danger-border)] text-[var(--color-danger-ink)] hover:bg-[var(--color-danger-bg)]"
                    >
                      <XCircle className="h-4 w-4" aria-hidden="true" />
                      Cancel Booking
                    </button>
                  ) : (
                    <span className="text-xs font-medium text-[var(--color-ink-muted)]">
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
        <p className="text-sm text-[var(--color-ink-secondary)]">
          Cancelling will immediately mark booking #{cancelTarget?.id} as cancelled and return{' '}
          <strong>{cancelTarget?.tickets}</strong> seat(s) back to the event inventory. This action
          cannot be undone.
        </p>
        <div className="mt-6 flex gap-3">
          <button
            type="button"
            autoFocus
            onClick={() => setCancelTarget(null)}
            className="btn-secondary flex-1 rounded-xl"
          >
            Keep Booking
          </button>
          <button
            type="button"
            disabled={cancelling}
            onClick={handleConfirmCancel}
            className="btn-primary flex-1 rounded-xl bg-[var(--color-danger-ink)] hover:bg-red-800"
          >
            {cancelling ? 'Cancelling...' : 'Confirm Cancellation'}
          </button>
        </div>
      </ModalDialog>
    </section>
  );
}
