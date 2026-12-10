import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Minus, Plus, Ticket } from 'lucide-react';
import { ModalDialog } from './ModalDialog';
import { bookingApi } from '../services/bookingApi';
import { getErrorMessage } from '../services/api';
import type { BookingItem, EventItem } from '../types';
import { formatCurrency, formatDateTimeFull } from '../utils/formatters';

interface BookingModalProps {
  event: EventItem | null;
  open: boolean;
  onClose: () => void;
  onSuccess: (booking: BookingItem) => void;
}

export function BookingModal({ event, open, onClose, onSuccess }: BookingModalProps) {
  const [tickets, setTickets] = useState(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmedBooking, setConfirmedBooking] = useState<BookingItem | null>(null);

  useEffect(() => {
    if (open) {
      setTickets(1);
      setError(null);
      setConfirmedBooking(null);
      setIsSubmitting(false);
    }
  }, [open, event?.id]);

  if (!event) return null;

  const maxSeats = Math.max(1, event.seats_available);
  const totalPrice = event.ticket_price * tickets;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      const booking = await bookingApi.book(event.id, tickets);
      setConfirmedBooking(booking);
      onSuccess(booking);
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to complete booking.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={confirmedBooking ? 'Booking Confirmed!' : 'Reserve Your Tickets'}
      subtitle={confirmedBooking ? `Reference #${confirmedBooking.id}` : event.name}
    >
      {confirmedBooking ? (
        <div className="space-y-5">
          <div className="flex items-start gap-3.5 rounded-2xl border border-[var(--color-success-border)] bg-[var(--color-success-bg)] p-4 text-[var(--color-success-ink)]">
            <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0" aria-hidden="true" />
            <div>
              <p className="font-bold">Seats locked and confirmed!</p>
              <p className="mt-0.5 text-sm">
                {confirmedBooking.tickets} ticket(s) booked for{' '}
                <strong>{formatCurrency(confirmedBooking.total_price)}</strong>.
              </p>
            </div>
          </div>

          <dl className="grid grid-cols-2 gap-3 rounded-2xl border border-[var(--color-border-subtle)] bg-white/80 p-4 text-sm">
            <div>
              <dt className="text-[var(--color-ink-muted)]">Event</dt>
              <dd className="mt-0.5 font-semibold">{event.name}</dd>
            </div>
            <div>
              <dt className="text-[var(--color-ink-muted)]">When</dt>
              <dd className="mt-0.5 font-semibold">{formatDateTimeFull(event.event_date)}</dd>
            </div>
            <div>
              <dt className="text-[var(--color-ink-muted)]">Tickets</dt>
              <dd className="mt-0.5 font-semibold">{confirmedBooking.tickets}</dd>
            </div>
            <div>
              <dt className="text-[var(--color-ink-muted)]">Total Paid</dt>
              <dd className="mt-0.5 font-bold text-[var(--color-accent-text)]">
                {formatCurrency(confirmedBooking.total_price)}
              </dd>
            </div>
          </dl>

          <div className="flex flex-col gap-2.5 sm:flex-row">
            <Link to="/bookings" onClick={onClose} className="btn-primary flex-1 rounded-xl">
              View My Bookings
            </Link>
            <button type="button" onClick={onClose} className="btn-secondary flex-1 rounded-xl">
              Done
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="rounded-2xl border border-[var(--color-border-subtle)] bg-white/80 p-4 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-[var(--color-ink-muted)]">Venue</span>
              <span className="font-semibold">{event.venue}</span>
            </div>
            <div className="mt-2 flex items-center justify-between">
              <span className="text-[var(--color-ink-muted)]">Date &amp; Time</span>
              <span className="font-semibold">{formatDateTimeFull(event.event_date)}</span>
            </div>
            <div className="mt-2 flex items-center justify-between">
              <span className="text-[var(--color-ink-muted)]">Available Seats</span>
              <span className="font-bold text-[var(--color-ink-primary)]">
                {event.seats_available} remaining
              </span>
            </div>
          </div>

          <div>
            <label
              htmlFor="ticket-qty"
              className="mb-2 block text-sm font-semibold text-[var(--color-ink-primary)]"
            >
              Number of Tickets
            </label>
            <div className="flex items-center gap-3">
              <button
                type="button"
                aria-label="Decrease tickets"
                disabled={tickets <= 1}
                onClick={() => setTickets((q) => Math.max(1, q - 1))}
                className="btn-secondary h-12 w-12 shrink-0 rounded-xl p-0"
              >
                <Minus className="h-4 w-4" aria-hidden="true" />
              </button>
              <input
                id="ticket-qty"
                type="number"
                min={1}
                max={maxSeats}
                step={1}
                value={tickets}
                onChange={(e) => {
                  const val = Math.floor(Number(e.target.value));
                  if (Number.isNaN(val)) return;
                  setTickets(Math.min(Math.max(1, val), maxSeats));
                }}
                className="input-fresh text-center font-bold"
              />
              <button
                type="button"
                aria-label="Increase tickets"
                disabled={tickets >= maxSeats}
                onClick={() => setTickets((q) => Math.min(maxSeats, q + 1))}
                className="btn-secondary h-12 w-12 shrink-0 rounded-xl p-0"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between rounded-2xl bg-[var(--color-accent-soft)] px-4 py-3.5">
            <div>
              <div className="text-xs font-medium text-[var(--color-ink-secondary)]">
                {tickets} × {formatCurrency(event.ticket_price)}
              </div>
              <div className="text-sm font-bold text-[var(--color-ink-primary)]">Total Price</div>
            </div>
            <div className="text-2xl font-extrabold text-[var(--color-accent-text)]">
              {formatCurrency(totalPrice)}
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-[var(--color-danger-border)] bg-[var(--color-danger-bg)] px-4 py-3 text-sm font-medium text-[var(--color-danger-ink)]"
            >
              {error}
            </div>
          )}

          <div className="flex gap-3">
            <button type="button" onClick={onClose} className="btn-secondary flex-1 rounded-xl">
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || event.seats_available <= 0}
              className="btn-primary flex-1 rounded-xl"
            >
              <Ticket className="h-4 w-4" aria-hidden="true" />
              {isSubmitting ? 'Confirming...' : `Confirm (${formatCurrency(totalPrice)})`}
            </button>
          </div>
        </form>
      )}
    </ModalDialog>
  );
}
