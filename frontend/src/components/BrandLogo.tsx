export function BrandLogo() {
  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <span
        className="inline-flex h-8 w-8 items-center justify-center rounded-[6px] bg-[var(--color-accent)] text-[17px] font-bold text-[var(--color-on-accent)]"
        style={{ fontFamily: 'var(--font-display)' }}
        aria-hidden="true"
      >
        E
      </span>
      <span
        className="text-[22px] font-medium tracking-tight text-[var(--color-ink)]"
        style={{ fontFamily: 'var(--font-display)' }}
      >
        Eventix
      </span>
    </span>
  );
}
