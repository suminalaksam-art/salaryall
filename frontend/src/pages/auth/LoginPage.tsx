import React, { useState } from 'react';
import { AlertTriangle, Lock, RefreshCw, Server, ShieldCheck, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useUpdates } from '../../context/UpdateContext';
import {
  getConfiguredServerUrl,
  resetToEmbeddedServer,
  setConfiguredServerUrl,
} from '../../services/api';

export const LoginPage: React.FC = () => {
  const {
    needsAdminSetup,
    storageMode,
    loading,
    connectionError,
    login,
    bootstrapAdmin,
    refreshSetupStatus,
  } = useAuth();
  const { appVersion } = useUpdates();

  const [portalRole, setPortalRole] = useState<'admin' | 'employee'>('admin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [firstName, setFirstName] = useState('System');
  const [lastName, setLastName] = useState('Administrator');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const [serverModalOpen, setServerModalOpen] = useState(false);
  const [serverUrlInput, setServerUrlInput] = useState(() => getConfiguredServerUrl());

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

  const handleSaveServerUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    setConfiguredServerUrl(serverUrlInput);
    setServerModalOpen(false);
    await refreshSetupStatus();
  };

  return (
    <div className="bg-apricot-texture flex min-h-screen flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-[440px] rounded-3xl border border-white/80 bg-white px-8 py-9 shadow-[0_24px_60px_-18px_rgba(124,45,18,0.26)]">
        <div className="flex items-start justify-between gap-4">
          <div className="flex-1 text-center pl-14">
            <h1 className="font-display text-2xl font-bold tracking-tight text-zinc-950">
              salaryall
            </h1>
            <p className="mt-1 text-xs font-medium text-zinc-600">
              Sign in to manage payroll &amp; compensation
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setServerUrlInput(getConfiguredServerUrl());
              setServerModalOpen(true);
            }}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E5E2DC] bg-[#FAF8F5] px-2.5 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:border-[#CDCED1] hover:bg-[#F1F1F1]"
            title="Configure Backend API Server URL"
          >
            <Server className="h-3.5 w-3.5 text-[#FF6B35]" />
            Server
          </button>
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
                  Could not connect to{' '}
                  <span className="font-mono font-medium">
                    {getConfiguredServerUrl() || 'local API'}
                  </span>
                  . Start your backend Express server or click Server above to point to your LAN/VPS
                  API URL.
                </p>
                <div className="mt-2.5 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => refreshSetupStatus()}
                    className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-medium text-amber-900 hover:bg-amber-100"
                  >
                    <RefreshCw className="h-3 w-3" />
                    Retry Connection
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setServerUrlInput(getConfiguredServerUrl());
                      setServerModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg bg-[#FF6B35] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-[#FE6733]"
                  >
                    <Server className="h-3 w-3" />
                    Configure Server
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
                      ? 'bg-[#FF6B35] text-white shadow-sm'
                      : 'border border-[#FF6B35] bg-white text-zinc-900 hover:bg-[#FEE8E3]/50'
                  }`}
                >
                  Admin
                </button>
                <button
                  type="button"
                  onClick={() => setPortalRole('employee')}
                  className={`rounded-xl px-4 py-2.5 text-sm font-semibold whitespace-nowrap transition-colors ${
                    portalRole === 'employee'
                      ? 'bg-[#FF6B35] text-white shadow-sm'
                      : 'border border-[#FF6B35] bg-white text-zinc-900 hover:bg-[#FEE8E3]/50'
                  }`}
                >
                  Employee
                </button>
              </div>
            )}

            {error && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
                {error}
              </div>
            )}

            {needsAdminSetup && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-zinc-800">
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
                  <label className="mb-1.5 block text-xs font-semibold text-zinc-800">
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
              <label className="mb-1.5 block text-xs font-semibold text-zinc-800">Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={
                  needsAdminSetup || portalRole === 'admin'
                    ? 'Enter your admin email'
                    : 'Enter your employee email'
                }
                required
                className="input-modern w-full rounded-xl px-3.5 py-2.5 text-sm placeholder:text-zinc-500"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-zinc-800">
                {needsAdminSetup ? 'Create Password (min 8 chars)' : 'Password'}
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                minLength={needsAdminSetup ? 8 : 1}
                placeholder="Enter your password"
                required
                className="input-modern w-full rounded-xl px-3.5 py-2.5 text-sm placeholder:text-zinc-500"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="mt-2 inline-flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[#FF6B35] px-4 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#FE6733] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF6B35] disabled:opacity-50"
            >
              <Lock className="h-4 w-4" />
              {submitting
                ? 'Authenticating...'
                : needsAdminSetup
                  ? 'Initialize Admin Account'
                  : 'Log In'}
            </button>

            <div className="space-y-1.5 pt-3 text-center text-[11px] text-zinc-500">
              <div>
                {storageMode === 'sqlite' ? 'SQLite Database' : 'Relational Store'} ·{' '}
                {getConfiguredServerUrl() || 'Local Integrated API'} · v{appVersion}
              </div>
              <div>
                <a
                  href="https://github.com/suminalaksam-art/salaryall/releases/latest"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-[#C94518] hover:underline"
                >
                  Download Desktop Installers (Windows · Linux · macOS)
                </a>
              </div>
            </div>
          </form>
        )}
      </div>

      {/* Server URL Settings Modal */}
      {serverModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/40 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#E5E2DC] bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-[#E5E2DC] px-5 py-4">
              <h2 className="font-display text-base font-semibold text-zinc-900">
                Backend Server Settings
              </h2>
              <button
                type="button"
                onClick={() => setServerModalOpen(false)}
                className="rounded-lg p-1.5 text-zinc-500 hover:bg-[#F1F1F1]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveServerUrl} className="space-y-4 px-5 py-5">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-zinc-800">
                  Express API Base URL
                </label>
                <input
                  type="text"
                  value={serverUrlInput}
                  onChange={(e) => setServerUrlInput(e.target.value)}
                  placeholder="http://127.0.0.1:5000 (built-in desktop server)"
                  className="input-modern font-mono w-full rounded-xl px-3.5 py-2.5 text-xs"
                />
                <p className="mt-1.5 text-xs text-zinc-500">
                  The desktop app runs its own built-in SQLite server automatically. Only change
                  this if connecting to a shared office LAN or VPS server (e.g.,{' '}
                  <span className="font-mono">http://192.168.1.50:5000</span>).
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E2DC] pt-4">
                <button
                  type="button"
                  onClick={async () => {
                    const builtIn = resetToEmbeddedServer();
                    setServerUrlInput(builtIn);
                    setServerModalOpen(false);
                    await refreshSetupStatus();
                  }}
                  className="whitespace-nowrap rounded-lg border border-[#CDCED1] bg-[#F4F4F5] px-3 py-2 text-xs font-medium text-zinc-800 hover:bg-[#E2E2E2]"
                >
                  Use Built-In Server
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setServerModalOpen(false)}
                    className="whitespace-nowrap rounded-lg border border-[#CDCED1] px-3.5 py-2 text-xs font-medium text-zinc-700 hover:bg-[#F4F4F5]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="whitespace-nowrap rounded-lg bg-[#FF6B35] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#FE6733]"
                  >
                    Save &amp; Reconnect
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
