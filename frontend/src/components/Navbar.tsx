import { useEffect, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { useAuth } from '../hooks/useAuth';

export function Navbar() {
  const { user, isAuthenticated, isAdmin, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const handleLogout = () => {
    logout();
    setMobileOpen(false);
    navigate('/');
  };

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `inline-flex items-center rounded-[6px] px-3 py-1.5 text-[15px] font-medium transition-colors ${
      isActive
        ? 'bg-white/15 text-[var(--color-ink)]'
        : 'text-white/80 hover:text-[var(--color-ink)]'
    }`;

  const mobileNavLinkClass = ({ isActive }: { isActive: boolean }) =>
    `block py-3 text-[16px] font-medium border-b border-[var(--color-border)] ${
      isActive ? 'text-[var(--color-accent)]' : 'text-[var(--color-ink)]'
    }`;

  return (
    <header
      className={`sticky top-0 z-40 w-full border-b transition-colors duration-200 ${
        scrolled || mobileOpen
          ? 'border-[var(--color-border)] bg-[#0d0d0d]/95'
          : 'border-white/15 bg-transparent'
      }`}
    >
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
        <div className="flex items-center gap-8">
          <Link to="/" aria-label="Eventix home">
            <BrandLogo />
          </Link>

          <nav aria-label="Primary" className="hidden items-center gap-2 md:flex">
            <NavLink to="/" end className={navLinkClass}>
              Events
            </NavLink>
            {isAuthenticated && (
              <NavLink to="/bookings" className={navLinkClass}>
                My Bookings
              </NavLink>
            )}
            {isAdmin && (
              <NavLink to="/admin" className={navLinkClass}>
                Admin
              </NavLink>
            )}
          </nav>
        </div>

        <div className="hidden items-center gap-3 md:flex">
          {isAuthenticated && user ? (
            <>
              <span className="text-[15px] text-white/85">
                {user.name}
                {isAdmin ? ' (Admin)' : ''}
              </span>
              <button
                type="button"
                onClick={handleLogout}
                className="btn-secondary min-h-[38px] px-4 py-1.5 text-[14px]"
              >
                Sign Out
              </button>
            </>
          ) : (
            <>
              <Link
                to="/login"
                className="px-3 py-1.5 text-[15px] font-medium text-white/85 transition-colors hover:text-[var(--color-ink)]"
              >
                Login
              </Link>
              <Link to="/register" className="btn-primary min-h-[38px] px-4 py-1.5 text-[14px]">
                Create an account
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
          className="inline-flex h-10 w-10 items-center justify-center rounded-[8px] border border-white/20 bg-black/40 text-[var(--color-ink)] md:hidden"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {mobileOpen && (
        <div
          id="mobile-nav-menu"
          className="border-t border-[var(--color-border)] bg-[var(--color-bg)] px-4 pb-4 md:hidden"
        >
          <nav aria-label="Mobile" className="flex flex-col">
            <NavLink to="/" end className={mobileNavLinkClass} onClick={() => setMobileOpen(false)}>
              Events
            </NavLink>
            {isAuthenticated && (
              <NavLink
                to="/bookings"
                className={mobileNavLinkClass}
                onClick={() => setMobileOpen(false)}
              >
                My Bookings
              </NavLink>
            )}
            {isAdmin && (
              <NavLink
                to="/admin"
                className={mobileNavLinkClass}
                onClick={() => setMobileOpen(false)}
              >
                Admin
              </NavLink>
            )}
          </nav>

          <div className="mt-4 flex flex-col gap-2">
            {isAuthenticated && user ? (
              <div className="flex items-center justify-between gap-2 pt-2">
                <span className="text-[15px] text-[var(--color-ink-secondary)]">
                  {user.name}
                  {isAdmin ? ' (Admin)' : ''}
                </span>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="btn-secondary min-h-[38px] px-4 py-1.5 text-[14px]"
                >
                  Sign Out
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2 pt-2">
                <Link
                  to="/login"
                  className="btn-secondary w-full"
                  onClick={() => setMobileOpen(false)}
                >
                  Login
                </Link>
                <Link
                  to="/register"
                  className="btn-primary w-full"
                  onClick={() => setMobileOpen(false)}
                >
                  Create account
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
