import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight, Clock, X } from 'lucide-react';

interface DateTimePickerFieldProps {
  id: string;
  label: string;
  value: string; // YYYY-MM-DDTHH:mm (local wall clock)
  onChange: (nextLocalDateTime: string) => void;
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function parseLocalDateTime(value: string): {
  year: number;
  month: number; // 0-11
  day: number;
  hour12: number; // 1-12
  minute: number; // 0-59
  period: 'AM' | 'PM';
} {
  const match = value?.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  const base = match
    ? new Date(
        Number(match[1]),
        Number(match[2]) - 1,
        Number(match[3]),
        Number(match[4]),
        Number(match[5])
      )
    : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

  const hours24 = base.getHours();
  const period: 'AM' | 'PM' = hours24 >= 12 ? 'PM' : 'AM';
  const hour12 = hours24 % 12 === 0 ? 12 : hours24 % 12;

  return {
    year: base.getFullYear(),
    month: base.getMonth(),
    day: base.getDate(),
    hour12,
    minute: base.getMinutes(),
    period,
  };
}

function formatLocalDateTimeValue({
  year,
  month,
  day,
  hour12,
  minute,
  period,
}: {
  year: number;
  month: number;
  day: number;
  hour12: number;
  minute: number;
  period: 'AM' | 'PM';
}): string {
  let hours24 = hour12 % 12;
  if (period === 'PM') {
    hours24 += 12;
  }
  return `${year}-${pad2(month + 1)}-${pad2(day)}T${pad2(hours24)}:${pad2(minute)}`;
}

function formatDisplayLabel(value: string): string {
  const parsed = parseLocalDateTime(value);
  if (!value) return 'Select date & time';
  return `${pad2(parsed.day)} ${MONTH_NAMES[parsed.month].slice(0, 3)} ${parsed.year}, ${pad2(
    parsed.hour12
  )}:${pad2(parsed.minute)} ${parsed.period}`;
}

export function DateTimePickerField({ id, label, value, onChange }: DateTimePickerFieldProps) {
  const [open, setOpen] = useState(false);
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();

  const initial = useMemo(() => parseLocalDateTime(value), [value]);
  const [viewYear, setViewYear] = useState(initial.year);
  const [viewMonth, setViewMonth] = useState(initial.month);
  const [selYear, setSelYear] = useState(initial.year);
  const [selMonth, setSelMonth] = useState(initial.month);
  const [selDay, setSelDay] = useState(initial.day);
  const [hour12, setHour12] = useState(initial.hour12);
  const [minute, setMinute] = useState(initial.minute);
  const [period, setPeriod] = useState<'AM' | 'PM'>(initial.period);

  const openPicker = () => {
    const current = parseLocalDateTime(value);
    setViewYear(current.year);
    setViewMonth(current.month);
    setSelYear(current.year);
    setSelMonth(current.month);
    setSelDay(current.day);
    setHour12(current.hour12);
    setMinute(current.minute);
    setPeriod(current.period);
    setOpen(true);
  };

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => setOpen(false);
    let pressedOutside = false;
    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      );
    };
    const handlePointerDown = (e: PointerEvent) => {
      e.stopPropagation();
      if (!('closedBy' in HTMLDialogElement.prototype)) {
        pressedOutside = isOutside(e);
      }
    };
    const handlePointerUp = (e: PointerEvent) => {
      e.stopPropagation();
      if (!('closedBy' in HTMLDialogElement.prototype) && pressedOutside && isOutside(e)) {
        dialog.close();
      }
      pressedOutside = false;
    };

    dialog.addEventListener('close', handleClose);
    dialog.addEventListener('pointerdown', handlePointerDown);
    dialog.addEventListener('pointerup', handlePointerUp);

    return () => {
      dialog.removeEventListener('close', handleClose);
      dialog.removeEventListener('pointerdown', handlePointerDown);
      dialog.removeEventListener('pointerup', handlePointerUp);
    };
  }, []);

  const calendarCells = useMemo(() => {
    const firstWeekday = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells: Array<number | null> = [];
    for (let i = 0; i < firstWeekday; i += 1) {
      cells.push(null);
    }
    for (let d = 1; d <= daysInMonth; d += 1) {
      cells.push(d);
    }
    return cells;
  }, [viewYear, viewMonth]);

  const now = new Date();
  const currentYear = now.getFullYear();
  const yearOptions = Array.from({ length: 8 }, (_, idx) => currentYear - 1 + idx);
  if (!yearOptions.includes(viewYear)) {
    yearOptions.push(viewYear);
    yearOptions.sort((a, b) => a - b);
  }

  const shiftMonth = (delta: number) => {
    const d = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(d.getFullYear());
    setViewMonth(d.getMonth());
  };

  const handleSelectDay = (day: number) => {
    setSelYear(viewYear);
    setSelMonth(viewMonth);
    setSelDay(day);
  };

  const handleSetToday = () => {
    const today = new Date();
    setViewYear(today.getFullYear());
    setViewMonth(today.getMonth());
    setSelYear(today.getFullYear());
    setSelMonth(today.getMonth());
    setSelDay(today.getDate());
  };

  const handleApply = () => {
    onChange(
      formatLocalDateTimeValue({
        year: selYear,
        month: selMonth,
        day: selDay,
        hour12,
        minute,
        period,
      })
    );
    setOpen(false);
  };

  return (
    <div>
      <label
        htmlFor={id}
        className="mb-1.5 block text-[13px] font-medium text-[var(--color-ink-secondary)]"
      >
        {label}
      </label>

      <button
        id={id}
        type="button"
        onClick={openPicker}
        aria-haspopup="dialog"
        aria-expanded={open}
        className="input-editorial flex items-center justify-between gap-2 text-left"
      >
        <span className={value ? 'text-[var(--color-ink)]' : 'text-[var(--color-ink-muted)]'}>
          {formatDisplayLabel(value)}
        </span>
        <Calendar className="h-4 w-4 shrink-0 text-[var(--color-accent)]" aria-hidden="true" />
      </button>

      <dialog
        ref={dialogRef}
        data-lenis-prevent
        aria-labelledby={titleId}
        onPointerDown={(e) => e.stopPropagation()}
        onPointerUp={(e) => e.stopPropagation()}
        style={{ colorScheme: 'dark' }}
        {...({ closedby: 'any' } as Record<string, string>)}
        className="m-auto w-[calc(100%-2rem)] max-w-sm overflow-y-auto overscroll-contain rounded-[12px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] p-0 text-[var(--color-ink)] shadow-2xl backdrop:bg-black/75"
      >
        <div className="p-5">
          <div className="mb-4 flex items-center justify-between border-b border-[var(--color-border)] pb-3">
            <div>
              <h2 id={titleId} className="text-[20px] font-medium tracking-tight">
                Select Date &amp; Time
              </h2>
              <p className="text-[12px] text-[var(--color-ink-secondary)]">
                Choose schedule from calendar and clock
              </p>
            </div>
            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              aria-label="Close date and time picker"
              className="inline-flex h-8 w-8 items-center justify-center rounded-[6px] border border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-[var(--color-ink)] hover:border-[var(--color-border-strong)]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {/* Month & Year Navigation */}
          <div className="mb-3 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              aria-label="Previous month"
              className="inline-flex h-9 w-9 items-center justify-center rounded-[6px] border border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-ink)] hover:border-[var(--color-border-strong)]"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>

            <div className="flex items-center gap-1.5">
              <select
                aria-label="Select month"
                value={viewMonth}
                onChange={(e) => setViewMonth(Number(e.target.value))}
                className="rounded-[6px] border border-[var(--color-border)] bg-[var(--color-bg)] px-2.5 py-1.5 text-[14px] font-medium text-[var(--color-ink)] focus:border-[var(--color-accent)] focus:outline-none"
              >
                {MONTH_NAMES.map((mName, idx) => (
                  <option key={mName} value={idx}>
                    {mName}
                  </option>
                ))}
              </select>

              <select
                aria-label="Select year"
                value={viewYear}
                onChange={(e) => setViewYear(Number(e.target.value))}
                className="rounded-[6px] border border-[var(--color-border)] bg-[var(--color-bg)] px-2.5 py-1.5 text-[14px] font-medium text-[var(--color-ink)] focus:border-[var(--color-accent)] focus:outline-none"
              >
                {yearOptions.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => shiftMonth(1)}
              aria-label="Next month"
              className="inline-flex h-9 w-9 items-center justify-center rounded-[6px] border border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-ink)] hover:border-[var(--color-border-strong)]"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {/* Weekday Headers */}
          <div className="mb-1 grid grid-cols-7 text-center text-[11px] font-semibold uppercase tracking-wider text-[var(--color-ink-muted)]">
            {WEEKDAYS.map((wd) => (
              <div key={wd} className="py-1">
                {wd}
              </div>
            ))}
          </div>

          {/* Calendar Grid */}
          <div className="grid grid-cols-7 gap-1">
            {calendarCells.map((day, idx) => {
              if (day === null) {
                return <div key={`empty-${idx}`} className="h-9" />;
              }

              const isSelected =
                selYear === viewYear && selMonth === viewMonth && selDay === day;
              const isToday =
                now.getFullYear() === viewYear &&
                now.getMonth() === viewMonth &&
                now.getDate() === day;

              return (
                <button
                  key={`${viewYear}-${viewMonth}-${day}`}
                  type="button"
                  onClick={() => handleSelectDay(day)}
                  aria-label={`${day} ${MONTH_NAMES[viewMonth]} ${viewYear}`}
                  aria-pressed={isSelected}
                  className={`flex h-9 items-center justify-center rounded-[6px] text-[13px] font-medium transition-colors ${
                    isSelected
                      ? 'bg-[var(--color-accent)] font-semibold text-[var(--color-on-accent)]'
                      : isToday
                        ? 'border border-[var(--color-accent)] text-[var(--color-ink)] hover:bg-[var(--color-surface-elevated)]'
                        : 'text-[var(--color-ink)] hover:bg-[var(--color-surface-elevated)]'
                  }`}
                >
                  {day}
                </button>
              );
            })}
          </div>

          {/* Google Forms-style Clock Row */}
          <div className="mt-4 rounded-[8px] border border-[var(--color-border)] bg-[var(--color-bg)] p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-wider text-[var(--color-ink-secondary)]">
                <Clock className="h-3.5 w-3.5 text-[var(--color-accent)]" aria-hidden="true" />
                Time
              </span>
              <button
                type="button"
                onClick={handleSetToday}
                className="text-[12px] font-medium text-[var(--color-accent)] hover:underline"
              >
                Jump to Today
              </button>
            </div>

            <div className="flex items-center gap-2">
              <select
                aria-label="Hour"
                value={hour12}
                onChange={(e) => setHour12(Number(e.target.value))}
                className="flex-1 rounded-[6px] border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 py-2 text-[14px] font-medium text-[var(--color-ink)] focus:border-[var(--color-accent)] focus:outline-none"
              >
                {Array.from({ length: 12 }, (_, idx) => idx + 1).map((h) => (
                  <option key={h} value={h}>
                    {pad2(h)}
                  </option>
                ))}
              </select>

              <span className="text-base font-semibold text-[var(--color-ink-secondary)]">:</span>

              <select
                aria-label="Minute"
                value={minute}
                onChange={(e) => setMinute(Number(e.target.value))}
                className="flex-1 rounded-[6px] border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 py-2 text-[14px] font-medium text-[var(--color-ink)] focus:border-[var(--color-accent)] focus:outline-none"
              >
                {Array.from({ length: 60 }, (_, idx) => idx).map((m) => (
                  <option key={m} value={m}>
                    {pad2(m)}
                  </option>
                ))}
              </select>

              <div className="grid grid-cols-2 overflow-hidden rounded-[6px] border border-[var(--color-border)]">
                {(['AM', 'PM'] as const).map((meridiem) => {
                  const active = period === meridiem;
                  return (
                    <button
                      key={meridiem}
                      type="button"
                      onClick={() => setPeriod(meridiem)}
                      aria-pressed={active}
                      className={`px-2.5 py-2 text-[12px] font-semibold transition-colors ${
                        active
                          ? 'bg-[var(--color-accent)] text-[var(--color-on-accent)]'
                          : 'bg-[var(--color-surface)] text-[var(--color-ink-secondary)] hover:text-[var(--color-ink)]'
                      }`}
                    >
                      {meridiem}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="mt-4 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="btn-secondary min-h-[38px] px-4 py-1.5 text-[14px]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleApply}
              className="btn-primary min-h-[38px] px-4 py-1.5 text-[14px]"
            >
              Set Date &amp; Time
            </button>
          </div>
        </div>
      </dialog>
    </div>
  );
}
