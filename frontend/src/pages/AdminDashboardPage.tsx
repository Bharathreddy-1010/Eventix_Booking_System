import { useCallback, useEffect, useState } from 'react';
import {
  Armchair,
  CalendarPlus,
  Edit3,
  IndianRupee,
  Plus,
  Ticket,
  Trash2,
  TrendingUp,
} from 'lucide-react';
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

  // Create / Edit event modal state
  const [eventModalOpen, setEventModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<EventItem | null>(null);
  const [formState, setFormState] = useState<EventPayload>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [savingEvent, setSavingEvent] = useState(false);

  // Add seats modal state
  const [seatsTarget, setSeatsTarget] = useState<EventItem | null>(null);
  const [seatsToAdd, setSeatsToAdd] = useState(25);
  const [addingSeats, setAddingSeats] = useState(false);

  // Delete modal state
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
      setNotice(`Added ${seatsToAdd} seats to "${updated.name}". Now ${updated.seats_available} available.`);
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
    <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold">Admin Command Center</h1>
          <p className="mt-1 text-sm text-[var(--color-ink-muted)]">
            Create events, manage inventory, and monitor live ticket sales.
          </p>
        </div>
        <button type="button" onClick={openCreateModal} className="btn-primary rounded-xl">
          <CalendarPlus className="h-4 w-4" aria-hidden="true" />
          Create Event
        </button>
      </div>

      {notice && (
        <div
          role="status"
          aria-live="polite"
          className="mb-6 rounded-2xl border border-[var(--color-success-border)] bg-[var(--color-success-bg)] px-5 py-3.5 text-sm font-medium text-[var(--color-success-ink)]"
        >
          {notice}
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

      {/* KPI Stat Cards */}
      {stats && (
        <div className="mb-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="glass-panel rounded-2xl p-5">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-[var(--color-ink-muted)]">
              <span>Total Events</span>
              <TrendingUp className="h-4 w-4 text-[var(--color-accent)]" aria-hidden="true" />
            </div>
            <div className="mt-2 text-3xl font-extrabold">{stats.total_events}</div>
            <div className="mt-1 text-xs text-[var(--color-ink-muted)]">
              {stats.upcoming_events} upcoming
            </div>
          </div>

          <div className="glass-panel rounded-2xl p-5">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-[var(--color-ink-muted)]">
              <span>Tickets Sold</span>
              <Ticket className="h-4 w-4 text-[var(--color-accent)]" aria-hidden="true" />
            </div>
            <div className="mt-2 text-3xl font-extrabold">{stats.tickets_sold}</div>
            <div className="mt-1 text-xs text-[var(--color-ink-muted)]">
              Across confirmed bookings
            </div>
          </div>

          <div className="glass-panel rounded-2xl p-5">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-[var(--color-ink-muted)]">
              <span>Confirmed / Cancelled</span>
              <Armchair className="h-4 w-4 text-[var(--color-ink-secondary)]" aria-hidden="true" />
            </div>
            <div className="mt-2 text-3xl font-extrabold">
              {stats.confirmed_bookings}{' '}
              <span className="text-lg font-semibold text-[var(--color-ink-muted)]">
                / {stats.cancelled_bookings}
              </span>
            </div>
            <div className="mt-1 text-xs text-[var(--color-ink-muted)]">Booking lifecycle</div>
          </div>

          <div className="glass-panel rounded-2xl p-5">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-[var(--color-ink-muted)]">
              <span>Total Revenue</span>
              <IndianRupee className="h-4 w-4 text-[var(--color-success-ink)]" aria-hidden="true" />
            </div>
            <div className="mt-2 text-3xl font-extrabold text-[var(--color-accent-text)]">
              {formatCurrency(stats.total_revenue)}
            </div>
            <div className="mt-1 text-xs text-[var(--color-ink-muted)]">Net active bookings</div>
          </div>
        </div>
      )}

      {/* Events Management Table */}
      <div className="fresh-card mb-10 overflow-hidden p-0">
        <div className="border-b border-[var(--color-border-subtle)] px-6 py-4">
          <h2 className="text-lg font-bold">All Events ({events.length})</h2>
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-[var(--color-ink-muted)]">
            Loading inventory...
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <caption className="visually-hidden">All managed events</caption>
              <thead className="bg-[var(--color-bg-canvas)] text-xs font-semibold uppercase tracking-wider text-[var(--color-ink-muted)]">
                <tr>
                  <th scope="col" className="px-6 py-3.5">Code &amp; Name</th>
                  <th scope="col" className="px-4 py-3.5">Category</th>
                  <th scope="col" className="px-4 py-3.5">Schedule</th>
                  <th scope="col" className="px-4 py-3.5">Price</th>
                  <th scope="col" className="px-4 py-3.5">Seats</th>
                  <th scope="col" className="px-6 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border-subtle)] bg-white">
                {events.map((evt) => {
                  const past = isPastEvent(evt.event_date);
                  return (
                    <tr key={evt.id} className="hover:bg-[var(--color-bg-canvas)]/60">
                      <td className="px-6 py-4">
                        <div className="font-bold text-[var(--color-ink-primary)]">{evt.name}</div>
                        <div className="mt-0.5 text-xs text-[var(--color-ink-muted)]">
                          {evt.event_code} • {evt.venue}
                        </div>
                      </td>
                      <td className="px-4 py-4">
                        <span className="rounded-full bg-[var(--color-bg-subtle)] px-2.5 py-1 text-xs font-semibold">
                          {CATEGORY_LABELS[evt.category]}
                        </span>
                      </td>
                      <td className="px-4 py-4 text-xs text-[var(--color-ink-secondary)]">
                        <div>{formatDateTimeFull(evt.event_date)}</div>
                        {past && (
                          <span className="mt-1 inline-block rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-amber-800">
                            Past
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-4 font-semibold">
                        {formatCurrency(evt.ticket_price)}
                      </td>
                      <td className="px-4 py-4">
                        <span className="font-bold">{evt.seats_available}</span>
                        <span className="text-xs text-[var(--color-ink-muted)]">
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
                            className="btn-secondary min-h-[34px] rounded-lg px-2.5 py-1 text-xs"
                          >
                            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                            Seats
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(evt)}
                            aria-label={`Edit ${evt.name}`}
                            className="btn-secondary min-h-[34px] rounded-lg px-2.5 py-1 text-xs"
                          >
                            <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(evt)}
                            aria-label={`Delete ${evt.name}`}
                            className="btn-secondary min-h-[34px] rounded-lg border-[var(--color-danger-border)] px-2.5 py-1 text-xs text-[var(--color-danger-ink)] hover:bg-[var(--color-danger-bg)]"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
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
      <div className="fresh-card overflow-hidden p-0">
        <div className="border-b border-[var(--color-border-subtle)] px-6 py-4">
          <h2 className="text-lg font-bold">Recent Bookings</h2>
        </div>

        {recentBookings.length === 0 ? (
          <div className="p-8 text-center text-sm text-[var(--color-ink-muted)]">
            No bookings recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <caption className="visually-hidden">Recent ticket bookings</caption>
              <thead className="bg-[var(--color-bg-canvas)] text-xs font-semibold uppercase tracking-wider text-[var(--color-ink-muted)]">
                <tr>
                  <th scope="col" className="px-6 py-3.5">Booking</th>
                  <th scope="col" className="px-4 py-3.5">Attendee</th>
                  <th scope="col" className="px-4 py-3.5">Event</th>
                  <th scope="col" className="px-4 py-3.5">Tickets</th>
                  <th scope="col" className="px-4 py-3.5">Total</th>
                  <th scope="col" className="px-6 py-3.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border-subtle)] bg-white">
                {recentBookings.map((b) => (
                  <tr key={b.id}>
                    <td className="px-6 py-3.5 font-semibold">#{b.id}</td>
                    <td className="px-4 py-3.5">
                      <div className="font-medium">{b.user_name}</div>
                      <div className="text-xs text-[var(--color-ink-muted)]">{b.user_email}</div>
                    </td>
                    <td className="px-4 py-3.5 font-medium">{b.event.name}</td>
                    <td className="px-4 py-3.5">{b.tickets}</td>
                    <td className="px-4 py-3.5 font-semibold">{formatCurrency(b.total_price)}</td>
                    <td className="px-6 py-3.5">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-bold uppercase ${
                          b.status === 'cancelled'
                            ? 'bg-[var(--color-danger-bg)] text-[var(--color-danger-ink)]'
                            : 'bg-[var(--color-success-bg)] text-[var(--color-success-ink)]'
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
        subtitle={editingEvent ? editingEvent.event_code : 'Add a new live event to Eventix'}
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleSaveEvent} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="evt-code" className="mb-1 block text-xs font-semibold">
                Event Code
              </label>
              <input
                id="evt-code"
                required
                value={formState.event_code}
                onChange={(e) => setFormState((s) => ({ ...s, event_code: e.target.value }))}
                placeholder="CON-2026-NEW"
                className="input-fresh"
              />
            </div>

            <div>
              <label htmlFor="evt-category" className="mb-1 block text-xs font-semibold">
                Category
              </label>
              <select
                id="evt-category"
                value={formState.category}
                onChange={(e) =>
                  setFormState((s) => ({ ...s, category: e.target.value as EventCategory }))
                }
                className="input-fresh"
              >
                <option value="concert">Concert</option>
                <option value="sports">Sports</option>
                <option value="theatre">Theatre</option>
                <option value="conference">Conference</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="evt-name" className="mb-1 block text-xs font-semibold">
              Event Name
            </label>
            <input
              id="evt-name"
              required
              value={formState.name}
              onChange={(e) => setFormState((s) => ({ ...s, name: e.target.value }))}
              placeholder="Symphony Under the Stars"
              className="input-fresh"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="evt-venue" className="mb-1 block text-xs font-semibold">
                Venue
              </label>
              <input
                id="evt-venue"
                required
                value={formState.venue}
                onChange={(e) => setFormState((s) => ({ ...s, venue: e.target.value }))}
                placeholder="Palace Grounds, Bengaluru"
                className="input-fresh"
              />
            </div>

            <div>
              <label htmlFor="evt-date" className="mb-1 block text-xs font-semibold">
                Date &amp; Time
              </label>
              <input
                id="evt-date"
                type="datetime-local"
                required
                value={formState.event_date}
                onChange={(e) => setFormState((s) => ({ ...s, event_date: e.target.value }))}
                className="input-fresh"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="evt-price" className="mb-1 block text-xs font-semibold">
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
                className="input-fresh"
              />
            </div>

            <div>
              <label htmlFor="evt-seats" className="mb-1 block text-xs font-semibold">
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
                className="input-fresh"
              />
            </div>
          </div>

          <div>
            <label htmlFor="evt-image" className="mb-1 block text-xs font-semibold">
              Cover Image URL (optional)
            </label>
            <input
              id="evt-image"
              type="url"
              value={formState.image_url || ''}
              onChange={(e) => setFormState((s) => ({ ...s, image_url: e.target.value }))}
              placeholder="https://images.unsplash.com/..."
              className="input-fresh"
            />
          </div>

          <div>
            <label htmlFor="evt-desc" className="mb-1 block text-xs font-semibold">
              Description
            </label>
            <textarea
              id="evt-desc"
              rows={3}
              value={formState.description || ''}
              onChange={(e) => setFormState((s) => ({ ...s, description: e.target.value }))}
              placeholder="Describe the event highlights..."
              className="input-fresh min-h-[88px]"
            />
          </div>

          {formError && (
            <div
              role="alert"
              className="rounded-xl border border-[var(--color-danger-border)] bg-[var(--color-danger-bg)] px-4 py-3 text-sm font-medium text-[var(--color-danger-ink)]"
            >
              {formError}
            </div>
          )}

          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={() => setEventModalOpen(false)}
              className="btn-secondary flex-1 rounded-xl"
            >
              Cancel
            </button>
            <button type="submit" disabled={savingEvent} className="btn-primary flex-1 rounded-xl">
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
        subtitle={seatsTarget ? `${seatsTarget.name} (${seatsTarget.seats_available} currently available)` : ''}
      >
        <form onSubmit={handleAddSeatsSubmit} className="space-y-4">
          <div>
            <label htmlFor="add-seats-count" className="mb-1.5 block text-sm font-semibold">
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
              className="input-fresh"
            />
          </div>
          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => setSeatsTarget(null)}
              className="btn-secondary flex-1 rounded-xl"
            >
              Cancel
            </button>
            <button type="submit" disabled={addingSeats} className="btn-primary flex-1 rounded-xl">
              {addingSeats ? 'Adding...' : 'Add Seats'}
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Delete Confirmation Modal */}
      <ModalDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete this event?"
        subtitle={deleteTarget?.name}
      >
        <p className="text-sm text-[var(--color-ink-secondary)]">
          Are you sure you want to permanently remove <strong>{deleteTarget?.name}</strong>? Events
          with existing bookings cannot be deleted to preserve attendee records.
        </p>
        <div className="mt-6 flex gap-3">
          <button
            type="button"
            autoFocus
            onClick={() => setDeleteTarget(null)}
            className="btn-secondary flex-1 rounded-xl"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={deleting}
            onClick={handleConfirmDelete}
            className="btn-primary flex-1 rounded-xl bg-[var(--color-danger-ink)] hover:bg-red-800"
          >
            {deleting ? 'Deleting...' : 'Delete Event'}
          </button>
        </div>
      </ModalDialog>
    </section>
  );
}
