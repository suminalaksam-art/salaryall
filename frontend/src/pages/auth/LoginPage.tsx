import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Eye,
  EyeOff,
  Info,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

const REMEMBERED_EMAIL_KEY = 'salarypayroll_remembered_email';

export const LoginPage: React.FC = () => {
  const {
    needsAdminSetup,
    loading,
    connectionError,
    sessionNotice,
    login,
    bootstrapAdmin,
    refreshSetupStatus,
  } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [firstName, setFirstName] = useState('System');
  const [lastName, setLastName] = useState('Administrator');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [helpNotice, setHelpNotice] = useState<'forgot' | 'access' | null>(null);

  useEffect(() => {
    try {
      const savedEmail = localStorage.getItem(REMEMBERED_EMAIL_KEY);
      if (savedEmail) {
        setEmail(savedEmail);
        setRememberMe(true);
      }
    } catch {
      // Ignore storage read failure
    }
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setHelpNotice(null);
    setSubmitting(true);
    try {
      try {
        if (rememberMe && email.trim()) {
          localStorage.setItem(REMEMBERED_EMAIL_KEY, email.trim());
        } else {
          localStorage.removeItem(REMEMBERED_EMAIL_KEY);
        }
      } catch {
        // Ignore storage write failure
      }

      if (needsAdminSetup) {
        await bootstrapAdmin({ email, password, firstName, lastName });
      } else {
        await login(email, password);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-apricot-texture flex min-h-screen items-center justify-center px-4 py-10">
      <div className="w-full max-w-[400px] rounded-2xl border border-[#E2E8F0] bg-white px-8 py-9 shadow-[0_24px_60px_-18px_rgba(15,23,42,0.45)]">
        {/* Centered Brand Mark & Welcome Header */}
        <div className="text-center">
          <div className="mx-auto mb-4 inline-flex items-center gap-2 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] px-3 py-1.5">
            <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#10B981] text-white shadow-xs">
              <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <circle cx="9" cy="8.5" r="3" />
                <circle cx="15.5" cy="10.5" r="2.5" opacity="0.85" />
                <circle cx="10.5" cy="15.5" r="3.2" opacity="0.92" />
              </svg>
            </span>
            <span className="text-xs font-bold tracking-tight text-[#0F172A]">SalaryPayroll</span>
          </div>

          <h1 className="font-display text-2xl font-bold tracking-tight text-[#0F172A]">
            {needsAdminSetup ? 'Create admin account' : 'Welcome back'}
          </h1>
          <p className="mt-1.5 text-sm text-slate-500">
            {needsAdminSetup
              ? 'Set up your primary payroll administrator account'
              : 'Sign in to your account to continue'}
          </p>
        </div>

        {loading ? (
          <div className="py-12 text-center text-sm text-slate-500">
            Connecting to payroll API...
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            {connectionError && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-950">
                <div className="flex items-center gap-1.5 font-semibold">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" />
                  Backend Server Unreachable
                </div>
                <p className="mt-1 text-amber-900">
                  Unable to reach the payroll backend server. Please verify the server is running
                  and try again.
                </p>
                <div className="mt-2.5">
                  <button
                    type="button"
                    onClick={() => refreshSetupStatus()}
                    className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-medium text-amber-900 hover:bg-amber-100"
                  >
                    <RefreshCw className="h-3 w-3" />
                    Retry Connection
                  </button>
                </div>
              </div>
            )}

            {!connectionError && needsAdminSetup && (
              <div className="rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] p-3.5 text-xs text-[#0F172A]">
                <div className="flex items-center gap-1.5 font-semibold text-[#047857]">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-[#10B981]" />
                  First-Run Administrator Setup
                </div>
                <p className="mt-1 text-slate-700">
                  No administrator account exists yet. Create your organization&apos;s primary
                  credentials to initialize payroll access.
                </p>
              </div>
            )}

            {sessionNotice && !error && (
              <div className="rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] px-3.5 py-2.5 text-xs font-medium text-[#047857]">
                {sessionNotice}
              </div>
            )}

            {error && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
                <div className="font-semibold">{error}</div>
                {!needsAdminSetup && error.toLowerCase().includes('invalid') && (
                  <p className="mt-1 text-[11px] text-red-600">
                    Check your email and password and try again.
                  </p>
                )}
              </div>
            )}

            {needsAdminSetup && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#0F172A]">
                    First Name
                  </label>
                  <input
                    type="text"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    required
                    className="input-modern w-full rounded-xl px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#0F172A]">
                    Last Name
                  </label>
                  <input
                    type="text"
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    required
                    className="input-modern w-full rounded-xl px-3.5 py-2.5 text-sm"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#0F172A]">Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                autoComplete="email"
                required
                className="input-modern w-full rounded-xl px-3.5 py-2.5 text-sm placeholder:text-slate-400"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#0F172A]">
                {needsAdminSetup ? 'Create Password (min 8 chars)' : 'Password'}
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  minLength={needsAdminSetup ? 8 : 1}
                  placeholder="••••••••"
                  autoComplete={needsAdminSetup ? 'new-password' : 'current-password'}
                  required
                  className="input-modern w-full rounded-xl py-2.5 pl-3.5 pr-10 text-sm placeholder:text-slate-400"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute inset-y-0 right-0 flex items-center pr-3 text-slate-400 transition-colors hover:text-[#0F172A] focus:outline-none"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            {!needsAdminSetup && (
              <div className="flex items-center justify-between pt-0.5 text-xs">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={rememberMe}
                  onClick={() => setRememberMe((prev) => !prev)}
                  className="inline-flex items-center gap-2 text-slate-600 transition-colors hover:text-[#0F172A]"
                >
                  <span
                    className={`flex h-4 w-4 items-center justify-center rounded-full transition-colors ${
                      rememberMe
                        ? 'bg-[#10B981] text-white'
                        : 'border border-slate-300 bg-white text-transparent'
                    }`}
                  >
                    <Check className="h-2.5 w-2.5 stroke-[3]" />
                  </span>
                  <span>Remember me for 30 days</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setHelpNotice((prev) => (prev === 'forgot' ? null : 'forgot'))
                  }
                  className="font-medium text-[#047857] transition-colors hover:text-[#10B981] hover:underline"
                >
                  Forgot password?
                </button>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="mt-2 inline-flex w-full items-center justify-center whitespace-nowrap rounded-xl bg-gradient-to-r from-[#10B981] to-[#059669] px-4 py-3 text-sm font-semibold text-white shadow-sm transition-all hover:from-[#059669] hover:to-[#047857] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#10B981] disabled:opacity-50"
            >
              {submitting
                ? 'Signing in...'
                : needsAdminSetup
                  ? 'Initialize Admin Account'
                  : 'Sign In'}
            </button>

            {!needsAdminSetup && (
              <p className="pt-1 text-center text-xs text-slate-500">
                Don&apos;t have an account?{' '}
                <button
                  type="button"
                  onClick={() =>
                    setHelpNotice((prev) => (prev === 'access' ? null : 'access'))
                  }
                  className="font-semibold text-[#047857] transition-colors hover:text-[#10B981] hover:underline"
                >
                  Request access
                </button>
              </p>
            )}

            {helpNotice && (
              <div className="flex items-start gap-2 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] px-3 py-2.5 text-[11px] leading-relaxed text-[#047857]">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#10B981]" />
                <span>
                  {helpNotice === 'forgot'
                    ? 'Ask your system administrator to issue a password reset, or update your password under Settings once signed in.'
                    : 'Payroll accounts are provisioned internally. Contact your Payroll Administrator to receive sign-in credentials.'}
                </span>
              </div>
            )}
          </form>
        )}
      </div>
    </div>
  );
};
