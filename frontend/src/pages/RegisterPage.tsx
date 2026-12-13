import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Check, Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { getErrorMessage } from '../services/api';
import { AuthSplitVideo } from '../components/AuthSplitVideo';
import type { UserRole } from '../types';
import loginVideo from '../../../animations/login page.mp4';

const ACCOUNT_ROLES: ReadonlyArray<{
  value: UserRole;
  label: string;
  caption: string;
}> = [
  { value: 'user', label: 'User', caption: 'Book & manage tickets' },
  { value: 'admin', label: 'Admin', caption: 'Create events & seats' },
];

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectState = location.state as { from?: string; authNotice?: string } | null;
  const redirectTo = redirectState?.from || '/';
  const authNotice = redirectState?.authNotice;

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('user');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      const createdUser = await register(name, email, password, role);
      if (createdUser.role === 'admin' && redirectTo === '/') {
        navigate('/admin', { replace: true });
      } else {
        navigate(redirectTo, { replace: true });
      }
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

          {authNotice && (
            <div
              role="status"
              className="mb-5 rounded-[8px] border border-[var(--color-accent)]/40 bg-[var(--color-accent)]/10 px-4 py-3 text-[14px] font-medium text-[var(--color-ink)]"
            >
              {authNotice}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <fieldset aria-describedby="register-role-hint">
              <legend className="mb-1.5 block text-[14px] font-medium text-[var(--color-ink-secondary)]">
                Account type
              </legend>
              <div className="grid grid-cols-2 gap-2.5">
                {ACCOUNT_ROLES.map((option) => {
                  const isSelected = role === option.value;
                  const inputId = `register-role-${option.value}`;
                  return (
                    <div
                      key={option.value}
                      className={`relative rounded-[8px] border transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--color-accent)] ${
                        isSelected
                          ? 'border-[var(--color-accent)] bg-[var(--color-surface-elevated)]'
                          : 'border-[var(--color-border)] bg-[var(--color-surface)] hover:border-[var(--color-border-strong)]'
                      }`}
                    >
                      <input
                        id={inputId}
                        type="radio"
                        name="role"
                        value={option.value}
                        checked={isSelected}
                        onChange={() => setRole(option.value)}
                        className="visually-hidden"
                      />
                      <label
                        htmlFor={inputId}
                        className="flex min-h-[56px] cursor-pointer flex-col justify-center px-3.5 py-2.5"
                      >
                        <span className="flex items-center justify-between gap-2 text-[14px] font-semibold text-[var(--color-ink)]">
                          <span>{option.label}</span>
                          {isSelected && (
                            <Check
                              className="h-4 w-4 shrink-0 text-[var(--color-accent)]"
                              aria-hidden="true"
                            />
                          )}
                        </span>
                        <span className="mt-0.5 text-[12px] text-[var(--color-ink-secondary)]">
                          {option.caption}
                        </span>
                      </label>
                    </div>
                  );
                })}
              </div>
              <p
                id="register-role-hint"
                className="mt-1.5 text-[13px] text-[var(--color-ink-muted)]"
              >
                {role === 'admin'
                  ? 'Admin accounts can create, update, and delete events and add seats.'
                  : 'User accounts can browse upcoming events, book tickets, and manage bookings.'}
              </p>
            </fieldset>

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
              <Link to="/login" state={location.state} className="editorial-link">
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
