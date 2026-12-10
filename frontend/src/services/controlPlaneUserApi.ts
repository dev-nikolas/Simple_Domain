import { AnalyticsSummary, AvailableModelsResponse, ControlPlaneUser, UserConfig, UserProfileData, UserProfileUpdate } from './controlPlaneTypes';
import { RawAnalyticsSummary, normalizeAnalyticsSummary } from './controlPlaneAnalytics';
import { cpFetch } from './controlPlaneClient';
import { clearSession, getStoredToken, saveSession } from './controlPlaneAuth';

export const controlPlaneUserApi = {
  async getMyAnalytics(): Promise<{
    totalRequests: number; promptTokens: number; completionTokens: number; totalTokens: number; avgTokPerSec: number;
    byModel: Array<{ modelId: string; requests: number; promptTokens: number; completionTokens: number; totalTokens: number; avgTokPerSec: number }>;
  }> {
    return cpFetch('/api/user/analytics/me');
  },
  async getMySubscription(): Promise<{ status: string; used: number; limit: number | null; remaining: number | null; pctUsed: number | null; resetAt: string; exempt: boolean; unlimited: boolean; }> {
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
  async updateUserConfig(patch: { enableRelicAgent: boolean; systemPrompt: string; maxTokens: number; }): Promise<UserConfig> {
    return cpFetch<UserConfig>('/api/user/config', { method: 'PUT', body: JSON.stringify(patch) });
  },
  async getUserProfile(): Promise<UserProfileData> {
    const raw = await cpFetch<UserProfileData | ControlPlaneUser>('/api/user/profile');
    if ('user' in raw && raw.user) return raw;
    return { user: raw as ControlPlaneUser, sessions: [] };
  },
  async updateUserProfile(patch: UserProfileUpdate): Promise<ControlPlaneUser> {
    const raw = await cpFetch<{ user?: ControlPlaneUser } & ControlPlaneUser>('/api/user/profile', { method: 'PUT', body: JSON.stringify(patch) });
    const updated = raw.user ?? raw;
    const token = getStoredToken();
    if (token && updated.id) saveSession(token, updated);
    return updated;
  },
  async exportMyData(): Promise<Record<string, unknown>> {
    return cpFetch<Record<string, unknown>>('/api/user/export');
  },
  async deleteMyAccount(password: string): Promise<void> {
    await cpFetch('/api/user/account', { method: 'DELETE', body: JSON.stringify({ password }) });
    clearSession();
  },
};
