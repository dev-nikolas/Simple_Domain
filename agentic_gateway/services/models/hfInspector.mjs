// Simple Domain — Hugging Face Model Inspector (SRP: previsualización previa a descarga, solo HF)
import { resolveHfToken } from './hfConfigService.mjs';

export function parseHuggingFaceRepoId(rawSource) {
  const s = String(rawSource || '').trim();
  if (!s) return null;

  // Quitar prefijo "git clone " si existe
  const cleaned = s.replace(/^git\s+clone\s+/i, '').trim().replace(/\.git$/i, '').replace(/\/+$/, '');

  // Caso 1: URL explícita de Hugging Face
  const hfUrlMatch = cleaned.match(/^https?:\/\/(?:www\.)?huggingface\.co\/([a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+)(?:\/.*)?$/i);
  if (hfUrlMatch) return hfUrlMatch[1];

  // Si es otra URL (GitHub, GitLab, etc.) -> NO es Hugging Face
  if (/^https?:\/\//i.test(cleaned) || /^git@/i.test(cleaned)) return null;

  // Caso 2: ID corto org/repo
  if (/^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/.test(cleaned)) return cleaned;

  return null;
}

function detectCompatibility(tags = [], files = [], configArch = '') {
  const hay = `${tags.join(' ')} ${configArch}`.toLowerCase();
  if (hay.includes('qwen2') || hay.includes('qwen')) return { compatible: true, family: 'Qwen2' };
  if (hay.includes('llama')) return { compatible: true, family: 'Llama' };
  if (hay.includes('mistral')) return { compatible: true, family: 'Mistral' };
  const hasRelic = files.some((f) => f.filename.toLowerCase().endsWith('.relic'));
  if (hasRelic) return { compatible: true, family: 'RELIC nativo' };
  const hasWeights = files.some((f) => /\.(safetensors|gguf|bin)$/i.test(f.filename));
  return { compatible: hasWeights, family: hasWeights ? 'Genérico (verificar arquitectura)' : 'Sin pesos detectados' };
}

export async function inspectHuggingFaceModel(rawSource, { fetchImpl = globalThis.fetch, hfToken = '' } = {}) {
  const repoId = parseHuggingFaceRepoId(rawSource);
  if (!repoId) {
    return {
      isHuggingFace: false,
      source: String(rawSource || '').trim(),
      message: 'La previsualización detallada solo está disponible para repositorios de Hugging Face.',
    };
  }

  const url = `https://huggingface.co/api/models/${repoId}?blobs=true`;
  const cleanToken = resolveHfToken(hfToken);
  const headers = { Accept: 'application/json' };
  if (cleanToken) headers.Authorization = `Bearer ${cleanToken}`;

  const res = await fetchImpl(url, {
    headers,
    signal: AbortSignal.timeout(8000),
  });

  if (!res.ok) {
    const isAuthErr = res.status === 401 || res.status === 403;
    const msg = isAuthErr
      ? `El repositorio "${repoId}" requiere un Token de Hugging Face (HF_TOKEN) válido o aceptar su licencia (HTTP ${res.status}).`
      : `No se pudo consultar "${repoId}" en Hugging Face (HTTP ${res.status}).`;
    const err = new Error(msg);
    err.httpStatus = isAuthErr ? res.status : (res.status === 404 ? 404 : 502);
    throw err;
  }

  const data = await res.json();
  const siblings = Array.isArray(data.siblings) ? data.siblings : [];
  const relevantFiles = siblings
    .filter((f) => /\.(safetensors|gguf|relic|bin|json)$/i.test(f.rfilename || ''))
    .map((f) => ({
      filename: f.rfilename,
      sizeBytes: Number(f.size || f.lfs?.size || 0),
    }));

  const weightFiles = relevantFiles.filter((f) => /\.(safetensors|gguf|relic|bin)$/i.test(f.filename));
  const totalBytes = weightFiles.reduce((acc, f) => acc + f.sizeBytes, 0);
  const totalGB = Math.round((totalBytes / 1024 ** 3) * 100) / 100;
  const tags = Array.isArray(data.tags) ? data.tags : [];
  const licenseTag = tags.find((t) => String(t).startsWith('license:'));
  const license = licenseTag ? licenseTag.replace('license:', '') : (data.cardData?.license || 'Desconocida');
  const compat = detectCompatibility(tags, relevantFiles, data.config?.model_type || '');

  return {
    isHuggingFace: true,
    repoId,
    author: data.author || repoId.split('/')[0],
    pipelineTag: data.pipeline_tag || 'text-generation',
    license,
    downloads: Number(data.downloads) || 0,
    likes: Number(data.likes) || 0,
    tags: tags.slice(0, 8),
    weightFilesCount: weightFiles.length,
    totalBytes,
    totalGB,
    compatibility: compat,
    files: weightFiles.slice(0, 8),
  };
}
