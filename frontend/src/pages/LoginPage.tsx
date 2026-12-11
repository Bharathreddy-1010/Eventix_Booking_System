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
  const redirectTo = (location.state as { from?: string } | null)?.from || '/';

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
    <section className="grid min-h-[calc(100vh-146px)] grid-cols-1 lg:grid-cols-2">
      {/* Left Part: Editorial Sign In Form */}
      <div className="flex items-center justify-center bg-[var(--color-bg)] px-4 py-10 sm:px-8">
        <div className="box-card w-full max-w-md p-6 sm:p-8">
          <div className="mb-6 border-b border-[var(--color-border)] pb-4">
            <h1 className="text-[36px] font-bold uppercase tracking-tight">Sign In to Eventix</h1>
            <p className="mt-1 text-[16px] text-[var(--color-ink-secondary)]">
              Access upcoming events, bookings, and passes.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="login-email"
                className="mb-1.5 block text-[16px] font-medium text-[var(--color-ink)]"
              >
                Email address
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
                className="mb-1.5 block text-[16px] font-medium text-[var(--color-ink)]"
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
                  className="absolute top-1/2 right-1.5 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-[4px] text-[var(--color-ink-secondary)] transition-colors hover:text-[var(--color-ink)]"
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
                className="rounded-[4px] border border-[var(--color-danger-border)] px-4 py-3 text-[16px] font-medium text-[var(--color-danger-ink)]"
              >
                {error}
              </div>
            )}

            <button type="submit" disabled={isSubmitting} className="btn-primary w-full">
              {isSubmitting ? 'Signing in...' : 'Sign In'}
            </button>
          </form>

          <div className="mt-6 border-t border-[var(--color-border)] pt-4">
            <p className="text-[14px] font-medium uppercase tracking-wider text-[var(--color-ink-secondary)]">
              Demo Accounts
            </p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => fillDemo('demo@eventix.com', 'EventixUser123!')}
                className="btn-secondary min-h-[40px]"
              >
                Demo User
              </button>
              <button
                type="button"
                onClick={() => fillDemo('admin@eventix.com', 'Admin@Eventix2026')}
                className="btn-secondary min-h-[40px]"
              >
                Demo Admin
              </button>
            </div>
          </div>

          <p className="mt-6 text-[16px] text-[var(--color-ink-secondary)]">
            New to Eventix?{' '}
            <Link to="/register" className="editorial-link">
              Create an account
            </Link>
          </p>
        </div>
      </div>

      {/* Right Part: Concert Animation Video Starting at 11 Seconds */}
      <div className="border-t border-[var(--color-border)] lg:border-t-0 lg:border-l">
        <AuthSplitVideo
          src={loginVideo}
          startSeconds={11}
          ariaLabel="Live concert stage performance animation"
        />
      </div>
    </section>
  );
}
