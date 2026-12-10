import { AuthResponse, ControlPlaneUser, EmailVerificationResponse } from './controlPlaneTypes';
import { cpFetch } from './controlPlaneClient';
import { getStoredToken, getStoredUser, saveSession } from './controlPlaneAuth';

export const controlPlaneAuthApi = {
  async login(email: string, password: string): Promise<AuthResponse> {
    const data = await cpFetch<AuthResponse>('/api/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) });
    saveSession(data.token, data.user);
    return data;
  },
  async register(name: string, email: string, password: string): Promise<AuthResponse> {
    const data = await cpFetch<AuthResponse>('/api/auth/register', { method: 'POST', body: JSON.stringify({ name, email, password }) });
    saveSession(data.token, data.user);
    return data;
  },
  async verifyEmail(token: string): Promise<EmailVerificationResponse> {
    const data = await cpFetch<EmailVerificationResponse>('/api/auth/verify-email', { method: 'POST', body: JSON.stringify({ token }) });
    const jwt = getStoredToken();
    const stored = getStoredUser();
    if (jwt) {
      if (data.user) saveSession(jwt, data.user);
      else if (stored && (data.ok || data.verified || data.emailVerified)) saveSession(jwt, { ...stored, emailVerified: true });
    }
    return data;
  },
  async getMe(): Promise<ControlPlaneUser> {
    const raw = await cpFetch<{ user?: ControlPlaneUser } & ControlPlaneUser>('/api/auth/me');
    const user = raw.user ?? raw;
    const token = getStoredToken();
    if (token) saveSession(token, user);
    return user;
  },
  async changePassword(currentPassword: string, newPassword: string): Promise<ControlPlaneUser> {
    const raw = await cpFetch<{ ok?: boolean; token?: string; user?: ControlPlaneUser } & ControlPlaneUser>(
      '/api/auth/change-password', { method: 'POST', body: JSON.stringify({ currentPassword, newPassword }) }
    );
    const stored = getStoredUser();
    const updatedUser: ControlPlaneUser = raw.user ? { ...raw.user, mustChangePassword: raw.user.mustChangePassword ?? false } : stored ? { ...stored, mustChangePassword: false } : { ...raw, mustChangePassword: false };
    const token = raw.token ?? getStoredToken();
    if (token && updatedUser.id) saveSession(token, updatedUser);
    return updatedUser;
  },
  async logoutAllDevices(): Promise<{ ok?: boolean; revokedCount?: number }> {
    return cpFetch<{ ok?: boolean; revokedCount?: number }>('/api/auth/logout-all', { method: 'POST' });
  },
  async getWsTicket(): Promise<{ ticket: string; expiresInSec: number }> {
    return cpFetch<{ ticket: string; expiresInSec: number }>('/api/auth/ws-ticket', { method: 'POST' });
  },
};
