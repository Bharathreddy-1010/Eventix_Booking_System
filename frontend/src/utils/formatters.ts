import type { EventCategory } from '../types';

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: amount % 1 === 0 ? 0 : 2,
  }).format(amount);
}

export function formatEventDate(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return isoDate;
  return new Intl.DateTimeFormat('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export function formatEventMonth(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-IN', {
    month: 'short',
  })
    .format(date)
    .toUpperCase();
}

export function formatEventDay(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
  }).format(date);
}

export function formatEventTime(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(date);
}

export function formatDateTimeFull(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return isoDate;
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(date);
}

export function isPastEvent(isoDate: string): boolean {
  const ts = new Date(isoDate).getTime();
  return Number.isNaN(ts) || ts <= Date.now();
}

export const CATEGORY_LABELS: Record<EventCategory, string> = {
  concert: 'Music',
  sports: 'Sports',
  theatre: 'Theatre',
  conference: 'Conferences',
};

const FALLBACK_IMAGES: Record<EventCategory, string> = {
  concert: '/images/covers/concert-01.jpg',
  sports: '/images/covers/sports-01.jpg',
  theatre: '/images/covers/theatre-01.jpg',
  conference: '/images/covers/conference-01.jpg',
};

export function getEventImageUrl(imageUrl: string, category: EventCategory): string {
  const trimmed = imageUrl?.trim();
  if (trimmed) {
    const apiBase = import.meta.env.VITE_API_BASE_URL || '/api';
    if (trimmed.startsWith('/api/') && /^https?:\/\//i.test(apiBase)) {
      try {
        return `${new URL(apiBase).origin}${trimmed}`;
      } catch {
        return trimmed;
      }
    }
    return trimmed;
  }
  return FALLBACK_IMAGES[category] || FALLBACK_IMAGES.concert;
}
