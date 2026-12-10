import { Drama, Music, Trophy, Users } from 'lucide-react';
import type { EventCategory } from '../types';

interface CategoryItem {
  id: EventCategory;
  label: string;
  subtitle: string;
  icon: typeof Music;
}

const CATEGORIES: CategoryItem[] = [
  { id: 'concert', label: 'Music', subtitle: 'Live Concerts & Festivals', icon: Music },
  { id: 'sports', label: 'Sports', subtitle: 'Stadium Matches & Derbies', icon: Trophy },
  { id: 'theatre', label: 'Theatre', subtitle: 'Drama, Stage & Classics', icon: Drama },
  { id: 'conference', label: 'Conferences', subtitle: 'Tech, Design & Summits', icon: Users },
];

interface CategoryStripProps {
  activeCategory: string;
  onSelectCategory: (category: string) => void;
}

export function CategoryStrip({ activeCategory, onSelectCategory }: CategoryStripProps) {
  return (
    <section aria-labelledby="popular-categories-heading" className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="mb-5 flex items-center justify-between">
        <div>
          <h2
            id="popular-categories-heading"
            className="text-xl font-bold tracking-tight sm:text-2xl"
          >
            Popular Categories
          </h2>
          <p className="mt-0.5 text-sm text-[var(--color-ink-muted)]">
            Jump straight into your favourite live experiences
          </p>
        </div>

        {activeCategory !== 'all' && (
          <button
            type="button"
            onClick={() => onSelectCategory('all')}
            className="text-sm font-semibold text-[var(--color-accent-text)] transition hover:underline"
          >
            View All →
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-4 sm:gap-5">
        {CATEGORIES.map((cat) => {
          const Icon = cat.icon;
          const isSelected = activeCategory === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => onSelectCategory(isSelected ? 'all' : cat.id)}
              aria-pressed={isSelected}
              className={`group flex flex-col items-center justify-center gap-2.5 rounded-2xl border p-5 text-center transition duration-200 ${
                isSelected
                  ? 'border-[var(--color-accent)] bg-[var(--color-accent-soft)] shadow-md'
                  : 'glass-panel hover:-translate-y-1 hover:border-[rgba(255,110,46,0.35)] hover:bg-white'
              }`}
            >
              <span
                className={`flex h-12 w-12 items-center justify-center rounded-xl transition ${
                  isSelected
                    ? 'bg-[var(--color-accent)] text-white shadow-sm'
                    : 'bg-[var(--color-bg-subtle)] text-[var(--color-ink-primary)] group-hover:bg-[var(--color-accent-soft)] group-hover:text-[var(--color-accent-text)]'
                }`}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <div className="text-sm font-bold text-[var(--color-ink-primary)] sm:text-base">
                  {cat.label}
                </div>
                <div className="mt-0.5 hidden text-xs text-[var(--color-ink-muted)] sm:block">
                  {cat.subtitle}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
