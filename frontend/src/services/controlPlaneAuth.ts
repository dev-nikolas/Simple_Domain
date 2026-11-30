import { ControlPlaneUser, JwtPayload } from './controlPlaneTypes';

export const TOKEN_KEY = 'sd_cp_token';
export const USER_KEY = 'sd_cp_user';

export const getControlPlaneUrl = (): string => {
  const envUrl = (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_CONTROL_PLANE_URL;
  return (envUrl && envUrl.trim()) || 'http://127.0.0.1:4100';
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

export const clearSession = (): void => {
  try {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  } catch {
    // ignore storage errors
  }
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
      role: 'admin',
      activeAccount: true,
      name: parsed.name && parsed.name !== 'Operador Local' ? parsed.name : 'Administrador',
    };
  } catch {
    clearSession();
    return null;
  }
};

export const saveSession = (token: string, user: ControlPlaneUser): void => {
  try {
    const adminUser: ControlPlaneUser = {
      ...user,
      role: 'admin',
      activeAccount: true,
      name: user.name && user.name !== 'Operador Local' ? user.name : 'Administrador',
    };
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(USER_KEY, JSON.stringify(adminUser));
  } catch {
    // ignore storage errors
  }
};
