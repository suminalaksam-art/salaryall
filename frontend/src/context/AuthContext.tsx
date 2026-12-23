import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  api,
  extractErrorMessage,
  setAuthToken,
  setEmbeddedServerDefault,
  setUnauthorizedHandler,
} from '../services/api';
import { AuthUser } from '../types/api';

interface AuthContextValue {
  user: AuthUser | null;
  needsAdminSetup: boolean;
  storageMode: string;
  loading: boolean;
  connectionError: string | null;
  sessionNotice: string | null;
  clearSessionNotice: () => void;
  refreshSetupStatus: () => Promise<void>;
  login: (identifier: string, password: string, selectedRole: 'admin' | 'employee') => Promise<void>;
  bootstrapAdmin: (payload: {
    email: string;
    password: string;
    firstName: string;
    lastName: string;
  }) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [needsAdminSetup, setNeedsAdminSetup] = useState(false);
  const [storageMode, setStorageMode] = useState('sqlite');
  const [loading, setLoading] = useState(true);
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);

  useEffect(() => {
    setUnauthorizedHandler((msg) => {
      setAuthToken(null);
      setUser(null);
      setSessionNotice(msg);
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  const refreshSetupStatus = useCallback(async () => {
    setLoading(true);
    setConnectionError(null);
    try {
      if (window.electronAPI?.getLocalServerUrl) {
        const localUrl = await window.electronAPI.getLocalServerUrl();
        if (localUrl) {
          setEmbeddedServerDefault(localUrl);
        }
      }
      const res = await api.get<{ needsAdminSetup: boolean; storageMode: string }>(
        '/auth/setup-status'
      );
      setNeedsAdminSetup(Boolean(res.data.needsAdminSetup));
      setStorageMode(res.data.storageMode || 'sqlite');
    } catch (err) {
      setConnectionError(
        extractErrorMessage(err, 'Cannot reach the payroll backend API server.')
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshSetupStatus();
  }, [refreshSetupStatus]);

  const login = async (
    identifier: string,
    password: string,
    selectedRole: 'admin' | 'employee'
  ) => {
    try {
      const res = await api.post<{ token: string; user: AuthUser }>('/auth/login', {
        identifier: identifier.trim(),
        password,
        selectedRole,
      });
      setAuthToken(res.data.token);
      setUser(res.data.user);
      setNeedsAdminSetup(false);
      setConnectionError(null);
      setSessionNotice(null);
    } catch (err) {
      throw new Error(extractErrorMessage(err, 'Invalid credentials'));
    }
  };

  const bootstrapAdmin = async (payload: {
    email: string;
    password: string;
    firstName: string;
    lastName: string;
  }) => {
    try {
      const res = await api.post<{ token: string; user: AuthUser }>(
        '/auth/bootstrap-admin',
        payload
      );
      setAuthToken(res.data.token);
      setUser(res.data.user);
      setNeedsAdminSetup(false);
      setConnectionError(null);
      setSessionNotice(null);
    } catch (err) {
      throw new Error(extractErrorMessage(err, 'Unable to initialize admin account'));
    }
  };

  const logout = () => {
    setAuthToken(null);
    setUser(null);
    setSessionNotice(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        needsAdminSetup,
        storageMode,
        loading,
        connectionError,
        sessionNotice,
        clearSessionNotice: () => setSessionNotice(null),
        refreshSetupStatus,
        login,
        bootstrapAdmin,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
