import { cpFetch } from './controlPlaneClient';
import {
  AdjustUserQuotaPayload,
  ControlPlaneUser,
  HfSearchItem,
  ModelsPolicy,
  ServerNode,
  ServersOverviewResponse,
  ToggleModelPolicyPayload,
  UserRole,
} from './controlPlaneTypes';

export const controlPlaneAdminMethods = {
  async getAdminUsers(): Promise<ControlPlaneUser[]> {
    const data = await cpFetch<ControlPlaneUser[] | { users: ControlPlaneUser[] }>('/api/admin/users');
    return Array.isArray(data) ? data : data.users ?? [];
  },

  async createAdminUser(payload: {
    email: string;
    password: string;
    name?: string;
    role?: UserRole;
    cloudAccess?: boolean;
    tokenLimit?: number | null;
  }): Promise<ControlPlaneUser> {
    const data = await cpFetch<ControlPlaneUser | { user: ControlPlaneUser }>(
      '/api/admin/users',
      { method: 'POST', body: JSON.stringify(payload) }
    );
    return 'user' in data ? data.user : data;
  },

  async updateAdminUser(
    id: string,
    patch: Partial<Pick<ControlPlaneUser, 'activeAccount' | 'role' | 'name' | 'email' | 'cloudAccess' | 'tokenLimit'>> & {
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

  async adjustUserQuota(
    userId: string,
    payload: AdjustUserQuotaPayload
  ): Promise<Record<string, unknown>> {
    const { idempotencyKey, ...body } = payload;
    const key =
      idempotencyKey?.trim() ||
      (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `quota_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`);
    return cpFetch<Record<string, unknown>>(
      `/api/admin/users/${encodeURIComponent(userId)}/quota`,
      {
        method: 'PUT',
        headers: { 'Idempotency-Key': key },
        body: JSON.stringify(body),
      }
    );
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

  async toggleModelPolicy(payload: ToggleModelPolicyPayload): Promise<ModelsPolicy> {
    return cpFetch<ModelsPolicy>('/api/admin/models/policy/toggle', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  async searchHfModels(query: string): Promise<HfSearchItem[]> {
    return cpFetch<HfSearchItem[]>(`/api/admin/hf/search?q=${encodeURIComponent(query)}`);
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
};
