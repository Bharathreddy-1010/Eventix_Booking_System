import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { LogOut, Menu, ShieldCheck, Ticket, User as UserIcon, X } from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { useAuth } from '../hooks/useAuth';

export function Navbar() {
  const { user, isAuthenticated, isAdmin, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    setMobileOpen(false);
    navigate('/');
  };

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-medium transition ${
      isActive
        ? 'bg-[var(--color-accent-soft)] text-[var(--color-accent-text)] font-semibold'
        : 'text-[var(--color-ink-secondary)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-ink-primary)]'
    }`;

  return (
    <header className="sticky top-0 z-40 px-4 pt-3 sm:px-6">
      <div className="glass-panel mx-auto flex max-w-7xl items-center justify-between rounded-2xl px-4 py-2.5 sm:px-6">
        <Link to="/" className="rounded-lg py-1" aria-label="Eventix home">
          <BrandLogo />
        </Link>

        <nav aria-label="Primary" className="hidden items-center gap-1 md:flex">
          <NavLink to="/" end className={navLinkClass}>
            Events
          </NavLink>
          {isAuthenticated && (
            <NavLink to="/bookings" className={navLinkClass}>
              <Ticket className="h-4 w-4" aria-hidden="true" />
              My Bookings
            </NavLink>
          )}
          {isAdmin && (
            <NavLink to="/admin" className={navLinkClass}>
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              Admin
            </NavLink>
          )}
        </nav>

        <div className="hidden items-center gap-2.5 md:flex">
          {isAuthenticated && user ? (
            <>
              <div className="inline-flex items-center gap-2 rounded-full border border-[var(--color-border-subtle)] bg-white/80 px-3.5 py-1.5 text-sm">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[var(--color-ink-primary)] text-white">
                  <UserIcon className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <span className="max-w-[140px] truncate font-medium text-[var(--color-ink-primary)]">
                  {user.name}
                </span>
                {isAdmin && (
                  <span className="rounded-full bg-[var(--color-accent-soft)] px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-[var(--color-accent-text)]">
                    Admin
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="btn-secondary min-h-[40px] rounded-full px-3.5 py-1.5 text-xs"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                Sign Out
              </button>
            </>
          ) : (
            <>
              <Link to="/login" className="btn-secondary min-h-[40px] rounded-full px-4 py-2">
                Sign In
              </Link>
              <Link to="/register" className="btn-primary min-h-[40px] rounded-full px-4 py-2">
                Get Started
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-expanded={mobileOpen}
          aria-controls="mobile-nav-menu"
          aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--color-border-subtle)] bg-white/80 text-[var(--color-ink-primary)] md:hidden"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {mobileOpen && (
        <div
          id="mobile-nav-menu"
          className="glass-panel-strong mx-auto mt-2 max-w-7xl rounded-2xl p-4 md:hidden"
        >
          <nav aria-label="Mobile" className="flex flex-col gap-1.5">
            <NavLink to="/" end className={navLinkClass} onClick={() => setMobileOpen(false)}>
              Events
            </NavLink>
            {isAuthenticated && (
              <NavLink
                to="/bookings"
                className={navLinkClass}
                onClick={() => setMobileOpen(false)}
              >
                <Ticket className="h-4 w-4" aria-hidden="true" />
                My Bookings
              </NavLink>
            )}
            {isAdmin && (
              <NavLink
                to="/admin"
                className={navLinkClass}
                onClick={() => setMobileOpen(false)}
              >
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                Admin Dashboard
              </NavLink>
            )}
          </nav>

          <div className="mt-4 flex flex-col gap-2 border-t border-[var(--color-border-subtle)] pt-3">
            {isAuthenticated && user ? (
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium text-[var(--color-ink-primary)]">
                  {user.name} ({user.role})
                </span>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="btn-secondary min-h-[40px] rounded-full px-3.5 py-1.5 text-xs"
                >
                  Sign Out
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <Link
                  to="/login"
                  className="btn-secondary w-full rounded-xl"
                  onClick={() => setMobileOpen(false)}
                >
                  Sign In
                </Link>
                <Link
                  to="/register"
                  className="btn-primary w-full rounded-xl"
                  onClick={() => setMobileOpen(false)}
                >
                  Get Started
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
