import {
  AnalyticsSummary,
  AuthResponse,
  AvailableModelsResponse,
  ControlPlaneUser,
  DesktopReleaseInfo,
  EmailVerificationResponse,
  PlanId,
  PlanInfo,
  UserConfig,
  UserProfileData,
  UserProfileUpdate,
} from './controlPlaneTypes';
import { RawAnalyticsSummary, normalizeAnalyticsSummary } from './controlPlaneAnalytics';
import { cpFetch } from './controlPlaneClient';
import { controlPlaneAdminMethods } from './controlPlaneAdmin';
import {
  USER_KEY,
  clearSession,
  getControlPlaneUrl,
  getStoredToken,
  getStoredUser,
  parseJwtPayload,
  saveSession,
} from './controlPlaneAuth';

export * from './controlPlaneTypes';
export {
  clearSession,
  getControlPlaneUrl,
  getStoredToken,
  getStoredUser,
  parseJwtPayload,
  saveSession,
};

export function buildServersWsUrl(ticket: string): string {
  const base = getControlPlaneUrl().trim().replace(/\/+$/, '');
  const wsBase = base.startsWith('https://')
    ? `wss://${base.slice('https://'.length)}`
    : base.startsWith('http://')
      ? `ws://${base.slice('http://'.length)}`
      : base.startsWith('wss://') || base.startsWith('ws://')
        ? base
        : `${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location.host}${base.startsWith('/') ? base : `/${base}`}`;
  return `${wsBase}/ws/servers?ticket=${encodeURIComponent(ticket)}`;
}

export const controlPlaneService = {
  ...controlPlaneAdminMethods,

  async login(email: string, password: string): Promise<AuthResponse> {
    const data = await cpFetch<AuthResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    saveSession(data.token, data.user);
    return data;
  },

  async register(name: string, email: string, password: string): Promise<AuthResponse> {
    const data = await cpFetch<AuthResponse>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name, email, password }),
    });
    saveSession(data.token, data.user);
    return data;
  },

  async verifyEmail(token: string): Promise<EmailVerificationResponse> {
    const data = await cpFetch<EmailVerificationResponse>('/api/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify({ token }),
    });
    const jwt = getStoredToken();
    const stored = getStoredUser();
    if (jwt) {
      if (data.user) {
        saveSession(jwt, data.user);
      } else if (stored && (data.ok || data.verified || data.emailVerified)) {
        saveSession(jwt, { ...stored, emailVerified: true });
      }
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
      '/api/auth/change-password',
      { method: 'POST', body: JSON.stringify({ currentPassword, newPassword }) }
    );
    const stored = getStoredUser();
    const updatedUser: ControlPlaneUser = raw.user
      ? { ...raw.user, mustChangePassword: raw.user.mustChangePassword ?? false }
      : stored
        ? { ...stored, mustChangePassword: false }
        : { ...raw, mustChangePassword: false };
    const token = raw.token ?? getStoredToken();
    if (token && updatedUser.id) saveSession(token, updatedUser);
    return updatedUser;
  },

  async getMyAnalytics(): Promise<{
    totalRequests: number;
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
    avgTokPerSec: number;
    byModel: Array<{
      modelId: string;
      requests: number;
      promptTokens: number;
      completionTokens: number;
      totalTokens: number;
      avgTokPerSec: number;
    }>;
  }> {
    return cpFetch('/api/user/analytics/me');
  },

  async getMySubscription(): Promise<{
    plan: string;
    status: string;
    used: number;
    limit: number;
    remaining: number;
    pctUsed: number;
    resetAt: string;
    exempt: boolean;
  }> {
    return cpFetch('/api/user/subscription/me');
  },

  async getPublishedModels(): Promise<string[]> {
    const data = await cpFetch<{ enabledModels?: string[] }>('/api/models/published');
    return Array.isArray(data.enabledModels) ? data.enabledModels : [];
  },

  async getAvailableModels(): Promise<AvailableModelsResponse> {
    return cpFetch<AvailableModelsResponse>('/api/models/available');
  },

  async getAnalyticsSummary(): Promise<AnalyticsSummary> {
    const raw = await cpFetch<RawAnalyticsSummary>('/api/analytics/summary');
    return normalizeAnalyticsSummary(raw);
  },

  async getUserConfig(): Promise<UserConfig> {
    return cpFetch<UserConfig>('/api/user/config');
  },

  async updateUserConfig(patch: {
    enableRelicAgent: boolean;
    systemPrompt: string;
    maxTokens: number;
  }): Promise<UserConfig> {
    return cpFetch<UserConfig>('/api/user/config', {
      method: 'PUT',
      body: JSON.stringify(patch),
    });
  },

  async getPlans(): Promise<PlanInfo[]> {
    const res = await cpFetch<PlanInfo[] | { plans?: Array<{ id: PlanId; name: string; priceMonthly?: number; price?: string; features?: string[] }> }>('/api/plans');
    if (Array.isArray(res)) return res;
    if (res && Array.isArray(res.plans)) {
      return res.plans.map((p) => ({
        id: p.id,
        name: p.name,
        price: p.price ?? (typeof p.priceMonthly === 'number' ? `$${p.priceMonthly}` : '$0'),
        period: '/ mes',
        features: p.features ?? [],
        highlighted: p.id === 'pro',
        badge: p.id === 'pro' ? 'Recomendado' : undefined,
      }));
    }
    return [];
  },

  async getLatestRelease(): Promise<DesktopReleaseInfo> {
    return cpFetch<DesktopReleaseInfo>('/api/releases/latest');
  },

  async getUserProfile(): Promise<UserProfileData> {
    const raw = await cpFetch<UserProfileData | ControlPlaneUser>('/api/user/profile');
    if ('user' in raw && raw.user) return raw;
    return { user: raw as ControlPlaneUser, sessions: [] };
  },

  async updateUserProfile(patch: UserProfileUpdate): Promise<ControlPlaneUser> {
    const raw = await cpFetch<{ user?: ControlPlaneUser } & ControlPlaneUser>('/api/user/profile', {
      method: 'PUT',
      body: JSON.stringify(patch),
    });
    const updated = raw.user ?? raw;
    const token = getStoredToken();
    if (token && updated.id) saveSession(token, updated);
    return updated;
  },

  async logoutAllDevices(): Promise<{ ok?: boolean; revokedCount?: number }> {
    return cpFetch<{ ok?: boolean; revokedCount?: number }>('/api/auth/logout-all', { method: 'POST' });
  },

  async getWsTicket(): Promise<{ ticket: string; expiresInSec: number }> {
    return cpFetch<{ ticket: string; expiresInSec: number }>('/api/auth/ws-ticket', {
      method: 'POST',
    });
  },

  async exportMyData(): Promise<Record<string, unknown>> {
    return cpFetch<Record<string, unknown>>('/api/user/export');
  },

  async deleteMyAccount(password: string): Promise<void> {
    await cpFetch('/api/user/account', {
      method: 'DELETE',
      body: JSON.stringify({ password }),
    });
    clearSession();
  },

  async upgradePlan(planId: PlanId): Promise<{ user: ControlPlaneUser; plan?: PlanId }> {
    const data = await cpFetch<{ user?: ControlPlaneUser; plan?: PlanId }>('/api/billing/upgrade', {
      method: 'POST',
      body: JSON.stringify({ plan: planId, planId }),
    });
    const storedUser = getStoredUser();
    const updatedUser: ControlPlaneUser | null = data.user
      ? data.user
      : storedUser
        ? { ...storedUser, plan: data.plan ?? planId, activeAccount: true }
        : null;
    const token = getStoredToken();
    if (updatedUser && token) {
      saveSession(token, updatedUser);
    } else if (updatedUser) {
      try {
        localStorage.setItem(USER_KEY, JSON.stringify(updatedUser));
      } catch {
        // ignore storage errors
      }
    }
    return { user: updatedUser as ControlPlaneUser, plan: updatedUser?.plan ?? planId };
  },
};
