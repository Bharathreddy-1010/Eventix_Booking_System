import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { getErrorMessage } from '../services/api';
import { AuthSplitVideo } from '../components/AuthSplitVideo';
import loginVideo from '../../../animations/login page.mp4';

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState('');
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
      await register(name, email, password);
      navigate('/', { replace: true });
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to create account'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section className="grid min-h-[calc(100vh-65px)] grid-cols-1 lg:grid-cols-2">
      {/* Left Half: Full-Height Concert Video Starting at 11s */}
      <div className="border-b border-[var(--color-border)] lg:border-r lg:border-b-0">
        <AuthSplitVideo
          src={loginVideo}
          startSeconds={11}
          ariaLabel="Live concert stage performance animation"
          headlineTop="Every seat confirmed,"
          headlineItalic="direct from the box office."
          subcopy="Open an Eventix account to discover live shows, lock seats safely, and manage your passes in one place."
        />
      </div>

      {/* Right Half: Dark Editorial Sign Up Form */}
      <div className="flex items-center justify-center bg-[var(--color-bg)] px-6 py-12 sm:px-12">
        <div className="w-full max-w-md">
          <div className="mb-6">
            <h1 className="text-[36px] font-medium tracking-tight text-[var(--color-ink)]">
              Create account
            </h1>
            <p className="mt-1 text-[15px] text-[var(--color-ink-secondary)]">
              Register to explore live events and book tickets.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="register-name"
                className="mb-1.5 block text-[14px] font-medium text-[var(--color-ink-secondary)]"
              >
                Full name
              </label>
              <input
                id="register-name"
                name="name"
                type="text"
                required
                minLength={2}
                autoComplete="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Aarav Sharma"
                className="input-editorial"
              />
            </div>

            <div>
              <label
                htmlFor="register-email"
                className="mb-1.5 block text-[14px] font-medium text-[var(--color-ink-secondary)]"
              >
                Email
              </label>
              <input
                id="register-email"
                name="email"
                type="email"
                required
                autoComplete="email"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="aarav@example.com"
                className="input-editorial"
              />
            </div>

            <div>
              <label
                htmlFor="register-password"
                className="mb-1 block text-[14px] font-medium text-[var(--color-ink-secondary)]"
              >
                Password
              </label>
              <p
                id="register-password-hint"
                className="mb-1.5 text-[13px] text-[var(--color-ink-muted)]"
              >
                At least 6 characters.
              </p>
              <div className="relative">
                <input
                  id="register-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  autoComplete="new-password"
                  aria-describedby="register-password-hint"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Create a secure password"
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
              {isSubmitting ? 'Creating account...' : 'Create account →'}
            </button>
          </form>

          <div className="mt-6 space-y-2 text-[14px] text-[var(--color-ink-secondary)]">
            <p>
              Already have an account?{' '}
              <Link to="/login" className="editorial-link">
                Sign in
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
