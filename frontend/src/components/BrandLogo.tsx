export function BrandLogo({ size = 'md' }: { size?: 'sm' | 'md' }) {
  const iconSize = size === 'sm' ? 'h-8 w-8' : 'h-9 w-9';
  const textSize = size === 'sm' ? 'text-xl' : 'text-2xl';

  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <svg
        viewBox="0 0 40 40"
        className={iconSize}
        aria-hidden="true"
        fill="none"
      >
        <g transform="rotate(-14 20 20)">
          <path
            d="M6 12C6 9.79086 7.79086 8 10 8H30C32.2091 8 34 9.79086 34 12V16.5C32.067 16.5 30.5 18.067 30.5 20C30.5 21.933 32.067 23.5 34 23.5V28C34 30.2091 32.2091 32 30 32H10C7.79086 32 6 30.2091 6 28V23.5C7.933 23.5 9.5 21.933 9.5 20C9.5 18.067 7.933 16.5 6 16.5V12Z"
            fill="#FF6E2E"
          />
          <path
            d="M20 13.5L21.9 17.4L26.2 18L23.1 21L23.8 25.2L20 23.2L16.2 25.2L16.9 21L13.8 18L18.1 17.4L20 13.5Z"
            fill="#FFFFFF"
          />
        </g>
      </svg>
      <span
        className={`${textSize} font-extrabold tracking-tight text-[var(--color-ink-primary)]`}
        style={{ fontFamily: 'var(--font-display)' }}
      >
        Event<span className="text-[var(--color-accent)]">ix</span>
      </span>
    </span>
  );
}
