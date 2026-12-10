import type { ReactNode } from 'react';
import { Navbar } from '../components/Navbar';
import { BrandLogo } from '../components/BrandLogo';

export function MainLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <a
        href="#main-content"
        className="visually-hidden fixed top-3 left-3 z-50 rounded-xl bg-[var(--color-ink-primary)] px-4 py-2 text-sm font-semibold text-white shadow-lg"
      >
        Skip to main content
      </a>

      <Navbar />

      <main id="main-content" tabIndex={-1} className="flex-1 focus:outline-none">
        {children}
      </main>

      <footer className="mt-16 border-t border-[var(--color-border-subtle)] bg-white/70 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 py-8 text-sm text-[var(--color-ink-muted)] sm:flex-row sm:px-6">
          <div className="flex items-center gap-3">
            <BrandLogo size="sm" />
            <span className="hidden h-4 w-px bg-[var(--color-border-subtle)] sm:inline-block" />
            <span>Book • Enjoy • Explore</span>
          </div>
          <p className="text-xs sm:text-sm">
            Eventix Event Ticket Booking System — Built with React, Three.js, GSAP &amp; Express + SQLite
          </p>
        </div>
      </footer>
    </div>
  );
}
