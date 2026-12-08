import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, extractErrorMessage, setAuthToken } from '../services/api';
import { AuthUser } from '../types/api';

interface AuthContextValue {
  user: AuthUser | null;
  needsAdminSetup: boolean;
  storageMode: string;
  loading: boolean;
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
  const [storageMode, setStorageMode] = useState('mysql');
  const [loading, setLoading] = useState(true);

  const refreshSetupStatus = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get<{ needsAdminSetup: boolean; storageMode: string }>(
        '/auth/setup-status'
      );
      setNeedsAdminSetup(Boolean(res.data.needsAdminSetup));
      setStorageMode(res.data.storageMode || 'mysql');
    } catch {
      // Keep current state if server URL is temporarily unreachable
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
