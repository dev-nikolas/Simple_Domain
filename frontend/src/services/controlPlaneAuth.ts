import { ControlPlaneUser, JwtPayload } from './controlPlaneTypes';
import { resolveDynamicControlPlaneUrl } from '../utils/connectionTopology';

export const TOKEN_KEY = 'sd_cp_token';
export const USER_KEY = 'sd_cp_user';

export const getControlPlaneUrl = (): string => {
  const envUrl = (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_CONTROL_PLANE_URL;
  return resolveDynamicControlPlaneUrl(envUrl);
};

export function parseJwtPayload(token: string): JwtPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length < 2) return null;
    const base64 = parts[0].includes('{') || parts.length === 2 ? parts[0] : parts[1];
    const normalized = base64.replace(/-/g, '+').replace(/_/g, '/');
    const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
    const json = atob(padded);
    return JSON.parse(json) as JwtPayload;
  } catch {
    return null;
  }
}

export const AUTH_BROADCAST_CHANNEL = 'relic_auth';

function broadcastAuthEvent(type: 'logout' | 'session_updated'): void {
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel(AUTH_BROADCAST_CHANNEL);
      ch.postMessage({ type });
      ch.close();
    }
  } catch {
    // ignore BroadcastChannel errors
  }
}

export const clearSession = (): void => {
  try {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  } catch {
    // ignore storage errors
  }
  broadcastAuthEvent('logout');
};

export const getStoredToken = (): string | null => {
  try {
    const token = localStorage.getItem(TOKEN_KEY);
    if (!token) return null;
    const payload = parseJwtPayload(token);
    if (payload?.exp && payload.exp * 1000 < Date.now()) {
      clearSession();
      return null;
    }
    return token;
  } catch {
    return null;
  }
};

export const getStoredUser = (): ControlPlaneUser | null => {
  try {
    const token = getStoredToken();
    if (!token) {
      clearSession();
      return null;
    }
    const raw = localStorage.getItem(USER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ControlPlaneUser;
    return {
      ...parsed,
      role: parsed.role ?? 'user',
      activeAccount: parsed.activeAccount ?? true,
    };
  } catch {
    clearSession();
    return null;
  }
};

function isQuotaExceeded(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { name?: string; code?: number };
  return e.name === 'QuotaExceededError' || e.name === 'NS_ERROR_DOM_QUOTA_REACHED' || e.code === 22 || e.code === 1014;
}

export const saveSession = (token: string, user: ControlPlaneUser): void => {
  const normalizedUser: ControlPlaneUser = {
    ...user,
    role: user.role ?? 'user',
    activeAccount: user.activeAccount ?? true,
  };
  const serializedUser = JSON.stringify(normalizedUser);
  try {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(USER_KEY, serializedUser);
    broadcastAuthEvent('session_updated');
  } catch (err) {
    if (isQuotaExceeded(err)) {
      try {
        const removable: string[] = [];
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k && k.startsWith('relic_session_')) removable.push(k);
        }
        for (const k of removable.slice(0, 5)) localStorage.removeItem(k);
        localStorage.setItem(TOKEN_KEY, token);
        localStorage.setItem(USER_KEY, serializedUser);
        broadcastAuthEvent('session_updated');
      } catch {
        // ignore storage errors after cleanup attempt
      }
    }
  }
};
