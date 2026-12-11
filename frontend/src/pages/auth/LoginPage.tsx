import React, { useState } from 'react';
import { AlertTriangle, Eye, EyeOff, RefreshCw, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export const LoginPage: React.FC = () => {
  const {
    needsAdminSetup,
    loading,
    connectionError,
    login,
    bootstrapAdmin,
    refreshSetupStatus,
  } = useAuth();

  const [portalRole, setPortalRole] = useState<'admin' | 'employee'>('admin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [firstName, setFirstName] = useState('System');
  const [lastName, setLastName] = useState('Administrator');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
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
      <div className="w-full max-w-[430px] rounded-3xl border border-white/80 bg-white px-9 py-10 shadow-[0_24px_60px_-18px_rgba(124,45,18,0.24)]">
        <div className="text-center">
          <h1 className="font-display text-2xl font-bold tracking-tight text-zinc-950">
            SALARY PAYROLL LOGIN
          </h1>
          <p className="mt-2 text-xs font-semibold tracking-wide text-zinc-800 uppercase">
            Login to manage your salary payroll
          </p>
        </div>

        {loading ? (
          <div className="py-12 text-center text-sm text-zinc-500">
            Connecting to payroll API...
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-7 space-y-4">
            {connectionError ? (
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
            ) : needsAdminSetup ? (
              <div className="rounded-xl border border-[#FDBAAD] bg-[#FEE8E3]/70 p-3.5 text-xs text-zinc-900">
                <div className="flex items-center gap-1.5 font-semibold text-[#C94518]">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-[#FF6B35]" />
                  First-Run Administrator Setup
                </div>
                <p className="mt-1 text-zinc-700">
                  No administrator account exists yet. Create your organization&apos;s primary
                  admin credentials to initialize payroll access.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3 pb-1" role="group" aria-label="Account role">
                <button
                  type="button"
                  onClick={() => setPortalRole('admin')}
                  className={`rounded-xl px-4 py-2.5 text-sm font-semibold whitespace-nowrap transition-colors ${
                    portalRole === 'admin'
                      ? 'bg-[#FF6B35] text-white'
                      : 'border border-[#FF6B35] bg-white text-zinc-950 hover:bg-[#FEE8E3]/40'
                  }`}
                >
                  Admin
                </button>
                <button
                  type="button"
                  onClick={() => setPortalRole('employee')}
                  className={`rounded-xl px-4 py-2.5 text-sm font-semibold whitespace-nowrap transition-colors ${
                    portalRole === 'employee'
                      ? 'bg-[#FF6B35] text-white'
                      : 'border border-[#FF6B35] bg-white text-zinc-950 hover:bg-[#FEE8E3]/40'
                  }`}
                >
                  Employee
                </button>
              </div>
            )}

            {error && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
                <div className="font-semibold">{error}</div>
                {!needsAdminSetup && error.toLowerCase().includes('invalid') && (
                  <p className="mt-1 text-[11px] text-red-600">
                    Make sure you are entering the email and password (8+ chars) created during
                    setup.
                  </p>
                )}
              </div>
            )}

            {needsAdminSetup && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-zinc-900">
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
                  <label className="mb-1.5 block text-xs font-semibold text-zinc-900">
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
              <label className="mb-1.5 block text-xs font-semibold text-zinc-900">Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Enter your Email"
                required
                className="input-modern w-full rounded-xl px-3.5 py-2.5 text-sm placeholder:text-zinc-500"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-zinc-900">
                {needsAdminSetup ? 'Create Password (min 8 chars)' : 'Password'}
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  minLength={needsAdminSetup ? 8 : 1}
                  placeholder="Enter your Password"
                  required
                  className="input-modern w-full rounded-xl py-2.5 pl-3.5 pr-10 text-sm placeholder:text-zinc-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute inset-y-0 right-0 flex items-center pr-3 text-zinc-500 hover:text-zinc-900 focus:outline-none"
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

            <button
              type="submit"
              disabled={submitting}
              className="mt-2 inline-flex w-full items-center justify-center whitespace-nowrap rounded-xl bg-[#FF6B35] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#FE6733] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF6B35] disabled:opacity-50"
            >
              {submitting
                ? 'Authenticating...'
                : needsAdminSetup
                  ? 'Initialize Admin Account'
                  : 'Log In'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
