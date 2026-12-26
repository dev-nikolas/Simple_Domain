/**
 * Simple Domain — Cliente HTTP + SSE para el Gestor de Modelos RELIC
 */

import { buildApiUrl } from '../config/endpoints';
import { ModelJobSnapshot, ModelSettings, ModelsOverviewResponse } from '../types/models';
import { authHeaders, fetchWithTimeout, parseApiJson } from './modelsApiClient';

export async function fetchModelsOverview(): Promise<ModelsOverviewResponse> {
  const res = await fetchWithTimeout(buildApiUrl('/v1/models'), {
    headers: authHeaders(),
  });
  return parseApiJson<ModelsOverviewResponse>(res);
}

export interface HfModelPreview {
  isHuggingFace: boolean;
  repoId?: string;
  author?: string;
  pipelineTag?: string;
  license?: string;
  downloads?: number;
  likes?: number;
  weightFilesCount?: number;
  totalBytes?: number;
  totalGB?: number;
  gated?: boolean;
  compatibility?: { compatible: boolean; family: string };
  message?: string;
}

export async function inspectHuggingFaceSource(source: string, hfToken?: string): Promise<HfModelPreview> {
  const res = await fetchWithTimeout(buildApiUrl('/v1/models/inspect-hf'), {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ source, hfToken: hfToken || undefined }),
  });
  return parseApiJson<HfModelPreview>(res);
}

async function parseBudgetAware(res: Response): Promise<any> {
  const data = await res.json().catch(() => ({}));
  if (res.ok) return data;
  const err = data?.error || {};
  const code = String(err.code || '');
  if (res.status === 409 && (code === 'BUDGET_RAM_EXCEEDED' || code === 'BUDGET_DISK_EXCEEDED' || code === 'BUDGET_EXCEEDED')) {
    const msg = String(err.message || 'El modelo excede el presupuesto configurado.');
    const e: any = new Error(msg);
    e.code = code; e.budget = err.budget; e.reasons = err.reasons; e.httpStatus = 409; e.isBudget = true;
    throw e;
  }
  const e: any = new Error(String(err.message || err.title || `HTTP ${res.status}`));
  e.code = code; e.httpStatus = res.status; e.details = err;
  throw e;
}

export async function requestModelDownload(source: string, hfToken?: string, force = false): Promise<ModelJobSnapshot> {
  const res = await fetchWithTimeout(buildApiUrl('/v1/models/download'), {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ source, hfToken: hfToken || undefined, force }),
  });
  const out = await parseBudgetAware(res);
  return out.job;
}

export async function requestModelConversion(params: {
  stagingId?: string;
  targetPath?: string;
  quant: 'q4_0_4x4' | 'int8_row';
  fwht: boolean;
  removeStagingAfter?: boolean;
  autoWarmup?: boolean;
}): Promise<ModelJobSnapshot> {
  const res = await fetchWithTimeout(buildApiUrl('/v1/models/convert'), {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(params),
  });
  const out = await parseApiJson<{ job: ModelJobSnapshot }>(res);
  return out.job;
}

export async function requestActivateModel(
  modelId: string,
  draftModelId: string | null = null,
  force = false
): Promise<{ activeModelId: string; activeDraftModelId: string | null; engineReloaded: boolean }> {
  const res = await fetchWithTimeout(
    buildApiUrl('/v1/models/activate'),
    {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ modelId, draftModelId, force }),
    },
    60000
  );
  return parseBudgetAware(res);
}

export async function requestCancelModelJob(jobId: string): Promise<ModelJobSnapshot> {
  const res = await fetchWithTimeout(buildApiUrl(`/v1/models/jobs/${encodeURIComponent(jobId)}/cancel`), {
    method: 'POST',
    headers: authHeaders(),
  });
  const out = await parseApiJson<{ job: ModelJobSnapshot }>(res);
  return out.job;
}

export async function requestDeleteInstalledModel(modelId: string): Promise<{ deleted: string; slug: string }> {
  const res = await fetchWithTimeout(buildApiUrl(`/v1/models/${encodeURIComponent(modelId)}`), {
    method: 'DELETE',
    headers: authHeaders(),
  });
  return parseApiJson<{ deleted: string; slug: string }>(res);
}

export async function requestDeleteModelSource(modelId: string): Promise<void> {
  const res = await fetchWithTimeout(buildApiUrl(`/v1/models/${encodeURIComponent(modelId)}/source`), {
    method: 'DELETE',
    headers: authHeaders(),
  });
  await parseApiJson(res);
}

/** Alias retrocompatible */
export const requestDeleteStaging = requestDeleteModelSource;

export async function fetchModelSettings(slug: string): Promise<ModelSettings> {
  const res = await fetchWithTimeout(buildApiUrl(`/v1/models/${encodeURIComponent(slug)}/settings`), {
    headers: authHeaders(),
  });
  return parseApiJson<ModelSettings>(res);
}

export async function updateModelSettings(
  slug: string,
  patch: Partial<ModelSettings>
): Promise<ModelSettings> {
  const res = await fetchWithTimeout(buildApiUrl(`/v1/models/${encodeURIComponent(slug)}/settings`), {
    method: 'PUT',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(patch),
  });
  return parseApiJson<ModelSettings>(res);
}

export async function fetchCartridges(): Promise<Array<{ id: string; name: string; description: string; chunkCount: number }>> {
  const res = await fetchWithTimeout(buildApiUrl('/v1/cartridges'), {
    headers: authHeaders(),
  });
  const data = await parseApiJson<{ cartridges: Array<{ id: string; name: string; description: string; chunkCount: number }> }>(res);
  return data.cartridges || [];
}

export async function requestWarmupModel(): Promise<{ status: string; warmed: boolean }> {
  const res = await fetchWithTimeout(
    buildApiUrl('/v1/models/warmup'),
    {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
    },
    120000
  );
  return parseApiJson(res);
}

export function subscribeToModelJob(
  jobId: string,
  onUpdate: (snap: ModelJobSnapshot) => void,
  onDone?: () => void
): () => void {
  const url = buildApiUrl(`/v1/models/jobs/${encodeURIComponent(jobId)}/stream`);
  const controller = new AbortController();
  let finished = false;

  const complete = () => {
    if (finished) return;
    finished = true;
    onDone?.();
  };

  (async () => {
    try {
      const res = await fetch(url, {
        method: 'GET',
        headers: authHeaders({ Accept: 'text/event-stream' }),
        signal: controller.signal,
      });
      if (!res.ok || !res.body) {
        console.warn(`[modelsApi] No se pudo suscribir al stream del trabajo (${res.status}).`);
        complete();
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (!finished) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line.startsWith('data:')) continue;
          const payload = line.slice(5).trim();
          if (!payload) continue;
          try {
            const snap = JSON.parse(payload) as ModelJobSnapshot;
            onUpdate(snap);
            if (snap.status === 'completed' || snap.status === 'failed' || snap.status === 'cancelled') {
              controller.abort();
              complete();
              return;
            }
          } catch (err) {
            console.warn('[modelsApi] Evento SSE inválido:', err);
          }
        }
      }
      complete();
    } catch (err) {
      if (!controller.signal.aborted) {
        console.warn('[modelsApi] Stream de progreso interrumpido:', err);
        complete();
      }
    }
  })();

  return () => {
    finished = true;
    controller.abort();
  };
}
