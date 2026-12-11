export function BrandLogo() {
  return (
    <span className="inline-flex items-baseline gap-2 select-none">
      <span
        className="inline-block h-3 w-3 rounded-[2px] bg-[var(--color-accent)]"
        aria-hidden="true"
      />
      <span
        className="text-[28px] font-bold uppercase tracking-tight text-[var(--color-ink)]"
        style={{ fontFamily: 'var(--font-display)' }}
      >
        Eventix
      </span>
    </span>
  );
}
