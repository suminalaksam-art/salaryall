import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  api,
  extractErrorMessage,
  setAuthToken,
  setEmbeddedServerDefault,
} from '../services/api';
import { AuthUser } from '../types/api';

interface AuthContextValue {
  user: AuthUser | null;
  needsAdminSetup: boolean;
  storageMode: string;
  loading: boolean;
  connectionError: string | null;
  refreshSetupStatus: () => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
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

  const login = async (email: string, password: string) => {
    try {
      const res = await api.post<{ token: string; user: AuthUser }>('/auth/login', {
        email,
        password,
      });
      setAuthToken(res.data.token);
      setUser(res.data.user);
      setNeedsAdminSetup(false);
      setConnectionError(null);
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
    } catch (err) {
      throw new Error(extractErrorMessage(err, 'Unable to initialize admin account'));
    }
  };

  const logout = () => {
    setAuthToken(null);
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        needsAdminSetup,
        storageMode,
        loading,
        connectionError,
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
