import { useState } from 'react';
import { EVENT_COVER_IMAGES } from '../data/coverImages';
import type { EventCategory } from '../types';

interface CoverImagePickerProps {
  value: string;
  onChange: (url: string) => void;
}

const FILTER_TABS: Array<{ id: 'all' | EventCategory; label: string }> = [
  { id: 'all', label: 'All (24)' },
  { id: 'concert', label: 'Music' },
  { id: 'sports', label: 'Sports' },
  { id: 'theatre', label: 'Theatre' },
  { id: 'conference', label: 'Conferences' },
];

export function CoverImagePicker({ value, onChange }: CoverImagePickerProps) {
  const [filter, setFilter] = useState<'all' | EventCategory>('all');
  const [showCustomUrl, setShowCustomUrl] = useState(false);

  const visibleImages =
    filter === 'all'
      ? EVENT_COVER_IMAGES
      : EVENT_COVER_IMAGES.filter((img) => img.category === filter);

  const selectedOption = EVENT_COVER_IMAGES.find((img) => img.url === value);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[13px] font-medium text-[var(--color-ink-secondary)]">
          Choose Cover Image ({EVENT_COVER_IMAGES.length} available)
        </span>
        <button
          type="button"
          onClick={() => setShowCustomUrl((prev) => !prev)}
          className="text-[13px] font-medium text-[var(--color-accent)] hover:underline underline-offset-2"
        >
          {showCustomUrl ? 'Hide custom URL' : 'Or enter custom URL'}
        </button>
      </div>

      {/* Selected Cover Preview */}
      {value && (
        <div className="flex items-center gap-3 rounded-[8px] border border-[var(--color-border)] bg-[var(--color-bg)] p-2.5">
          <img
            src={value}
            alt="Selected event cover preview"
            className="h-12 w-20 shrink-0 rounded-[6px] border border-[var(--color-border)] object-cover"
          />
          <div className="min-w-0 flex-1">
            <div className="text-[12px] font-semibold uppercase tracking-wider text-[var(--color-accent-eyebrow)]">
              Selected Cover
            </div>
            <div className="truncate text-[14px] text-[var(--color-ink)]">
              {selectedOption ? selectedOption.label : value}
            </div>
          </div>
        </div>
      )}

      {/* Optional Custom URL Override */}
      {showCustomUrl && (
        <div>
          <label htmlFor="evt-image" className="visually-hidden">
            Custom Cover Image URL
          </label>
          <input
            id="evt-image"
            type="text"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder="https://... or /images/covers/concert-01.jpg"
            className="input-editorial"
          />
        </div>
      )}

      {/* Category Filter Tabs */}
      <div
        role="tablist"
        aria-label="Filter cover photos by category"
        className="flex flex-wrap gap-1.5 border-b border-[var(--color-border)] pb-2"
      >
        {FILTER_TABS.map((tab) => {
          const active = filter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setFilter(tab.id)}
              className={`rounded-[6px] px-2.5 py-1 text-[13px] font-medium transition-colors ${
                active
                  ? 'bg-[var(--color-accent)] text-[var(--color-on-accent)] font-semibold'
                  : 'border border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-ink-secondary)] hover:text-[var(--color-ink)]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Scrollable Thumbnail Grid */}
      <div
        data-lenis-prevent
        className="grid max-h-[240px] grid-cols-2 gap-2.5 overflow-y-auto overscroll-contain rounded-[8px] border border-[var(--color-border)] bg-[var(--color-bg)] p-2.5 sm:grid-cols-3 md:grid-cols-4"
      >
        {visibleImages.map((img) => {
          const isSelected = value === img.url;
          return (
            <button
              key={img.id}
              type="button"
              aria-pressed={isSelected}
              aria-label={`Select cover: ${img.label}`}
              onClick={() => onChange(img.url)}
              className={`group relative overflow-hidden rounded-[6px] border text-left transition-colors ${
                isSelected
                  ? 'border-2 border-[var(--color-accent)]'
                  : 'border-[var(--color-border)] hover:border-[var(--color-border-strong)]'
              }`}
            >
              <img
                src={img.url}
                alt={img.label}
                loading="lazy"
                className="aspect-[16/10] w-full object-cover"
              />
              <div className="bg-[var(--color-surface)] px-2 py-1.5">
                <p className="truncate text-[11px] font-medium text-[var(--color-ink)]">
                  {img.label}
                </p>
              </div>
              {isSelected && (
                <span className="absolute top-1.5 right-1.5 rounded-[4px] bg-[var(--color-accent)] px-1.5 py-0.5 text-[10px] font-bold uppercase text-[var(--color-on-accent)]">
                  Active
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
