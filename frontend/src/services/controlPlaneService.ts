export type UserRole = 'admin' | 'analyst' | 'user';
export type PlanId = 'none' | 'pro' | 'enterprise';

export interface DesktopReleaseInfo {
  tag: string;
  windowsUrl: string;
  linuxUrl: string;
}

export interface ControlPlaneUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  activeAccount: boolean;
  plan?: PlanId;
  createdAt?: string;
  lastSeenAt?: string;
}

export interface PlanInfo {
  id: PlanId;
  name: string;
  price: string;
  period?: string;
  description?: string;
  features: string[];
  highlighted?: boolean;
  badge?: string;
}

export interface AuthResponse {
  token: string;
  user: ControlPlaneUser;
}

export interface ModelsPolicy {
  enabledModels: string[];
  globalRecommended: string[];
  recommendedByUser: Record<string, string[]>;
}

export interface AvailableModelsResponse {
  enabledModels: string[];
  recommended: string[];
}

export interface HfSearchItem {
  id: string;
  downloads?: number;
  likes?: number;
  recommendedQuant?: string;
  reason?: string;
}

export interface UserUsageSummary {
  userId: string;
  email?: string;
  name?: string;
  role?: UserRole;
  activeAccount: boolean;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  requestsCount: number;
  avgTokPerSec: number;
  avgLatencyMs: number;
}

export interface AnalyticsSummary {
  totalPromptTokens?: number;
  totalCompletionTokens?: number;
  totalTokens?: number;
  totalRequests?: number;
  avgTokPerSec?: number;
  avgLatencyMs?: number;
  activeUsersCount?: number;
  perUserUsage?: UserUsageSummary[];
  myUsage?: UserUsageSummary;
}

const TOKEN_KEY = 'sd_cp_token';
const USER_KEY = 'sd_cp_user';

export const getControlPlaneUrl = (): string => {
  const envUrl = (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_CONTROL_PLANE_URL;
  return (envUrl && envUrl.trim()) || 'http://127.0.0.1:4100';
};

export const getStoredToken = (): string | null => {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
};

export const getStoredUser = (): ControlPlaneUser | null => {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? (JSON.parse(raw) as ControlPlaneUser) : null;
  } catch {
    return null;
  }
};

export const saveSession = (token: string, user: ControlPlaneUser): void => {
  try {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(USER_KEY, JSON.stringify(user));
  } catch {
    // ignore storage errors
  }
};

export const clearSession = (): void => {
  try {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  } catch {
    // ignore storage errors
  }
};

async function cpFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const baseUrl = getControlPlaneUrl().replace(/\/+$/, '');
  const token = getStoredToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers,
  });

  if (!res.ok) {
    let message = `Error ${res.status}`;
    try {
      const data = (await res.json()) as { error?: string; message?: string };
      message = data.error || data.message || message;
    } catch {
      // ignore json parse error
    }
    throw new Error(message);
  }

  return (await res.json()) as T;
}

export const controlPlaneService = {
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

  async getMe(): Promise<ControlPlaneUser> {
    const user = await cpFetch<ControlPlaneUser>('/api/auth/me');
    const token = getStoredToken();
    if (token) {
      saveSession(token, user);
    }
    return user;
  },

  async getAdminUsers(): Promise<ControlPlaneUser[]> {
    return cpFetch<ControlPlaneUser[]>('/api/admin/users');
  },

  async updateAdminUser(
    id: string,
    patch: Partial<Pick<ControlPlaneUser, 'activeAccount' | 'role'>>
  ): Promise<ControlPlaneUser> {
    return cpFetch<ControlPlaneUser>(`/api/admin/users/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  },

  async getModelsPolicy(): Promise<ModelsPolicy> {
    return cpFetch<ModelsPolicy>('/api/admin/models/policy');
  },

  async updateModelsPolicy(policy: ModelsPolicy): Promise<ModelsPolicy> {
    return cpFetch<ModelsPolicy>('/api/admin/models/policy', {
      method: 'PUT',
      body: JSON.stringify(policy),
    });
  },

  async searchHfModels(query: string): Promise<HfSearchItem[]> {
    return cpFetch<HfSearchItem[]>(`/api/admin/hf/search?q=${encodeURIComponent(query)}`);
  },

  async getAvailableModels(): Promise<AvailableModelsResponse> {
    return cpFetch<AvailableModelsResponse>('/api/models/available');
  },

  async getAnalyticsSummary(): Promise<AnalyticsSummary> {
    return cpFetch<AnalyticsSummary>('/api/analytics/summary');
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
