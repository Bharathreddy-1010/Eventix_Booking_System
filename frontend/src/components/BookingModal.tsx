import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Minus, Plus } from 'lucide-react';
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
      title={confirmedBooking ? 'Booking Confirmed' : 'Reserve Tickets'}
      subtitle={confirmedBooking ? `Reference #${confirmedBooking.id}` : event.name}
    >
      {confirmedBooking ? (
        <div className="space-y-4">
          <div className="rounded-[8px] border border-[var(--color-success-border)] bg-[var(--color-success-bg)] p-4 text-[15px] text-[var(--color-success-ink)]">
            <p className="font-semibold">Tickets confirmed.</p>
            <p className="mt-1 text-[var(--color-ink)]">
              {confirmedBooking.tickets} ticket(s) reserved for{' '}
              <strong>{formatCurrency(confirmedBooking.total_price)}</strong>.
            </p>
          </div>

          <dl className="grid grid-cols-2 gap-4 rounded-[8px] border border-[var(--color-border)] bg-[var(--color-bg)] p-4 text-[15px]">
            <div>
              <dt className="text-[13px] text-[var(--color-ink-secondary)]">Event</dt>
              <dd className="mt-1 font-medium">{event.name}</dd>
            </div>
            <div>
              <dt className="text-[13px] text-[var(--color-ink-secondary)]">Date &amp; Time</dt>
              <dd className="mt-1 font-medium">{formatDateTimeFull(event.event_date)}</dd>
            </div>
            <div>
              <dt className="text-[13px] text-[var(--color-ink-secondary)]">Quantity</dt>
              <dd className="mt-1 font-medium">{confirmedBooking.tickets}</dd>
            </div>
            <div>
              <dt className="text-[13px] text-[var(--color-ink-secondary)]">Total Paid</dt>
              <dd className="mt-1 font-semibold text-[var(--color-accent)]">
                {formatCurrency(confirmedBooking.total_price)}
              </dd>
            </div>
          </dl>

          <div className="flex flex-col gap-2 sm:flex-row">
            <Link to="/bookings" onClick={onClose} className="btn-primary flex-1">
              View My Bookings →
            </Link>
            <button type="button" onClick={onClose} className="btn-secondary flex-1">
              Done
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2 rounded-[8px] border border-[var(--color-border)] bg-[var(--color-bg)] p-4 text-[15px]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[var(--color-ink-secondary)]">Venue</span>
              <span className="text-right font-medium">{event.venue}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[var(--color-ink-secondary)]">Date &amp; Time</span>
              <span className="text-right font-medium">{formatDateTimeFull(event.event_date)}</span>
            </div>
            {event.seats_available < 100 && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-[var(--color-ink-secondary)]">Availability</span>
                <span className="font-semibold text-[var(--color-accent)]">
                  {event.seats_available} seats left
                </span>
              </div>
            )}
          </div>

          <div>
            <label
              htmlFor="ticket-qty"
              className="mb-2 block text-[15px] font-medium text-[var(--color-ink)]"
            >
              Number of Tickets
            </label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label="Decrease tickets"
                disabled={tickets <= 1}
                onClick={() => setTickets((q) => Math.max(1, q - 1))}
                className="btn-secondary h-11 w-11 shrink-0 border-[var(--color-border-strong)] p-0"
              >
                <Minus className="h-4 w-4 shrink-0" strokeWidth={2.25} aria-hidden="true" />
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
                className="input-editorial text-center font-semibold"
              />
              <button
                type="button"
                aria-label="Increase tickets"
                disabled={tickets >= maxSeats}
                onClick={() => setTickets((q) => Math.min(maxSeats, q + 1))}
                className="btn-secondary h-11 w-11 shrink-0 border-[var(--color-border-strong)] p-0"
              >
                <Plus className="h-4 w-4 shrink-0" strokeWidth={2.25} aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between rounded-[8px] border border-[var(--color-border)] bg-[var(--color-bg)] px-4 py-3">
            <div>
              <div className="text-[13px] text-[var(--color-ink-secondary)]">
                {tickets} × {formatCurrency(event.ticket_price)}
              </div>
              <div className="text-[15px] font-medium">Total</div>
            </div>
            <div
              className="text-[30px] font-medium text-[var(--color-accent)]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {formatCurrency(totalPrice)}
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-[8px] border border-[var(--color-danger-border)] bg-[var(--color-danger-bg)] px-4 py-3 text-[15px] font-medium text-[var(--color-danger-ink)]"
            >
              {error}
            </div>
          )}

          <div className="flex gap-2">
            <button type="button" onClick={onClose} className="btn-secondary flex-1">
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || event.seats_available <= 0}
              className="btn-primary flex-1"
            >
              {isSubmitting ? 'Confirming...' : `Confirm (${formatCurrency(totalPrice)})`}
            </button>
          </div>
        </form>
      )}
    </ModalDialog>
  );
}
