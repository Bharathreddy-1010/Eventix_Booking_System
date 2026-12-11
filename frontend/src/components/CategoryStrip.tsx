interface CategoryTab {
  id: string;
  label: string;
}

const CATEGORY_TABS: CategoryTab[] = [
  { id: 'all', label: 'All' },
  { id: 'concert', label: 'Music' },
  { id: 'sports', label: 'Sports' },
  { id: 'theatre', label: 'Theatre' },
  { id: 'conference', label: 'Conferences' },
];

interface CategoryStripProps {
  activeCategory: string;
  onSelectCategory: (category: string) => void;
}

export function CategoryStrip({ activeCategory, onSelectCategory }: CategoryStripProps) {
  return (
    <section
      aria-label="Event categories"
      className="mx-auto max-w-7xl px-4 pt-6 sm:px-6"
    >
      <div
        role="tablist"
        aria-label="Filter events by category"
        className="flex items-center gap-6 overflow-x-auto rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surface)] px-6"
      >
        {CATEGORY_TABS.map((tab) => {
          const isSelected = activeCategory === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => onSelectCategory(tab.id)}
              className={`shrink-0 cursor-pointer border-b-2 py-3.5 text-[15px] transition-colors ${
                isSelected
                  ? 'border-[var(--color-accent)] font-semibold text-[var(--color-accent)]'
                  : 'border-transparent font-medium text-[var(--color-ink-secondary)] hover:text-[var(--color-ink)]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>
    </section>
  );
}
