// Simple Domain — Descubridor de Modelos por Hardware y Tarea (Hugging Face + Oficiales)
import { RECOMMENDED_MODELS, slugifyModelSource } from './recommendedCatalog.mjs';
import { detectHardwareProfile, evaluateRecommendedModel } from './hardwareProfiler.mjs';
import { resolveHfToken } from './hfConfigService.mjs';

export const DISCOVERY_TASKS = [
  { id: 'all', label: 'Todos', hfQuery: 'instruct GGUF' },
  { id: 'office', label: 'Oficina y Español', hfQuery: 'spanish instruct' },
  { id: 'documents', label: 'Documentos (PDF / Excel)', hfQuery: 'document instruct' },
  { id: 'legal', label: 'Leyes y Cumplimiento', hfQuery: 'legal instruct spanish' },
  { id: 'coding', label: 'Programación y Código', hfQuery: 'coder instruct' },
  { id: 'security', label: 'Seguridad Informática', hfQuery: 'security coding instruct' },
];

const TASK_BY_OFFICIAL = {
  'qwen2.5-coder-3b-instruct': ['all', 'coding', 'security'],
  'qwen2.5-1.5b-instruct': ['all', 'office', 'documents', 'legal'],
  'qwen2.5-coder-1.5b-instruct': ['all', 'coding', 'security'],
  'qwen2.5-coder-0.5b-instruct': ['all', 'office', 'coding'],
};

function toHumanFit(fitStatus) {
  if (fitStatus === 'optimal') return { label: 'Recomendado para tu PC', tone: 'optimal' };
  if (fitStatus === 'tight') return { label: 'Compatible (uso moderado)', tone: 'tight' };
  if (fitStatus === 'no_avx2') return { label: 'Procesador incompatible', tone: 'error' };
  return { label: 'Requiere más memoria RAM', tone: 'error' };
}

export function buildHumanHardwareSummary(hw) {
  const gen = hw.generation ? ` (${hw.generation}ª gen)` : '';
  const tier = hw.totalRamGB >= 12
    ? 'Apto para modelos medianos y avanzados.'
    : hw.totalRamGB >= 7
    ? 'Ideal para modelos ligeros y medianos.'
    : 'Recomendado usar modelos compactos y rápidos.';
  return {
    ...hw,
    headline: `${hw.vendor !== 'Desconocido' ? `${hw.vendor} ` : ''}${hw.family}${gen} · ${hw.totalRamGB} GB RAM`,
    advice: hw.avx2 ? tier : 'Tu procesador puede requerir un modo de compatibilidad sin aceleración avanzada.',
  };
}

function estimateSizeMBFromId(repoId) {
  const m = String(repoId || '').match(/(\d+(?:\.\d+)?)b\b/i);
  const b = m ? Number(m[1]) : 1.5;
  return Math.round(b * 620);
}

function ownerFromRepoId(repoId) {
  const s = String(repoId || '');
  const idx = s.indexOf('/');
  return idx > 0 ? s.slice(0, idx) : s;
}

function formatBytesHuman(bytes) {
  const n = Number(bytes);
  if (!Number.isFinite(n) || n <= 0) return null;
  const gb = n / (1024 * 1024 * 1024);
  if (gb >= 1) return `${gb.toFixed(gb >= 10 ? 1 : 2)} GB`;
  const mb = n / (1024 * 1024);
  return `${mb.toFixed(mb >= 10 ? 0 : 1)} MB`;
}

function ggufFilesLookLikeQuants(files) {
  const names = files.map((f) => String(f?.rfilename || ''));
  if (names.length < 2) return false;
  const quantLike = names.filter((n) => /Q\d|IQ\d|BF16|F16|FP16/i.test(n)).length;
  return quantLike >= 2;
}

function pickBestWeightInfo(item) {
  const siblings = Array.isArray(item?.siblings) ? item.siblings : [];
  const weightExt = /\.(gguf|safetensors|bin)$/i;
  const weights = siblings.filter((s) => weightExt.test(String(s?.rfilename || '')) && Number(s?.size) > 0);
  if (weights.length === 0) return { sizeBytes: null, sizeLabel: null, weightKind: null, sizeNote: null };
  const ggufs = weights.filter((s) => /\.gguf$/i.test(String(s?.rfilename || '')));
  const safes = weights.filter((s) => /\.safetensors$/i.test(String(s?.rfilename || '')));
  const pick = ggufs.length > 0 ? ggufs : (safes.length > 0 ? safes : weights);
  const kind = ggufs.length > 0 ? 'GGUF' : (safes.length > 0 ? 'safetensors' : 'pesos');
  let sizeBytes = pick.reduce((acc, s) => acc + Number(s.size || 0), 0);
  let sizeNote = pick.length > 1 ? 'total' : null;
  if (ggufFilesLookLikeQuants(pick)) {
    const preferred = pick.find((s) => /Q4_K_M|Q4_0|IQ4_XS|Q4_K_S/i.test(String(s.rfilename)));
    if (preferred) { sizeBytes = Number(preferred.size); sizeNote = 'archivo Q4/representativo'; }
    else { sizeBytes = Number(pick[0].size); sizeNote = 'archivo (cuantización)'; }
  }
  return { sizeBytes, sizeLabel: formatBytesHuman(sizeBytes), weightKind: kind, sizeNote };
}

function mapHfItemToModel(item, hw, taskDef) {
  const repoId = String(item?.id || item?.modelId || '');
  if (!repoId) return null;
  const weight = pickBestWeightInfo(item);
  const estMB = weight.sizeBytes ? Math.round(weight.sizeBytes / (1024 * 1024)) : estimateSizeMBFromId(repoId);
  const ev = evaluateRecommendedModel({ recommendedQuant: 'q4_0_4x4', estimatedRelicSizeMB: estMB }, hw);
  const human = toHumanFit(ev.fitStatus);
  const author = ownerFromRepoId(repoId);
  const downloads = Number(item?.downloads || 0);
  const likes = Number(item?.likes || 0);
  const pipeline = String(item?.pipeline_tag || '');
  return {
    id: slugifyModelSource(repoId),
    slug: slugifyModelSource(repoId),
    repoId,
    author,
    displayName: repoId.split('/').pop() || repoId,
    taskLabel: taskDef.label,
    description: `Modelo de Hugging Face${pipeline ? ` (${pipeline})` : ''} · ${downloads.toLocaleString()} descargas · ${likes.toLocaleString()} likes.`,
    recommendedQuant: 'q4_0_4x4',
    recommendedFwht: true,
    estimatedRelicSizeMB: estMB,
    sizeBytes: weight.sizeBytes,
    sizeLabel: weight.sizeLabel || `~${(estMB / 1024).toFixed(1)} GB (estimado)`,
    weightKind: weight.weightKind,
    sizeNote: weight.sizeNote || (weight.sizeBytes ? null : 'estimado por nombre'),
    fitStatus: ev.fitStatus,
    fitLabel: human.label,
    source: 'huggingface',
    downloads,
    likes,
  };
}

export async function discoverModelsForHardware({
  task = 'all',
  query = '',
  fetchImpl = globalThis.fetch,
  hardwareOverrides = {},
  hfToken = '',
} = {}) {
  const hw = detectHardwareProfile(hardwareOverrides);
  const summary = buildHumanHardwareSummary(hw);
  const taskDef = DISCOVERY_TASKS.find((t) => t.id === task) || DISCOVERY_TASKS[0];
  const trimmedQuery = String(query || '').trim();
  const hasQuery = trimmedQuery.length > 0;

  const official = RECOMMENDED_MODELS
    .filter((m) => task === 'all' || (TASK_BY_OFFICIAL[m.id] || ['all']).includes(task))
    .map((rec) => {
      const ev = evaluateRecommendedModel(rec, hw);
      const human = toHumanFit(ev.fitStatus);
      const sizeBytes = Math.round((ev.estimatedRelicSizeMB || rec.estimatedRelicSizeMB || 0) * 1024 * 1024);
      return {
        id: rec.id,
        slug: slugifyModelSource(rec.repoId),
        repoId: rec.repoId,
        author: ownerFromRepoId(rec.repoId),
        displayName: rec.displayName,
        taskLabel: rec.taskLabel || rec.geminiTier,
        description: rec.description,
        recommendedQuant: ev.recommendedQuant,
        recommendedFwht: rec.recommendedFwht,
        estimatedRelicSizeMB: ev.estimatedRelicSizeMB,
        sizeBytes,
        sizeLabel: formatBytesHuman(sizeBytes) || `~${((ev.estimatedRelicSizeMB || 0) / 1024).toFixed(1)} GB`,
        weightKind: 'RELIC',
        sizeNote: 'estimado',
        fitStatus: ev.fitStatus,
        fitLabel: human.label,
        source: 'official',
      };
    });

  // When user is actively searching, show ONLY HF search results (no default Qwen mix).
  if (!hasQuery && task === 'all') {
    return { hardware: summary, task: taskDef.id, tasks: DISCOVERY_TASKS, models: official, hasQuery: false, source: 'recommended' };
  }

  const hfItems = [];
  let hfError = null;
  if (typeof fetchImpl === 'function') {
    try {
      const token = resolveHfToken(hfToken);
      const searchTerm = trimmedQuery || taskDef.hfQuery;
      const url = `https://huggingface.co/api/models?search=${encodeURIComponent(searchTerm)}&filter=text-generation&sort=downloads&direction=-1&limit=12&full=true`;
      const headers = { Accept: 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;
      const resp = await fetchImpl(url, { headers, signal: AbortSignal.timeout(8000) });
      if (resp.ok) {
        const list = await resp.json();
        for (const item of Array.isArray(list) ? list : []) {
          const mapped = mapHfItemToModel(item, hw, taskDef);
          if (mapped) hfItems.push(mapped);
        }
      } else {
        const isAuth = resp.status === 401 || resp.status === 403;
        hfError = isAuth
          ? `Hugging Face requiere token válido o acceso al recurso (HTTP ${resp.status}).`
          : `No se pudo consultar Hugging Face (HTTP ${resp.status}).`;
      }
    } catch (err) {
      hfError = err instanceof Error ? err.message : 'No se pudo consultar Hugging Face.';
    }
  }

  return {
    hardware: summary,
    task: taskDef.id,
    tasks: DISCOVERY_TASKS,
    models: hasQuery ? hfItems : [...official, ...hfItems],
    hasQuery,
    source: hasQuery ? 'huggingface' : 'recommended',
    query: trimmedQuery,
    hfError,
    hfTokenConfigured: Boolean(resolveHfToken(hfToken)),
  };
}
