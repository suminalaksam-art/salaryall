import React from 'react';
import { ArrowDownToLine, CheckCircle2, ExternalLink, RefreshCw, RotateCw, X } from 'lucide-react';
import { useUpdates } from '../context/UpdateContext';

const RELEASES_URL = 'https://github.com/suminalaksam-art/salaryall/releases/latest';

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 MB';
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const UpdateBanner: React.FC = () => {
  const { status, bannerDismissed, dismissBanner, openModal } = useUpdates();

  if (bannerDismissed) return null;
  if (status.state !== 'available' && status.state !== 'downloaded') return null;

  return (
    <div className="flex items-center justify-between gap-4 border-b border-[#A7F3D0] bg-[#ECFDF5] px-6 py-2.5 text-xs text-[#0F172A]">
      <div className="flex items-center gap-2 font-medium">
        <ArrowDownToLine className="h-4 w-4 shrink-0 text-[#10B981]" />
        <span>
          {status.state === 'downloaded'
            ? `Version v${status.version} is ready to install.`
            : `Desktop update v${status.version} is available.`}
        </span>
      </div>
      <div className="flex shrink-0 items-center gap-3">
        <button
          type="button"
          onClick={openModal}
          className="font-semibold text-[#047857] underline hover:text-[#10B981] whitespace-nowrap"
        >
          {status.state === 'downloaded' ? 'Install Update' : 'Review & Download'}
        </button>
        <button
          type="button"
          onClick={dismissBanner}
          className="text-slate-600 hover:text-[#0F172A]"
          aria-label="Dismiss update banner"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
};

export const UpdateCenterModal: React.FC = () => {
  const {
    appVersion,
    status,
    modalOpen,
    closeModal,
    checkForUpdates,
    downloadUpdate,
    quitAndInstall,
  } = useUpdates();

  if (!modalOpen) return null;

  const percent = Math.min(100, Math.max(0, status.percent || 0));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="update-modal-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-[#E2E8F0] bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-4">
          <div>
            <h2 id="update-modal-title" className="font-display text-base font-semibold text-[#0F172A]">
              Desktop Release &amp; Installers
            </h2>
            <p className="font-mono text-xs text-slate-500">Installed Version: v{appVersion}</p>
          </div>
          <button
            type="button"
            onClick={closeModal}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-[#F8FAFC] hover:text-[#0F172A]"
            aria-label="Close update center"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 px-5 py-5 text-sm">
          <div className="rounded-xl bg-[#F8FAFC] p-4">
            <div className="font-medium text-[#0F172A]">
              {status.state === 'idle' && 'Ready to check for new releases'}
              {status.state === 'checking' && 'Checking GitHub Releases...'}
              {status.state === 'available' && `New Release Available: v${status.version}`}
              {status.state === 'not-available' && 'Application is up to date'}
              {status.state === 'downloading' && 'Downloading Installer Package...'}
              {status.state === 'downloaded' && `v${status.version} Ready to Install`}
              {status.state === 'dev-disabled' && 'Web / Preview Mode'}
              {status.state === 'error' && 'Update Check Error'}
            </div>
            <p className="mt-1 text-xs text-slate-600">
              {status.message || 'Check for verified installer releases published via GitHub Actions.'}
            </p>

            {status.releaseNotes && (
              <div className="mt-3 whitespace-pre-line border-t border-[#E2E8F0] pt-2 text-xs text-slate-600">
                {status.releaseNotes}
              </div>
            )}
          </div>

          {status.state === 'downloading' && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between font-mono text-xs text-slate-600">
                <span>
                  {formatBytes(status.transferred || 0)} / {formatBytes(status.total || 0)}
                </span>
                <span>
                  {percent}% · {formatBytes(status.bytesPerSecond || 0)}/s
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full bg-[#34D399] transition-all duration-150"
                  style={{ width: `${percent}%` }}
                />
              </div>
            </div>
          )}

          <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
            <div className="text-xs font-semibold text-[#0F172A]">
              Download Desktop Installers (GitHub Releases)
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Built automatically after every commit to <span className="font-mono">main</span> for
              Windows, Linux, and macOS.
            </p>
            <div className="mt-3 grid grid-cols-3 gap-2">
              <a
                href={RELEASES_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1 whitespace-nowrap rounded-lg border border-[#E2E8F0] px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-[#F8FAFC]"
              >
                Windows .exe
                <ExternalLink className="h-3 w-3 text-slate-400" />
              </a>
              <a
                href={RELEASES_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1 whitespace-nowrap rounded-lg border border-[#E2E8F0] px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-[#F8FAFC]"
              >
                Linux .AppImage
                <ExternalLink className="h-3 w-3 text-slate-400" />
              </a>
              <a
                href={RELEASES_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1 whitespace-nowrap rounded-lg border border-[#E2E8F0] px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-[#F8FAFC]"
              >
                macOS .dmg
                <ExternalLink className="h-3 w-3 text-slate-400" />
              </a>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t border-[#E2E8F0] px-5 py-4">
          <button
            type="button"
            onClick={closeModal}
            className="whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-[#F8FAFC]"
          >
            Close
          </button>

          {(status.state === 'idle' ||
            status.state === 'not-available' ||
            status.state === 'dev-disabled' ||
            status.state === 'error') && (
            <button
              type="button"
              onClick={checkForUpdates}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#10B981] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#059669]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Check Now
            </button>
          )}

          {status.state === 'available' && (
            <button
              type="button"
              onClick={downloadUpdate}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#10B981] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#059669]"
            >
              <ArrowDownToLine className="h-3.5 w-3.5" />
              Download Update
            </button>
          )}

          {status.state === 'downloaded' && (
            <button
              type="button"
              onClick={quitAndInstall}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#047857] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#065F46]"
            >
              <RotateCw className="h-3.5 w-3.5" />
              Restart &amp; Install Now
            </button>
          )}

          {status.state === 'checking' && (
            <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
              <CheckCircle2 className="h-3.5 w-3.5 animate-spin text-[#10B981]" />
              Checking...
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
