import { useRef, useState, type ChangeEvent } from 'react';
import { Loader2, Upload } from 'lucide-react';
import { EVENT_COVER_IMAGES } from '../data/coverImages';
import { uploadApi } from '../services/uploadApi';
import { getEventImageUrl } from '../utils/formatters';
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
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [filter, setFilter] = useState<'all' | EventCategory>('all');
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadedName, setUploadedName] = useState<string | null>(null);

  const visibleImages =
    filter === 'all'
      ? EVENT_COVER_IMAGES
      : EVENT_COVER_IMAGES.filter((img) => img.category === filter);

  const selectedOption = EVENT_COVER_IMAGES.find((img) => img.url === value);
  const isUploadedCover = Boolean(value && value.startsWith('/api/uploads/'));

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadError(null);
    setUploading(true);
    try {
      const uploaded = await uploadApi.uploadCoverImage(file);
      setUploadedName(file.name);
      onChange(uploaded.url);
    } catch (err: unknown) {
      const axiosMsg = (err as { response?: { data?: { message?: string } } })?.response?.data
        ?.message;
      const msg =
        axiosMsg || (err instanceof Error ? err.message : 'Failed to upload image');
      setUploadError(msg);
    } finally {
      setUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[13px] font-medium text-[var(--color-ink-secondary)]">
          Choose Cover Image ({EVENT_COVER_IMAGES.length} presets or upload)
        </span>
        <div>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            onChange={handleFileChange}
            className="hidden"
            aria-label="Upload cover image from device"
          />
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-[6px] border border-[var(--color-accent)] bg-[var(--color-surface)] px-3 py-1.5 text-[13px] font-semibold text-[var(--color-accent)] transition-colors hover:bg-[var(--color-accent)] hover:text-[var(--color-on-accent)] disabled:opacity-60"
          >
            {uploading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {uploading ? 'Uploading...' : 'Upload Image'}
          </button>
        </div>
      </div>

      {uploadError && (
        <div
          role="alert"
          className="rounded-[6px] border border-[var(--color-danger-border)] bg-[var(--color-danger-bg)] px-3 py-2 text-[13px] text-[var(--color-danger-ink)]"
        >
          {uploadError}
        </div>
      )}

      {/* Selected Cover Preview */}
      {value && (
        <div className="flex items-center gap-3 rounded-[8px] border border-[var(--color-border)] bg-[var(--color-bg)] p-2.5">
          <img
            src={getEventImageUrl(value, 'concert')}
            alt="Selected event cover preview"
            className="h-12 w-20 shrink-0 rounded-[6px] border border-[var(--color-border)] object-cover"
          />
          <div className="min-w-0 flex-1">
            <div className="text-[12px] font-semibold uppercase tracking-wider text-[var(--color-accent-eyebrow)]">
              {isUploadedCover ? 'Uploaded Cover' : 'Selected Cover'}
            </div>
            <div className="truncate text-[14px] text-[var(--color-ink)]">
              {selectedOption
                ? selectedOption.label
                : isUploadedCover
                  ? uploadedName || 'Uploaded image'
                  : value}
            </div>
          </div>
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
              onClick={() => {
                setUploadError(null);
                onChange(img.url);
              }}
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
