import axios from 'axios';

const SERVER_URL_KEY = 'salaryall_server_url';

// Token is kept strictly in JS memory (never in localStorage or sessionStorage)
let inMemoryToken: string | null = null;
let embeddedServerDefaultUrl: string | null = null;

export function setAuthToken(token: string | null) {
  inMemoryToken = token;
}

export function getAuthToken(): string | null {
  return inMemoryToken;
}

export function getDefaultServerUrl(): string {
  // Packaged Electron loads from file:// and runs its own embedded Express + SQLite server
  if (typeof window !== 'undefined' && window.location.protocol === 'file:') {
    return embeddedServerDefaultUrl || 'http://127.0.0.1:5000';
  }
  // Browser / AI Studio / Vite dev uses same-origin proxy (/api)
  return '';
}

export function hasCustomServerUrl(): boolean {
  try {
    const saved = localStorage.getItem(SERVER_URL_KEY);
    return saved !== null && saved.trim().length > 0;
  } catch {
    return false;
  }
}

export function setEmbeddedServerDefault(url: string | null) {
  if (!url) return;
  embeddedServerDefaultUrl = url.trim().replace(/\/+$/, '');
  if (!hasCustomServerUrl() && typeof window !== 'undefined' && window.location.protocol === 'file:') {
    api.defaults.baseURL = `${embeddedServerDefaultUrl}/api`;
  }
}

export function resetToEmbeddedServer(): string {
  try {
    localStorage.removeItem(SERVER_URL_KEY);
  } catch {
    // Ignore storage remove failure
  }
  const target = getDefaultServerUrl();
  api.defaults.baseURL = target ? `${target}/api` : '/api';
  return target;
}

export function getConfiguredServerUrl(): string {
  try {
    const saved = localStorage.getItem(SERVER_URL_KEY);
    if (saved !== null && saved.trim().length > 0) return saved;
  } catch {
    // Ignore storage read failure
  }
  return getDefaultServerUrl();
}

export function setConfiguredServerUrl(url: string): string {
  const cleaned = url.trim().replace(/\/+$/, '');
  try {
    if (cleaned) {
      localStorage.setItem(SERVER_URL_KEY, cleaned);
    } else {
      localStorage.removeItem(SERVER_URL_KEY);
    }
  } catch {
    // Ignore storage write failure
  }
  const effective = cleaned || getDefaultServerUrl();
  api.defaults.baseURL = effective ? `${effective}/api` : '/api';
  return effective;
}

export const api = axios.create({
  baseURL: getConfiguredServerUrl() ? `${getConfiguredServerUrl()}/api` : '/api',
  timeout: 15000,
});

let unauthorizedHandler: ((message: string) => void) | null = null;

export function setUnauthorizedHandler(handler: ((message: string) => void) | null) {
  unauthorizedHandler = handler;
}

api.interceptors.request.use((config) => {
  if (inMemoryToken) {
    config.headers.Authorization = `Bearer ${inMemoryToken}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (axios.isAxiosError(error) && error.response?.status === 401) {
      const reqUrl = String(error.config?.url || '');
      const isPublicAuthCall =
        reqUrl.includes('/auth/login') ||
        reqUrl.includes('/auth/bootstrap-admin') ||
        reqUrl.includes('/auth/setup-status');
      if (!isPublicAuthCall && inMemoryToken) {
        inMemoryToken = null;
        unauthorizedHandler?.('Your session expired. Please sign in again.');
      }
    }
    return Promise.reject(error);
  }
);

export function formatMoney(amount: number | string | null | undefined): string {
  const num = Number(amount || 0);
  return `NPR ${num.toLocaleString('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
}

export function extractErrorMessage(err: unknown, fallback = 'Request failed'): string {
  if (axios.isAxiosError(err)) {
    const data = err.response?.data as { error?: string } | undefined;
    if (data?.error) return data.error;
    if (err.message) return err.message;
  }
  if (err instanceof Error) return err.message;
  return fallback;
}
