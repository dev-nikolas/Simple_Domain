import {
  AnalyticsSummary,
  AuthResponse,
  AvailableModelsResponse,
  ControlPlaneUser,
  DesktopReleaseInfo,
  HfSearchItem,
  ModelsPolicy,
  PlanId,
  PlanInfo,
  ServerNode,
  ServersOverviewResponse,
  UserConfig,
  UserRole,
  UserUsageSummary,
} from './controlPlaneTypes';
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

async function cpFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const baseUrl = getControlPlaneUrl().replace(/\/+$/, '');
  const token = getStoredToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-cache, no-store, must-revalidate',
    Pragma: 'no-cache',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(`${baseUrl}${path}`, {
    ...options,
    cache: 'no-store',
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
    const err = new Error(message) as Error & { status?: number };
    err.status = res.status;
    throw err;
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
    const raw = await cpFetch<{ user?: ControlPlaneUser } & ControlPlaneUser>('/api/auth/me');
    const user = raw.user ?? raw;
    const token = getStoredToken();
    if (token) {
      saveSession(token, user);
    }
    return user;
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

  async getAdminUsers(): Promise<ControlPlaneUser[]> {
    const data = await cpFetch<ControlPlaneUser[] | { users: ControlPlaneUser[] }>('/api/admin/users');
    return Array.isArray(data) ? data : data.users ?? [];
  },

  async createAdminUser(payload: {
    email: string;
    password: string;
    name?: string;
    role?: UserRole;
    plan?: string;
  }): Promise<ControlPlaneUser> {
    const data = await cpFetch<ControlPlaneUser | { user: ControlPlaneUser }>(
      '/api/admin/users',
      { method: 'POST', body: JSON.stringify(payload) }
    );
    return 'user' in data ? data.user : data;
  },

  async updateAdminUser(
    id: string,
    patch: Partial<Pick<ControlPlaneUser, 'activeAccount' | 'role' | 'name' | 'email' | 'plan'>> & {
      password?: string;
    }
  ): Promise<ControlPlaneUser> {
    const data = await cpFetch<ControlPlaneUser | { user: ControlPlaneUser }>(
      `/api/admin/users/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify(patch) }
    );
    return 'user' in data ? data.user : data;
  },

  async deleteAdminUser(id: string): Promise<void> {
    await cpFetch(`/api/admin/users/${encodeURIComponent(id)}`, { method: 'DELETE' });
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
    type RawPerUser = Partial<UserUsageSummary> & {
      requestsCount?: number;
      totalPromptTokens?: number;
      totalCompletionTokens?: number;
    };
    type RawAnalyticsSummary = AnalyticsSummary & {
      totalPromptTokens?: number;
      totalCompletionTokens?: number;
      perUserUsage?: RawPerUser[];
      global?: {
        totalRequests?: number;
        promptTokens?: number;
        completionTokens?: number;
        totalPromptTokens?: number;
        totalCompletionTokens?: number;
        totalTokens?: number;
        avgLatencyMs?: number;
        avgTokPerSec?: number;
        activeUsersCount?: number;
      };
      perUser?: RawPerUser[];
    };

    const raw = await cpFetch<RawAnalyticsSummary>('/api/analytics/summary');
    const g = raw.global;
    const rawPerUser = raw.perUser ?? raw.perUserUsage;

    const perUser: UserUsageSummary[] | undefined = Array.isArray(rawPerUser)
      ? rawPerUser.map((u) => {
          const promptTokens = u.promptTokens ?? u.totalPromptTokens ?? 0;
          const completionTokens = u.completionTokens ?? u.totalCompletionTokens ?? 0;
          const totalTokens = u.totalTokens ?? promptTokens + completionTokens;
          return {
            userId: u.userId ?? '',
            email: u.email,
            name: u.name,
            role: u.role,
            activeAccount: u.activeAccount ?? true,
            promptTokens,
            completionTokens,
            totalTokens,
            totalRequests: u.totalRequests ?? u.requestsCount ?? 0,
            avgTokPerSec: u.avgTokPerSec ?? 0,
            avgLatencyMs: u.avgLatencyMs ?? 0,
          };
        })
      : undefined;

    const promptTokens =
      raw.promptTokens ?? raw.totalPromptTokens ?? g?.promptTokens ?? g?.totalPromptTokens;
    const completionTokens =
      raw.completionTokens ??
      raw.totalCompletionTokens ??
      g?.completionTokens ??
      g?.totalCompletionTokens;
    const totalTokens =
      raw.totalTokens ??
      g?.totalTokens ??
      (promptTokens !== undefined || completionTokens !== undefined
        ? (promptTokens ?? 0) + (completionTokens ?? 0)
        : undefined);

    return {
      promptTokens,
      completionTokens,
      totalTokens,
      totalRequests: raw.totalRequests ?? g?.totalRequests,
      avgLatencyMs: raw.avgLatencyMs ?? g?.avgLatencyMs,
      avgTokPerSec: raw.avgTokPerSec ?? g?.avgTokPerSec,
      activeUsersCount: raw.activeUsersCount ?? g?.activeUsersCount ?? perUser?.length,
      perUser,
      myUsage: raw.myUsage,
    };
  },

  async getAdminServers(): Promise<ServersOverviewResponse> {
    return cpFetch<ServersOverviewResponse>('/api/admin/servers');
  },

  async registerAdminServer(payload: {
    name: string;
    host: string;
    port?: number;
    role?: string;
  }): Promise<ServerNode> {
    const data = await cpFetch<ServerNode | { node: ServerNode }>('/api/admin/servers', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return 'node' in data ? data.node : data;
  },

  async deleteAdminServer(id: string): Promise<void> {
    await cpFetch(`/api/admin/servers/${encodeURIComponent(id)}`, { method: 'DELETE' });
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
