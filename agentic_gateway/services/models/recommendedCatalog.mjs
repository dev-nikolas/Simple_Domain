// Simple Domain — Catálogo Oficial de Modelos Recomendados (Auditados en benchmarks/README.md)

export const RECOMMENDED_MODELS = [
  {
    id: 'qwen2.5-coder-3b-instruct',
    repoId: 'Qwen/Qwen2.5-Coder-3B-Instruct',
    displayName: 'Qwen 2.5 Coder 3B',
    geminiTier: 'Code & complex work',
    badge: 'RECOMENDADO #1 CÓDIGO',
    recommendedQuant: 'q4_0_4x4',
    recommendedFwht: true,
    estimatedRawSizeMB: 6180,
    estimatedRelicSizeMB: 1660,
    benchmarkSummary: '81.1% HumanEval (133/164) · 19/40 Frozen Suite',
    latencyNote: '0% pérdida en HumanEval respecto a INT8 ahorrando ~1 GB RAM',
    description:
      'Máxima capacidad en ingeniería de software, análisis profundo y refactorización en C99/Python/TS dentro del presupuesto de 2 GiB.',
  },
  {
    id: 'qwen2.5-1.5b-instruct',
    repoId: 'Qwen/Qwen2.5-1.5B-Instruct',
    displayName: 'Qwen 2.5 1.5B Instruct',
    geminiTier: 'Everyday help & Español',
    badge: 'RECOMENDADO #1 ESPAÑOL',
    recommendedQuant: 'int8_row',
    recommendedFwht: false,
    estimatedRawSizeMB: 3090,
    estimatedRelicSizeMB: 1485,
    benchmarkSummary: '93.3% Smoke Suite (28/30) · Latencia media 5.25s',
    latencyNote: 'Mejor seguimiento de instrucciones, pragmática en español y JSON estricto',
    description:
      'Asistencia conversacional ágil, extracción estructurada JSON y alta fidelidad semántica con baja latencia.',
  },
  {
    id: 'qwen2.5-coder-1.5b-instruct',
    repoId: 'Qwen/Qwen2.5-Coder-1.5B-Instruct',
    displayName: 'Qwen 2.5 Coder 1.5B',
    geminiTier: 'Fast coding',
    badge: 'EQUILIBRIO VELOCIDAD',
    recommendedQuant: 'q4_0_4x4',
    recommendedFwht: true,
    estimatedRawSizeMB: 3090,
    estimatedRelicSizeMB: 890,
    benchmarkSummary: '67.1% HumanEval (110/164) · TTFT 3.79s',
    latencyNote: 'Empata con llama.cpp Q8_0 (91.5% concordancia) con mitad de latencia que 3B',
    description:
      'Generación rápida de funciones, scripts y depuración ligera para equipos con RAM ajustada.',
  },
  {
    id: 'qwen2.5-coder-0.5b-instruct',
    repoId: 'Qwen/Qwen2.5-Coder-0.5B-Instruct',
    displayName: 'Qwen 2.5 Coder 0.5B',
    geminiTier: 'Speculative draft / Ultra-light',
    badge: 'DRAFT V2 / ULTRA LIGERO',
    recommendedQuant: 'q4_0_4x4',
    recommendedFwht: true,
    estimatedRawSizeMB: 990,
    estimatedRelicSizeMB: 270,
    benchmarkSummary: 'Draft Verificado (KL = 0.0) compatible con Qwen 2.5 3B',
    latencyNote: 'Consumo < 500 MB RAM · Acelerador especulativo para modelos Qwen 2.5',
    description:
      'Ideal para hardware ultracompacto o como modelo borrador (Speculative Decoding) junto a Qwen 2.5 Coder 3B.',
  },
];

export function slugifyModelSource(source) {
  const cleaned = String(source || '')
    .trim()
    .replace(/^git\s+clone\s+/i, '')
    .replace(/\.git$/i, '')
    .replace(/^https?:\/\/[^/]+\//i, '')
    .replace(/\/+(tree|resolve|blob)\/[^/]+.*$/i, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase();
  return cleaned || 'custom-relic-model';
}
