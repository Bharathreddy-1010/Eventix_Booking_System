import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { getErrorMessage } from '../services/api';
import { AuthSplitVideo } from '../components/AuthSplitVideo';
import loginVideo from '../../../animations/login page.mp4';

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectState = location.state as { from?: string; authNotice?: string } | null;
  const redirectTo = redirectState?.from || '/';
  const authNotice = redirectState?.authNotice;

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      const user = await login(email, password);
      if (user.role === 'admin' && redirectTo === '/') {
        navigate('/admin', { replace: true });
      } else {
        navigate(redirectTo, { replace: true });
      }
    } catch (err) {
      setError(getErrorMessage(err, 'Invalid email or password'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const fillDemo = (demoEmail: string, demoPassword: string) => {
    setEmail(demoEmail);
    setPassword(demoPassword);
    setError(null);
  };

  return (
    <section className="grid min-h-[calc(100vh-65px)] grid-cols-1 lg:grid-cols-2">
      {/* Left Half: Full-Height Concert Video Starting at 11s */}
      <div className="border-b border-[var(--color-border)] lg:border-r lg:border-b-0">
        <AuthSplitVideo
          src={loginVideo}
          startSeconds={11}
          ariaLabel="Live concert stage performance animation"
          headlineTop="Seats you can verify,"
          headlineItalic="tickets you actually own."
          subcopy="Live concerts, stadium sports, theatre, and conferences with atomic seat reservation and pre-event cancellation."
        />
      </div>

      {/* Right Half: Dark Editorial Login Form */}
      <div className="flex items-center justify-center bg-[var(--color-bg)] px-6 py-12 sm:px-12">
        <div className="w-full max-w-md">
          <div className="mb-6">
            <h1 className="text-[36px] font-medium tracking-tight text-[var(--color-ink)]">
              Login
            </h1>
            <p className="mt-1 text-[15px] text-[var(--color-ink-secondary)]">
              Pick up where you left off.
            </p>
          </div>

          {authNotice && (
            <div
              role="status"
              className="mb-5 rounded-[8px] border border-[var(--color-accent)]/40 bg-[var(--color-accent)]/10 px-4 py-3 text-[14px] font-medium text-[var(--color-ink)]"
            >
              {authNotice}
            </div>
          )}

          <div className="mb-6 rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
            <p className="text-center text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--color-accent-eyebrow)]">
              1-Click Demo Accounts
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => fillDemo('demo@eventix.com', 'EventixUser123!')}
                className="btn-secondary min-h-[40px] text-[14px]"
              >
                User Demo
              </button>
              <button
                type="button"
                onClick={() => fillDemo('admin@eventix.com', 'Admin@Eventix2026')}
                className="btn-secondary min-h-[40px] text-[14px]"
              >
                Admin Demo
              </button>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="login-email"
                className="mb-1.5 block text-[14px] font-medium text-[var(--color-ink-secondary)]"
              >
                Email
              </label>
              <input
                id="login-email"
                name="email"
                type="email"
                required
                autoComplete="email"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="input-editorial"
              />
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="mb-1.5 block text-[14px] font-medium text-[var(--color-ink-secondary)]"
              >
                Password
              </label>
              <div className="relative">
                <input
                  id="login-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="input-editorial pr-12"
                />
                <button
                  type="button"
                  aria-pressed={showPassword}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute top-1/2 right-1.5 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-[6px] text-[var(--color-ink-secondary)] transition-colors hover:text-[var(--color-ink)]"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-[8px] border border-[var(--color-danger-border)] bg-[var(--color-danger-bg)] px-4 py-3 text-[14px] font-medium text-[var(--color-danger-ink)]"
              >
                {error}
              </div>
            )}

            <button type="submit" disabled={isSubmitting} className="btn-primary w-full">
              {isSubmitting ? 'Signing in...' : 'Login →'}
            </button>
          </form>

          <div className="mt-6 space-y-2 text-[14px] text-[var(--color-ink-secondary)]">
            <p>
              No account yet?{' '}
              <Link to="/register" state={location.state} className="editorial-link">
                Open one
              </Link>
            </p>
            <p>
              <Link
                to="/"
                className="underline underline-offset-4 transition-colors hover:text-[var(--color-ink)]"
              >
                Browse upcoming events first
              </Link>
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
