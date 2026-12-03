/**
 * Simple Domain — Cliente HTTP + SSE para el Gestor de Modelos RELIC
 */

import { buildApiUrl } from '../config/endpoints';
import { ModelJobSnapshot, ModelSettings, ModelsOverviewResponse } from '../types/models';

async function parseApiJson<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const errMsg = data?.error?.message || data?.error || `HTTP ${res.status}`;
    const err = new Error(typeof errMsg === 'string' ? errMsg : JSON.stringify(errMsg)) as Error & {
      code?: string;
    };
    err.code = data?.error?.code;
    throw err;
  }
  return data as T;
}

export async function fetchModelsOverview(): Promise<ModelsOverviewResponse> {
  const res = await fetch(buildApiUrl('/v1/models'));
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
  const res = await fetch(buildApiUrl('/v1/models/inspect-hf'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ source, hfToken: hfToken || undefined }),
  });
  return parseApiJson<HfModelPreview>(res);
}

export async function requestModelDownload(source: string, hfToken?: string): Promise<ModelJobSnapshot> {
  const res = await fetch(buildApiUrl('/v1/models/download'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ source, hfToken: hfToken || undefined }),
  });
  const out = await parseApiJson<{ job: ModelJobSnapshot }>(res);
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
  const res = await fetch(buildApiUrl('/v1/models/convert'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const out = await parseApiJson<{ job: ModelJobSnapshot }>(res);
  return out.job;
}

export async function requestActivateModel(
  modelId: string,
  draftModelId: string | null = null
): Promise<{ activeModelId: string; activeDraftModelId: string | null; engineReloaded: boolean }> {
  const res = await fetch(buildApiUrl('/v1/models/activate'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ modelId, draftModelId }),
  });
  return parseApiJson(res);
}

export async function requestCancelModelJob(jobId: string): Promise<ModelJobSnapshot> {
  const res = await fetch(buildApiUrl(`/v1/models/jobs/${encodeURIComponent(jobId)}/cancel`), {
    method: 'POST',
  });
  const out = await parseApiJson<{ job: ModelJobSnapshot }>(res);
  return out.job;
}

export async function requestDeleteInstalledModel(modelId: string): Promise<{ deleted: string; slug: string }> {
  const res = await fetch(buildApiUrl(`/v1/models/${encodeURIComponent(modelId)}`), {
    method: 'DELETE',
  });
  return parseApiJson<{ deleted: string; slug: string }>(res);
}

export async function requestDeleteModelSource(modelId: string): Promise<void> {
  const res = await fetch(buildApiUrl(`/v1/models/${encodeURIComponent(modelId)}/source`), {
    method: 'DELETE',
  });
  await parseApiJson(res);
}

/** Alias retrocompatible */
export const requestDeleteStaging = requestDeleteModelSource;

export async function fetchModelSettings(slug: string): Promise<ModelSettings> {
  const res = await fetch(buildApiUrl(`/v1/models/${encodeURIComponent(slug)}/settings`));
  return parseApiJson<ModelSettings>(res);
}

export async function updateModelSettings(
  slug: string,
  patch: Partial<ModelSettings>
): Promise<ModelSettings> {
  const res = await fetch(buildApiUrl(`/v1/models/${encodeURIComponent(slug)}/settings`), {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  return parseApiJson<ModelSettings>(res);
}

export async function fetchCartridges(): Promise<Array<{ id: string; name: string; description: string; chunkCount: number }>> {
  const res = await fetch(buildApiUrl('/v1/cartridges'));
  const data = await parseApiJson<{ cartridges: Array<{ id: string; name: string; description: string; chunkCount: number }> }>(res);
  return data.cartridges || [];
}

export async function requestWarmupModel(): Promise<{ status: string; warmed: boolean }> {
  const res = await fetch(buildApiUrl('/v1/models/warmup'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
  });
  return parseApiJson(res);
}

export function subscribeToModelJob(
  jobId: string,
  onUpdate: (snap: ModelJobSnapshot) => void,
  onDone?: () => void
): () => void {
  const url = buildApiUrl(`/v1/models/jobs/${encodeURIComponent(jobId)}/stream`);
  const es = new EventSource(url);

  es.onmessage = (ev) => {
    try {
      const snap = JSON.parse(ev.data) as ModelJobSnapshot;
      onUpdate(snap);
      if (snap.status === 'completed' || snap.status === 'failed' || snap.status === 'cancelled') {
        es.close();
        onDone?.();
      }
    } catch (err) {
      console.warn('[modelsApi] Evento SSE inválido:', err);
    }
  };

  es.onerror = () => {
    es.close();
    onDone?.();
  };

  return () => es.close();
}
