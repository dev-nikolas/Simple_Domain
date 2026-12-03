/**
 * Simple Domain — Cliente API de Skills (/api/skills en Control Plane)
 */

import { cpFetch } from './controlPlaneClient';

export interface SkillItem {
  id: string;
  ownerUserId?: string | null;
  slug: string;
  name: string;
  description: string;
  instructionsMd: string;
  allowedModels: string[];
  isDefault: boolean;
  enabled: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface SkillPayload {
  slug: string;
  name: string;
  description: string;
  instructionsMd: string;
  allowedModels: string[];
  enabled?: boolean;
}

function normalizeSkill(raw: Record<string, unknown>): SkillItem {
  const modelsRaw = raw.allowedModels ?? raw.allowed_models;
  const allowedModels = Array.isArray(modelsRaw)
    ? modelsRaw.map((m) => String(m)).filter(Boolean)
    : ['*'];
  return {
    id: String(raw.id ?? ''),
    ownerUserId: (raw.ownerUserId ?? raw.owner_user_id ?? null) as string | null,
    slug: String(raw.slug ?? ''),
    name: String(raw.name ?? ''),
    description: String(raw.description ?? ''),
    instructionsMd: String(raw.instructionsMd ?? raw.instructions_md ?? ''),
    allowedModels: allowedModels.length > 0 ? allowedModels : ['*'],
    isDefault: Boolean(raw.isDefault ?? raw.is_default),
    enabled: raw.enabled !== undefined ? Boolean(raw.enabled) : true,
    createdAt: (raw.createdAt ?? raw.created_at) as string | undefined,
    updatedAt: (raw.updatedAt ?? raw.updated_at) as string | undefined,
  };
}

export const skillsApi = {
  async list(): Promise<SkillItem[]> {
    const data = await cpFetch<unknown>('/api/skills');
    const items = Array.isArray(data)
      ? data
      : Array.isArray((data as { skills?: unknown[] })?.skills)
        ? (data as { skills: unknown[] }).skills
        : [];
    return items.map((item) => normalizeSkill(item as Record<string, unknown>));
  },

  async create(payload: SkillPayload): Promise<SkillItem> {
    const data = await cpFetch<Record<string, unknown>>('/api/skills', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    const raw = (data.skill as Record<string, unknown> | undefined) ?? data;
    return normalizeSkill(raw);
  },

  async update(id: string, payload: Partial<SkillPayload>): Promise<SkillItem> {
    const data = await cpFetch<Record<string, unknown>>(`/api/skills/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    const raw = (data.skill as Record<string, unknown> | undefined) ?? data;
    return normalizeSkill(raw);
  },

  async remove(id: string): Promise<void> {
    await cpFetch(`/api/skills/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },
};
