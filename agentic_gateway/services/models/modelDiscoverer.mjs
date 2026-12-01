// Simple Domain — Descubridor de Modelos por Hardware y Tarea (Hugging Face + Oficiales)
import { RECOMMENDED_MODELS, slugifyModelSource } from './recommendedCatalog.mjs';
import { detectHardwareProfile, evaluateRecommendedModel } from './hardwareProfiler.mjs';

export const DISCOVERY_TASKS = [
  { id: 'all', label: 'Todos', hfQuery: 'Qwen2.5 Instruct' },
  { id: 'office', label: 'Oficina y Español', hfQuery: 'Qwen2.5 1.5B Instruct' },
  { id: 'documents', label: 'Documentos (PDF / Excel)', hfQuery: 'Qwen2.5 Instruct' },
  { id: 'legal', label: 'Leyes y Cumplimiento', hfQuery: 'Llama 3.2 1B Instruct' },
  { id: 'coding', label: 'Programación y Código', hfQuery: 'Qwen2.5 Coder Instruct' },
  { id: 'security', label: 'Seguridad Informática', hfQuery: 'Qwen2.5 Coder Instruct' },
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

export async function discoverModelsForHardware({
  task = 'all',
  query = '',
  fetchImpl = globalThis.fetch,
  hardwareOverrides = {},
} = {}) {
  const hw = detectHardwareProfile(hardwareOverrides);
  const summary = buildHumanHardwareSummary(hw);
  const taskDef = DISCOVERY_TASKS.find((t) => t.id === task) || DISCOVERY_TASKS[0];

  const official = RECOMMENDED_MODELS
    .filter((m) => task === 'all' || (TASK_BY_OFFICIAL[m.id] || ['all']).includes(task))
    .map((rec) => {
      const ev = evaluateRecommendedModel(rec, hw);
      const human = toHumanFit(ev.fitStatus);
      return {
        id: rec.id,
        slug: slugifyModelSource(rec.repoId),
        repoId: rec.repoId,
        displayName: rec.displayName,
        taskLabel: rec.taskLabel || rec.geminiTier,
        description: rec.description,
        recommendedQuant: ev.recommendedQuant,
        recommendedFwht: rec.recommendedFwht,
        estimatedRelicSizeMB: ev.estimatedRelicSizeMB,
        fitStatus: ev.fitStatus,
        fitLabel: human.label,
        source: 'official',
      };
    });

  const searchTerm = (query || taskDef.hfQuery).trim();
  const hfItems = [];
  if (typeof fetchImpl === 'function') {
    try {
      const url = `https://huggingface.co/api/models?search=${encodeURIComponent(searchTerm)}&filter=text-generation&sort=downloads&direction=-1&limit=6`;
      const resp = await fetchImpl(url, { signal: AbortSignal.timeout(4500) });
      if (resp.ok) {
        const list = await resp.json();
        const existingRepos = new Set(official.map((o) => o.repoId.toLowerCase()));
        for (const item of Array.isArray(list) ? list : []) {
          const repoId = String(item?.id || '');
          if (!repoId || existingRepos.has(repoId.toLowerCase())) continue;
          const estMB = estimateSizeMBFromId(repoId);
          const ev = evaluateRecommendedModel({ recommendedQuant: 'q4_0_4x4', estimatedRelicSizeMB: estMB }, hw);
          const human = toHumanFit(ev.fitStatus);
          hfItems.push({
            id: slugifyModelSource(repoId),
            slug: slugifyModelSource(repoId),
            repoId,
            displayName: repoId.split('/').pop() || repoId,
            taskLabel: taskDef.label,
            description: `Modelo comunitario de Hugging Face para ${taskDef.label.toLowerCase()} (${Number(item.downloads || 0).toLocaleString()} descargas).`,
            recommendedQuant: 'q4_0_4x4',
            recommendedFwht: true,
            estimatedRelicSizeMB: estMB,
            fitStatus: ev.fitStatus,
            fitLabel: human.label,
            source: 'huggingface',
          });
        }
      }
    } catch {
      // Fallback limpio: devolver solo los oficiales si no hay internet o HF falla
    }
  }

  return { hardware: summary, task: taskDef.id, tasks: DISCOVERY_TASKS, models: [...official, ...hfItems] };
}
