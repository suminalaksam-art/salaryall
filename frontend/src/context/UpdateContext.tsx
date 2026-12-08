import React, { createContext, useContext, useEffect, useState } from 'react';
import { UpdateStatusPayload } from '../types/api';

interface UpdateContextValue {
  appVersion: string;
  status: UpdateStatusPayload;
  modalOpen: boolean;
  bannerDismissed: boolean;
  openModal: () => void;
  closeModal: () => void;
  dismissBanner: () => void;
  checkForUpdates: () => Promise<void>;
  downloadUpdate: () => Promise<void>;
  quitAndInstall: () => Promise<void>;
}

const UpdateContext = createContext<UpdateContextValue | null>(null);

export const UpdateProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [appVersion, setAppVersion] = useState('1.0.0');
  const [status, setStatus] = useState<UpdateStatusPayload>({ state: 'idle' });
  const [modalOpen, setModalOpen] = useState(false);
  const [bannerDismissed, setBannerDismissed] = useState(false);

  useEffect(() => {
    let unsubscribe = () => {};
    if (window.electronAPI) {
      window.electronAPI
        .getAppVersion()
        .then((v) => setAppVersion(v || '1.0.0'))
        .catch(() => {});
      unsubscribe = window.electronAPI.onUpdateStatus((payload) => {
        setStatus(payload);
        if (payload.state === 'available') {
          setBannerDismissed(false);
        }
      });
    }
    return () => unsubscribe();
  }, []);

  const checkForUpdates = async () => {
    setModalOpen(true);
    if (!window.electronAPI) {
      setStatus({
        state: 'dev-disabled',
        version: appVersion,
        message: 'Running in web preview mode. Auto-updater is active inside the packaged desktop installer.',
      });
      return;
    }
    setStatus({ state: 'checking', message: 'Checking GitHub Releases for updates...' });
    await window.electronAPI.checkForUpdates();
  };

  const downloadUpdate = async () => {
    if (!window.electronAPI) return;
    setStatus((prev) => ({
      ...prev,
      state: 'downloading',
      percent: prev.percent ?? 0,
      message: 'Starting download...',
    }));
    await window.electronAPI.downloadUpdate();
  };

  const quitAndInstall = async () => {
    if (!window.electronAPI) return;
    await window.electronAPI.quitAndInstall();
  };

  return (
    <UpdateContext.Provider
      value={{
        appVersion,
        status,
        modalOpen,
        bannerDismissed,
        openModal: () => setModalOpen(true),
        closeModal: () => setModalOpen(false),
        dismissBanner: () => setBannerDismissed(true),
        checkForUpdates,
        downloadUpdate,
        quitAndInstall,
      }}
    >
      {children}
    </UpdateContext.Provider>
  );
};

export function useUpdates() {
  const ctx = useContext(UpdateContext);
  if (!ctx) throw new Error('useUpdates must be used inside UpdateProvider');
  return ctx;
}
