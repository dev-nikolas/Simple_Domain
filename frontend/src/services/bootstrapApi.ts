/**
 * Simple Domain — Bootstrap API
 * Obtiene snapshot inicial (sesiones + modelos + estado engine) en un solo request.
 * Fallback automático a endpoints individuales si /v1/bootstrap no existe/falla.
 */

import { buildApiUrl } from '../config/endpoints';
import { getStoredToken } from './controlPlaneAuth';
import { getStoredUser } from './controlPlaneService';
import { ChatSessionSummary } from './sessionsApi';
import { ModelsOverviewResponse } from '../types/models';

export interface EngineStatusSnapshot {
  online: boolean;
  warmedUp: boolean;
  activeModelId: string | null;
  activeDraftModelId: string | null;
  speculativeActive: boolean;
}

export interface BootstrapSnapshot {
  sessions: ChatSessionSummary[];
  modelsOverview: ModelsOverviewResponse | null;
  engineStatus: EngineStatusSnapshot | null;
  raw: unknown;
}

function asRecord(v: unknown): Record<string, unknown> | null {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
}

function normalizeSessions(raw: unknown): ChatSessionSummary[] {
  if (Array.isArray(raw)) return raw as ChatSessionSummary[];
  const obj = asRecord(raw);
  if (!obj) return [];
  const cand = obj.sessionsSummary ?? obj.sessions ?? obj.items;
  return Array.isArray(cand) ? (cand as ChatSessionSummary[]) : [];
}

function normalizeModelsOverview(raw: unknown): ModelsOverviewResponse | null {
  const obj = asRecord(raw);
  if (!obj) return null;
  // Direct overview shape
  if (Array.isArray(obj.installed) || Array.isArray(obj.recommended) || 'activeModelId' in obj) {
    return obj as unknown as ModelsOverviewResponse;
  }
  const nested = asRecord(obj.modelsOverview) ?? asRecord(obj.models) ?? asRecord(obj.overview);
  if (nested && (Array.isArray(nested.installed) || Array.isArray(nested.recommended) || 'activeModelId' in nested)) {
    return nested as unknown as ModelsOverviewResponse;
  }
  return null;
}

function normalizeEngineStatus(raw: unknown, overview: ModelsOverviewResponse | null): EngineStatusSnapshot | null {
  const obj = asRecord(raw);
  const nested = asRecord(obj?.engineStatus) ?? asRecord(obj?.engine) ?? null;
  const src = nested ?? obj;
  if (src && ('online' in src || 'engineOnline' in src || 'warmedUp' in src || 'engineWarmedUp' in src)) {
    return {
      online: Boolean(src.online ?? src.engineOnline ?? overview?.engineOnline ?? false),
      warmedUp: Boolean(src.warmedUp ?? src.engineWarmedUp ?? overview?.engineWarmedUp ?? false),
      activeModelId: (src.activeModelId as string | null | undefined) ?? overview?.activeModelId ?? null,
      activeDraftModelId:
        (src.activeDraftModelId as string | null | undefined) ?? overview?.activeDraftModelId ?? null,
      speculativeActive: Boolean(src.speculativeActive ?? overview?.speculativeActive ?? false),
    };
  }
  if (overview) {
    return {
      online: overview.engineOnline ?? false,
      warmedUp: overview.engineWarmedUp ?? false,
      activeModelId: overview.activeModelId ?? null,
      activeDraftModelId: overview.activeDraftModelId ?? null,
      speculativeActive: overview.speculativeActive ?? false,
    };
  }
  return null;
}

export async function fetchBootstrap(signal?: AbortSignal): Promise<BootstrapSnapshot> {
  const token = getStoredToken();
  const currentUserId = getStoredUser()?.id || '';
  const res = await fetch(buildApiUrl('/v1/bootstrap'), {
    method: 'GET',
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(currentUserId ? { 'x-user-id': currentUserId } : {}),
    },
    cache: 'no-store',
    signal: signal ?? AbortSignal.timeout(15000),
  });

  if (!res.ok) {
    const err = new Error(`Bootstrap HTTP ${res.status}`) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }

  const data = (await res.json().catch(() => ({}))) as unknown;
  const modelsOverview = normalizeModelsOverview(data);
  const obj = asRecord(data);
  const sessions = normalizeSessions(obj?.sessionsSummary ?? obj?.sessions ?? data);
  const engineStatus = normalizeEngineStatus(data, modelsOverview);

  return { sessions, modelsOverview, engineStatus, raw: data };
}
