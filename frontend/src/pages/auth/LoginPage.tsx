import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Eye,
  EyeOff,
  Globe,
  RefreshCw,
  ShieldCheck,
  User,
  UserCog,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { api, extractErrorMessage } from '../../services/api';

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
  const { language, setLanguage, t } = useLanguage();

  const [selectedRole, setSelectedRole] = useState<'admin' | 'employee'>('admin');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [firstName, setFirstName] = useState('System');
  const [lastName, setLastName] = useState('Administrator');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [successNotice, setSuccessNotice] = useState('');
  const [forgotMode, setForgotMode] = useState(false);

  useEffect(() => {
    try {
      const savedIdentifier = localStorage.getItem(REMEMBERED_EMAIL_KEY);
      if (savedIdentifier) {
        setIdentifier(savedIdentifier);
        setRememberMe(true);
      }
    } catch {
      // Ignore storage read failure
    }
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessNotice('');
    setSubmitting(true);
    try {
      if (forgotMode) {
        const res = await api.post<{ message: string }>('/auth/forgot-password', {
          identifier: identifier.trim(),
          selectedRole,
        });
        setSuccessNotice(res.data.message);
        return;
      }

      try {
        if (rememberMe && identifier.trim()) {
          localStorage.setItem(REMEMBERED_EMAIL_KEY, identifier.trim());
        } else {
          localStorage.removeItem(REMEMBERED_EMAIL_KEY);
        }
      } catch {
        // Ignore storage write failure
      }

      if (needsAdminSetup) {
        await bootstrapAdmin({ email: identifier.trim(), password, firstName, lastName });
      } else {
        await login(identifier.trim(), password, selectedRole);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : extractErrorMessage(err, 'Authentication failed')
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-apricot-texture relative flex min-h-screen items-center justify-center px-4 py-10">
      {/* Subtle Language Toggle in Outer Corner to Keep Login Card Clean */}
      <button
        type="button"
        onClick={() => setLanguage(language === 'en' ? 'ne' : 'en')}
        className="absolute right-5 top-5 inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-medium text-white/90 backdrop-blur-xs transition-colors hover:bg-white/20"
        aria-label="Switch language"
      >
        <Globe className="h-3.5 w-3.5 text-[#5EEAD4]" />
        {language === 'en' ? 'नेपाली' : 'English'}
      </button>

      <div className="w-full max-w-[430px] rounded-2xl bg-[#FFFFFF] px-8 py-9 shadow-[0_28px_70px_-20px_rgba(7,59,64,0.55)] sm:px-9">
        {/* Top Green Application Icon & System Name */}
        <div className="text-center">
          <div className="mx-auto mb-5 inline-flex items-center gap-2.5 rounded-xl bg-[#E9FAF4] px-3.5 py-1.5">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#0EAD83] text-white shadow-xs">
              <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <circle cx="9" cy="8.5" r="3" />
                <circle cx="15.5" cy="10.5" r="2.5" opacity="0.88" />
                <circle cx="10.5" cy="15.5" r="3.2" opacity="0.95" />
              </svg>
            </span>
            <span className="text-sm font-semibold tracking-tight text-[#14243A]">
              {t('brandName')}
            </span>
          </div>

          <h1 className="font-display text-[26px] font-bold leading-tight tracking-tight text-[#14243A]">
            {needsAdminSetup
              ? t('createAdminAccount')
              : forgotMode
                ? t('resetTitle')
                : t('welcomeBack')}
          </h1>
          <p className="mt-2 text-sm text-[#718096]">
            {needsAdminSetup
              ? 'Set up your primary payroll administrator account.'
              : forgotMode
                ? t('resetHint')
                : t('loginSubtitle')}
          </p>
        </div>

        {loading ? (
          <div className="py-12 text-center text-sm text-[#718096]">
            Connecting to payroll API...
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-7 space-y-5">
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
              <div className="rounded-xl border border-[#B9EEDD] bg-[#E9FAF4] p-3.5 text-xs text-[#14243A]">
                <div className="flex items-center gap-1.5 font-semibold text-[#0A8A68]">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-[#0EAD83]" />
                  First-Run Administrator Setup
                </div>
                <p className="mt-1 text-[#718096]">
                  No administrator account exists yet. Create your organization&apos;s primary
                  credentials to initialize payroll access.
                </p>
              </div>
            )}

            {/* Side-by-Side Role Selection Buttons: Admin | Employee */}
            {!needsAdminSetup && (
              <div className="grid grid-cols-2 gap-3" role="radiogroup" aria-label="Account type">
                <button
                  type="button"
                  role="radio"
                  aria-checked={selectedRole === 'admin'}
                  onClick={() => {
                    setSelectedRole('admin');
                    setError('');
                  }}
                  className={`inline-flex items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0EAD83] ${
                    selectedRole === 'admin'
                      ? 'border-[#0EAD83] bg-[#0EAD83] text-white shadow-sm hover:bg-[#0B9872]'
                      : 'border-[#D9E0E5] bg-[#FFFFFF] text-[#14243A] hover:border-[#0EAD83]/60 hover:bg-[#E9FAF4]/60'
                  }`}
                >
                  <UserCog className="h-4 w-4 shrink-0" />
                  {t('adminRole')}
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={selectedRole === 'employee'}
                  onClick={() => {
                    setSelectedRole('employee');
                    setError('');
                  }}
                  className={`inline-flex items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0EAD83] ${
                    selectedRole === 'employee'
                      ? 'border-[#0EAD83] bg-[#0EAD83] text-white shadow-sm hover:bg-[#0B9872]'
                      : 'border-[#D9E0E5] bg-[#FFFFFF] text-[#14243A] hover:border-[#0EAD83]/60 hover:bg-[#E9FAF4]/60'
                  }`}
                >
                  <User className="h-4 w-4 shrink-0" />
                  {t('employeeRole')}
                </button>
              </div>
            )}

            {sessionNotice && !error && !successNotice && (
              <div className="rounded-xl border border-[#B9EEDD] bg-[#E9FAF4] px-3.5 py-2.5 text-xs font-medium text-[#0A8A68]">
                {sessionNotice}
              </div>
            )}

            {successNotice && (
              <div className="rounded-xl border border-[#B9EEDD] bg-[#E9FAF4] px-3.5 py-2.5 text-xs font-medium text-[#0A8A68]">
                {successNotice}
              </div>
            )}

            {error && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
                <div className="font-semibold">{error}</div>
              </div>
            )}

            {needsAdminSetup && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#14243A]">
                    First Name
                  </label>
                  <input
                    type="text"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    required
                    className="input-login w-full rounded-xl px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#14243A]">
                    Last Name
                  </label>
                  <input
                    type="text"
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    required
                    className="input-login w-full rounded-xl px-3.5 py-2.5 text-sm"
                  />
                </div>
              </div>
            )}

            <div>
              <label
                htmlFor="login-email"
                className="mb-1.5 block text-xs font-semibold text-[#14243A]"
              >
                {t('identifierLabel')}
              </label>
              <input
                id="login-email"
                type={needsAdminSetup ? 'email' : 'text'}
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder={t('identifierPlaceholder')}
                autoComplete="username"
                required
                className="input-login w-full rounded-xl px-4 py-2.5 text-sm"
              />
            </div>

            {!forgotMode && (
              <div>
                <label
                  htmlFor="login-password"
                  className="mb-1.5 block text-xs font-semibold text-[#14243A]"
                >
                  {needsAdminSetup ? 'Create Password (min 8 chars)' : t('passwordLabel')}
                </label>
                <div className="relative">
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    minLength={needsAdminSetup ? 8 : 1}
                    placeholder="••••••••"
                    autoComplete={needsAdminSetup ? 'new-password' : 'current-password'}
                    required
                    className="input-login w-full rounded-xl py-2.5 pl-4 pr-11 text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute inset-y-0 right-0 flex items-center pr-3.5 text-[#718096] transition-colors hover:text-[#14243A] focus:outline-none"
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
            )}

            {!needsAdminSetup && !forgotMode && (
              <div className="flex items-center justify-between pt-0.5 text-xs">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={rememberMe}
                  onClick={() => setRememberMe((prev) => !prev)}
                  className="inline-flex items-center gap-2 text-[#718096] transition-colors hover:text-[#14243A]"
                >
                  <span
                    className={`flex h-4 w-4 items-center justify-center rounded border transition-colors ${
                      rememberMe
                        ? 'border-[#0EAD83] bg-[#0EAD83] text-white'
                        : 'border-[#D9E0E5] bg-white text-transparent'
                    }`}
                  >
                    <Check className="h-2.5 w-2.5 stroke-[3]" />
                  </span>
                  <span>{t('rememberMe')}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setForgotMode(true);
                    setError('');
                    setSuccessNotice('');
                  }}
                  className="font-semibold text-[#0EAD83] transition-colors hover:text-[#0B9872] hover:underline"
                >
                  {t('forgotPassword')}
                </button>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex w-full items-center justify-center whitespace-nowrap rounded-xl bg-[#0EAD83] px-4 py-3 text-sm font-semibold text-white shadow-sm transition-colors duration-150 hover:bg-[#0B9872] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0EAD83] disabled:opacity-55"
            >
              {submitting
                ? t('signingIn')
                : needsAdminSetup
                  ? 'Initialize Admin Account'
                  : forgotMode
                    ? t('sendResetRequest')
                    : t('signIn')}
            </button>

            {forgotMode && (
              <button
                type="button"
                onClick={() => {
                  setForgotMode(false);
                  setError('');
                  setSuccessNotice('');
                }}
                className="inline-flex w-full items-center justify-center gap-1.5 text-xs font-semibold text-[#0EAD83] hover:text-[#0B9872] hover:underline"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                {t('backToLogin')}
              </button>
            )}
          </form>
        )}
      </div>
    </div>
  );
};

