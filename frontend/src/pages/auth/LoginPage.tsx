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
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-12">
      <div className="w-full max-w-md rounded-lg border border-slate-200 bg-white p-8">
        <div className="flex items-start justify-between border-b border-slate-200 pb-5">
          <div>
            <div className="font-display text-2xl font-bold tracking-tight text-slate-900">
              salaryall
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Desktop Payroll & Compensation System · v{appVersion}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setServerUrlInput(getConfiguredServerUrl());
              setServerModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
            title="Configure Backend API Server URL"
          >
            <Server className="h-3.5 w-3.5 text-slate-500" />
            Server
          </button>
        </div>

        {loading ? (
          <div className="py-10 text-center text-sm text-slate-500">
            Connecting to payroll API...
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            {connectionError ? (
              <div className="rounded-md border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-950">
                <div className="flex items-center gap-1.5 font-semibold">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" />
                  Backend Server Unreachable
                </div>
                <p className="mt-1 text-amber-800">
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
                    className="inline-flex items-center gap-1 rounded border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-medium text-amber-900 hover:bg-amber-100"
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
                    className="inline-flex items-center gap-1 rounded bg-amber-800 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-amber-900"
                  >
                    <Server className="h-3 w-3" />
                    Configure Server
                  </button>
                </div>
              </div>
            ) : needsAdminSetup ? (
              <div className="rounded-md border border-teal-200 bg-teal-50 p-3.5 text-xs text-teal-950">
                <div className="flex items-center gap-1.5 font-semibold">
                  <ShieldCheck className="h-4 w-4 text-teal-800" />
                  First-Run Administrator Setup
                </div>
                <p className="mt-1 text-teal-800">
                  No administrator account exists yet. Create your organization&apos;s primary
                  admin credentials to initialize payroll access.
                </p>
              </div>
            ) : (
              <div className="text-sm font-medium text-slate-700">
                Sign in with your organization credentials
              </div>
            )}

            {error && (
              <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {error}
              </div>
            )}

            {needsAdminSetup && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    First Name
                  </label>
                  <input
                    type="text"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    required
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Last Name
                  </label>
                  <input
                    type="text"
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    required
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Work Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@company.com"
                required
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                {needsAdminSetup ? 'Create Password (min 8 chars)' : 'Password'}
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                minLength={needsAdminSetup ? 8 : 1}
                placeholder="••••••••"
                required
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-teal-800 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-teal-900 disabled:opacity-50"
            >
              <Lock className="h-4 w-4" />
              {submitting
                ? 'Authenticating...'
                : needsAdminSetup
                  ? 'Initialize Admin Account'
                  : 'Sign In'}
            </button>

            <div className="space-y-1.5 pt-2 text-center text-[11px] text-slate-500">
              <div>
                Mode: {storageMode === 'sqlite' ? 'SQLite Database' : 'Relational Store'} ·{' '}
                {getConfiguredServerUrl() || 'Local Integrated API'}
              </div>
              <div>
                <a
                  href="https://github.com/suminalaksam-art/salaryall/releases/latest"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-teal-800 hover:underline"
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-lg border border-slate-200 bg-white">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <h2 className="text-base font-semibold text-slate-900">Backend Server Settings</h2>
              <button
                type="button"
                onClick={() => setServerModalOpen(false)}
                className="rounded-md p-1 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveServerUrl} className="space-y-4 px-5 py-5">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Express API Base URL
                </label>
                <input
                  type="text"
                  value={serverUrlInput}
                  onChange={(e) => setServerUrlInput(e.target.value)}
                  placeholder="http://127.0.0.1:5000 (built-in desktop server)"
                  className="font-mono w-full rounded-md border border-slate-300 px-3 py-2 text-xs focus:border-teal-700 focus:outline-none"
                />
                <p className="mt-1.5 text-xs text-slate-500">
                  The desktop app runs its own built-in SQLite server automatically. Only change
                  this if connecting to a shared office LAN or VPS server (e.g.,{' '}
                  <span className="font-mono">http://192.168.1.50:5000</span>).
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={async () => {
                    const builtIn = resetToEmbeddedServer();
                    setServerUrlInput(builtIn);
                    setServerModalOpen(false);
                    await refreshSetupStatus();
                  }}
                  className="rounded-md border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
                >
                  Use Built-In Server
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setServerModalOpen(false)}
                    className="rounded-md border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="rounded-md bg-teal-800 px-3.5 py-2 text-xs font-medium text-white hover:bg-teal-900"
                  >
                    Save & Reconnect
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
