import { useCallback, useEffect, useState } from 'react';
import { adminApi } from '../services/adminApi';
import { eventApi } from '../services/eventApi';
import { getErrorMessage } from '../services/api';
import { ModalDialog } from '../components/ModalDialog';
import type { AdminStats, BookingItem, EventCategory, EventItem, EventPayload } from '../types';
import {
  CATEGORY_LABELS,
  formatCurrency,
  formatDateTimeFull,
  isPastEvent,
} from '../utils/formatters';

function toLocalDateTimeInput(isoDate: string): string {
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

const EMPTY_FORM: EventPayload = {
  event_code: '',
  name: '',
  description: '',
  venue: '',
  category: 'concert',
  event_date: '',
  ticket_price: 999,
  seats_available: 100,
  image_url: '',
};

export function AdminDashboardPage() {
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [events, setEvents] = useState<EventItem[]>([]);
  const [recentBookings, setRecentBookings] = useState<BookingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [eventModalOpen, setEventModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<EventItem | null>(null);
  const [formState, setFormState] = useState<EventPayload>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [savingEvent, setSavingEvent] = useState(false);

  const [seatsTarget, setSeatsTarget] = useState<EventItem | null>(null);
  const [seatsToAdd, setSeatsToAdd] = useState(25);
  const [addingSeats, setAddingSeats] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<EventItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [statsRes, eventsRes, bookingsRes] = await Promise.all([
        adminApi.getStats(),
        adminApi.listAllEvents(),
        adminApi.getRecentBookings(15),
      ]);
      setStats(statsRes);
      setEvents(eventsRes);
      setRecentBookings(bookingsRes);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load admin dashboard'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const openCreateModal = () => {
    setEditingEvent(null);
    const defaultDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    setFormState({
      ...EMPTY_FORM,
      event_date: toLocalDateTimeInput(defaultDate.toISOString()),
    });
    setFormError(null);
    setEventModalOpen(true);
  };

  const openEditModal = (evt: EventItem) => {
    setEditingEvent(evt);
    setFormState({
      event_code: evt.event_code,
      name: evt.name,
      description: evt.description,
      venue: evt.venue,
      category: evt.category,
      event_date: toLocalDateTimeInput(evt.event_date),
      ticket_price: evt.ticket_price,
      seats_available: evt.seats_available,
      image_url: evt.image_url,
    });
    setFormError(null);
    setEventModalOpen(true);
  };

  const handleSaveEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSavingEvent(true);
    try {
      const payload: EventPayload = {
        ...formState,
        event_date: new Date(formState.event_date).toISOString(),
        ticket_price: Number(formState.ticket_price),
        seats_available: Number(formState.seats_available),
      };

      if (editingEvent) {
        await eventApi.update(editingEvent.id, payload);
        setNotice(`Updated "${payload.name}" successfully.`);
      } else {
        await eventApi.create(payload);
        setNotice(`Created event "${payload.name}" (${payload.event_code.toUpperCase()}).`);
      }

      setEventModalOpen(false);
      await loadDashboard();
    } catch (err) {
      setFormError(getErrorMessage(err, 'Could not save event'));
    } finally {
      setSavingEvent(false);
    }
  };

  const handleAddSeatsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!seatsTarget) return;
    setAddingSeats(true);
    setError(null);
    try {
      const updated = await eventApi.addSeats(seatsTarget.id, Number(seatsToAdd));
      setNotice(
        `Added ${seatsToAdd} seats to "${updated.name}". Now ${updated.seats_available} available.`
      );
      setSeatsTarget(null);
      await loadDashboard();
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to add seats'));
      setSeatsTarget(null);
    } finally {
      setAddingSeats(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setError(null);
    try {
      await eventApi.remove(deleteTarget.id);
      setNotice(`Deleted "${deleteTarget.name}".`);
      setDeleteTarget(null);
      await loadDashboard();
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to delete event'));
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-12">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4 border-b border-[var(--color-border)] pb-6">
        <div>
          <h1 className="text-[40px] font-bold uppercase tracking-tight">Box Office Admin</h1>
          <p className="mt-1 text-[16px] text-[var(--color-ink-secondary)]">
            Manage event listings, seat capacity, and booking activity.
          </p>
        </div>
        <button type="button" onClick={openCreateModal} className="btn-primary">
          Create Event
        </button>
      </div>

      {notice && (
        <div
          role="status"
          aria-live="polite"
          className="mb-6 rounded-[4px] border border-[var(--color-success-border)] px-4 py-3 text-[16px] font-medium text-[var(--color-success-ink)]"
        >
          {notice}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="mb-6 rounded-[4px] border border-[var(--color-danger-border)] px-4 py-3 text-[16px] font-medium text-[var(--color-danger-ink)]"
        >
          {error}
        </div>
      )}

      {/* Flat Bordered KPI Strip */}
      {stats && (
        <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="box-card p-4">
            <div className="text-[14px] font-medium uppercase tracking-wider text-[var(--color-ink-secondary)]">
              Total Events
            </div>
            <div
              className="mt-2 text-[40px] font-bold leading-none"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {stats.total_events}
            </div>
            <div className="mt-1 text-[14px] text-[var(--color-ink-secondary)]">
              {stats.upcoming_events} upcoming
            </div>
          </div>

          <div className="box-card p-4">
            <div className="text-[14px] font-medium uppercase tracking-wider text-[var(--color-ink-secondary)]">
              Tickets Sold
            </div>
            <div
              className="mt-2 text-[40px] font-bold leading-none"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {stats.tickets_sold}
            </div>
            <div className="mt-1 text-[14px] text-[var(--color-ink-secondary)]">
              Confirmed bookings
            </div>
          </div>

          <div className="box-card p-4">
            <div className="text-[14px] font-medium uppercase tracking-wider text-[var(--color-ink-secondary)]">
              Confirmed / Cancelled
            </div>
            <div
              className="mt-2 text-[40px] font-bold leading-none"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {stats.confirmed_bookings} / {stats.cancelled_bookings}
            </div>
            <div className="mt-1 text-[14px] text-[var(--color-ink-secondary)]">
              Booking lifecycle
            </div>
          </div>

          <div className="box-card p-4">
            <div className="text-[14px] font-medium uppercase tracking-wider text-[var(--color-ink-secondary)]">
              Total Revenue
            </div>
            <div
              className="mt-2 text-[40px] font-bold leading-none"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {formatCurrency(stats.total_revenue)}
            </div>
            <div className="mt-1 text-[14px] text-[var(--color-ink-secondary)]">
              Net active sales
            </div>
          </div>
        </div>
      )}

      {/* Events Management Table */}
      <div className="box-card mb-8 overflow-hidden">
        <div className="border-b border-[var(--color-border)] px-6 py-4">
          <h2 className="text-[24px] font-bold uppercase tracking-tight">
            All Events ({events.length})
          </h2>
        </div>

        {loading ? (
          <div className="p-8 text-center text-[16px] text-[var(--color-ink-secondary)]">
            Loading inventory...
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-[16px]">
              <caption className="visually-hidden">All managed events</caption>
              <thead className="border-b border-[var(--color-border)] bg-[var(--color-surface-muted)] text-[14px] font-semibold uppercase tracking-wider text-[var(--color-ink-secondary)]">
                <tr>
                  <th scope="col" className="px-6 py-3">
                    Code &amp; Name
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Category
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Schedule
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Price
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Seats
                  </th>
                  <th scope="col" className="px-6 py-3 text-right">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)] bg-[var(--color-bg)]">
                {events.map((evt) => {
                  const past = isPastEvent(evt.event_date);
                  return (
                    <tr key={evt.id}>
                      <td className="px-6 py-4">
                        <div className="font-semibold text-[var(--color-ink)]">{evt.name}</div>
                        <div className="mt-0.5 text-[14px] text-[var(--color-ink-secondary)]">
                          {evt.event_code} · {evt.venue}
                        </div>
                      </td>
                      <td className="px-4 py-4 text-[var(--color-ink-secondary)]">
                        {CATEGORY_LABELS[evt.category]}
                      </td>
                      <td className="px-4 py-4 text-[14px] text-[var(--color-ink-secondary)]">
                        <div>{formatDateTimeFull(evt.event_date)}</div>
                        {past && (
                          <span className="mt-0.5 inline-block font-semibold uppercase text-[var(--color-accent)]">
                            Past
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-4 font-semibold">{formatCurrency(evt.ticket_price)}</td>
                      <td className="px-4 py-4">
                        <span className="font-semibold">{evt.seats_available}</span>
                        <span className="text-[14px] text-[var(--color-ink-secondary)]">
                          {' '}
                          / {evt.total_seats}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setSeatsTarget(evt);
                              setSeatsToAdd(25);
                            }}
                            aria-label={`Add seats to ${evt.name}`}
                            className="btn-secondary min-h-[36px] px-3 py-1 text-[14px]"
                          >
                            + Seats
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(evt)}
                            aria-label={`Edit ${evt.name}`}
                            className="btn-secondary min-h-[36px] px-3 py-1 text-[14px]"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(evt)}
                            aria-label={`Delete ${evt.name}`}
                            className="btn-secondary min-h-[36px] border-[var(--color-danger-border)] px-3 py-1 text-[14px] text-[var(--color-danger-ink)] hover:border-[var(--color-danger-ink)]"
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Recent Bookings */}
      <div className="box-card overflow-hidden">
        <div className="border-b border-[var(--color-border)] px-6 py-4">
          <h2 className="text-[24px] font-bold uppercase tracking-tight">Recent Bookings</h2>
        </div>

        {recentBookings.length === 0 ? (
          <div className="p-8 text-center text-[16px] text-[var(--color-ink-secondary)]">
            No bookings recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-[16px]">
              <caption className="visually-hidden">Recent ticket bookings</caption>
              <thead className="border-b border-[var(--color-border)] bg-[var(--color-surface-muted)] text-[14px] font-semibold uppercase tracking-wider text-[var(--color-ink-secondary)]">
                <tr>
                  <th scope="col" className="px-6 py-3">
                    Booking
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Attendee
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Event
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Tickets
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Total
                  </th>
                  <th scope="col" className="px-6 py-3">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)] bg-[var(--color-bg)]">
                {recentBookings.map((b) => (
                  <tr key={b.id}>
                    <td className="px-6 py-3 font-semibold">#{b.id}</td>
                    <td className="px-4 py-3">
                      <div className="font-medium">{b.user_name}</div>
                      <div className="text-[14px] text-[var(--color-ink-secondary)]">
                        {b.user_email}
                      </div>
                    </td>
                    <td className="px-4 py-3 font-medium">{b.event.name}</td>
                    <td className="px-4 py-3">{b.tickets}</td>
                    <td className="px-4 py-3 font-semibold">{formatCurrency(b.total_price)}</td>
                    <td className="px-6 py-3">
                      <span
                        className={`text-[14px] font-semibold uppercase ${
                          b.status === 'cancelled'
                            ? 'text-[var(--color-danger-ink)]'
                            : 'text-[var(--color-success-ink)]'
                        }`}
                      >
                        {b.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create / Edit Event Modal */}
      <ModalDialog
        open={eventModalOpen}
        onClose={() => setEventModalOpen(false)}
        title={editingEvent ? 'Edit Event' : 'Create New Event'}
        subtitle={editingEvent ? editingEvent.event_code : 'Add a new listing to Eventix'}
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleSaveEvent} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="evt-code" className="mb-1 block text-[14px] font-medium">
                Event Code
              </label>
              <input
                id="evt-code"
                required
                value={formState.event_code}
                onChange={(e) => setFormState((s) => ({ ...s, event_code: e.target.value }))}
                placeholder="CON-2026-NEW"
                className="input-editorial"
              />
            </div>

            <div>
              <label htmlFor="evt-category" className="mb-1 block text-[14px] font-medium">
                Category
              </label>
              <select
                id="evt-category"
                value={formState.category}
                onChange={(e) =>
                  setFormState((s) => ({ ...s, category: e.target.value as EventCategory }))
                }
                className="input-editorial"
              >
                <option value="concert">Music</option>
                <option value="sports">Sports</option>
                <option value="theatre">Theatre</option>
                <option value="conference">Conferences</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="evt-name" className="mb-1 block text-[14px] font-medium">
              Event Name
            </label>
            <input
              id="evt-name"
              required
              value={formState.name}
              onChange={(e) => setFormState((s) => ({ ...s, name: e.target.value }))}
              placeholder="Symphony Under the Stars"
              className="input-editorial"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="evt-venue" className="mb-1 block text-[14px] font-medium">
                Venue
              </label>
              <input
                id="evt-venue"
                required
                value={formState.venue}
                onChange={(e) => setFormState((s) => ({ ...s, venue: e.target.value }))}
                placeholder="Palace Grounds, Bengaluru"
                className="input-editorial"
              />
            </div>

            <div>
              <label htmlFor="evt-date" className="mb-1 block text-[14px] font-medium">
                Date &amp; Time
              </label>
              <input
                id="evt-date"
                type="datetime-local"
                required
                value={formState.event_date}
                onChange={(e) => setFormState((s) => ({ ...s, event_date: e.target.value }))}
                className="input-editorial"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="evt-price" className="mb-1 block text-[14px] font-medium">
                Ticket Price (₹)
              </label>
              <input
                id="evt-price"
                type="number"
                min={0}
                step="0.01"
                required
                value={formState.ticket_price}
                onChange={(e) =>
                  setFormState((s) => ({ ...s, ticket_price: Number(e.target.value) }))
                }
                className="input-editorial"
              />
            </div>

            <div>
              <label htmlFor="evt-seats" className="mb-1 block text-[14px] font-medium">
                Seats Available
              </label>
              <input
                id="evt-seats"
                type="number"
                min={0}
                step={1}
                required
                value={formState.seats_available}
                onChange={(e) =>
                  setFormState((s) => ({ ...s, seats_available: Number(e.target.value) }))
                }
                className="input-editorial"
              />
            </div>
          </div>

          <div>
            <label htmlFor="evt-image" className="mb-1 block text-[14px] font-medium">
              Cover Image URL (optional)
            </label>
            <input
              id="evt-image"
              type="url"
              value={formState.image_url || ''}
              onChange={(e) => setFormState((s) => ({ ...s, image_url: e.target.value }))}
              placeholder="https://images.unsplash.com/..."
              className="input-editorial"
            />
          </div>

          <div>
            <label htmlFor="evt-desc" className="mb-1 block text-[14px] font-medium">
              Description
            </label>
            <textarea
              id="evt-desc"
              rows={3}
              value={formState.description || ''}
              onChange={(e) => setFormState((s) => ({ ...s, description: e.target.value }))}
              placeholder="Describe the event highlights..."
              className="input-editorial min-h-[88px]"
            />
          </div>

          {formError && (
            <div
              role="alert"
              className="rounded-[4px] border border-[var(--color-danger-border)] px-4 py-3 text-[16px] font-medium text-[var(--color-danger-ink)]"
            >
              {formError}
            </div>
          )}

          <div className="flex gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEventModalOpen(false)}
              className="btn-secondary flex-1"
            >
              Cancel
            </button>
            <button type="submit" disabled={savingEvent} className="btn-primary flex-1">
              {savingEvent ? 'Saving...' : editingEvent ? 'Save Changes' : 'Create Event'}
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Add Seats Modal */}
      <ModalDialog
        open={Boolean(seatsTarget)}
        onClose={() => setSeatsTarget(null)}
        title="Add Seats"
        subtitle={
          seatsTarget
            ? `${seatsTarget.name} (${seatsTarget.seats_available} currently available)`
            : ''
        }
      >
        <form onSubmit={handleAddSeatsSubmit} className="space-y-4">
          <div>
            <label htmlFor="add-seats-count" className="mb-1.5 block text-[16px] font-medium">
              Additional Seats to Release
            </label>
            <input
              id="add-seats-count"
              type="number"
              min={1}
              step={1}
              required
              autoFocus
              value={seatsToAdd}
              onChange={(e) => setSeatsToAdd(Number(e.target.value))}
              className="input-editorial"
            />
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setSeatsTarget(null)}
              className="btn-secondary flex-1"
            >
              Cancel
            </button>
            <button type="submit" disabled={addingSeats} className="btn-primary flex-1">
              {addingSeats ? 'Adding...' : 'Add Seats'}
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Delete Confirmation Modal */}
      <ModalDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete This Event?"
        subtitle={deleteTarget?.name}
      >
        <p className="text-[16px] text-[var(--color-ink-secondary)]">
          Are you sure you want to permanently remove{' '}
          <strong className="text-[var(--color-ink)]">{deleteTarget?.name}</strong>? Events with
          existing bookings cannot be deleted to preserve attendee records.
        </p>
        <div className="mt-6 flex gap-2">
          <button
            type="button"
            autoFocus
            onClick={() => setDeleteTarget(null)}
            className="btn-secondary flex-1"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={deleting}
            onClick={handleConfirmDelete}
            className="btn-primary flex-1"
          >
            {deleting ? 'Deleting...' : 'Delete Event'}
          </button>
        </div>
      </ModalDialog>
    </section>
  );
}
