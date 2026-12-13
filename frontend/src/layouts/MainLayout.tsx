import type { ReactNode } from 'react';
import { Navbar } from '../components/Navbar';
import { BrandLogo } from '../components/BrandLogo';
import { ChatbotWidget } from '../components/ChatbotWidget';

export function MainLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-[var(--color-bg)] text-[var(--color-ink)]">
      <a
        href="#main-content"
        className="visually-hidden fixed top-2 left-2 z-50 rounded-[8px] bg-[var(--color-accent)] px-4 py-2 text-[15px] font-semibold text-[var(--color-on-accent)]"
      >
        Skip to main content
      </a>

      <Navbar />

      <main id="main-content" tabIndex={-1} className="relative z-10 flex-1 focus:outline-none">
        {children}
      </main>

      <footer className="relative z-20 mt-auto border-t border-white/15 bg-transparent">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-4 px-4 py-6 text-[15px] text-white/80 sm:flex-row sm:items-center sm:px-6">
          <BrandLogo />
          <p>Eventix — Live Events &amp; Verified Box Office Ticketing</p>
        </div>
      </footer>

      <ChatbotWidget />
    </div>
  );
}
