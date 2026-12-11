import type { ReactNode } from 'react';
import { Navbar } from '../components/Navbar';
import { BrandLogo } from '../components/BrandLogo';

export function MainLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-[var(--color-bg)] text-[var(--color-ink)]">
      <a
        href="#main-content"
        className="visually-hidden fixed top-2 left-2 z-50 rounded-[4px] bg-[var(--color-ink)] px-4 py-2 text-[16px] font-semibold text-white"
      >
        Skip to main content
      </a>

      <Navbar />

      <main id="main-content" tabIndex={-1} className="flex-1 focus:outline-none">
        {children}
      </main>

      <footer className="mt-auto border-t border-[var(--color-border)] bg-[var(--color-bg)]">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-4 px-4 py-8 text-[16px] text-[var(--color-ink-secondary)] sm:flex-row sm:items-center sm:px-6">
          <BrandLogo />
          <p className="text-[16px]">
            Eventix Box Office &amp; Live Event Tickets
          </p>
        </div>
      </footer>
    </div>
  );
}
