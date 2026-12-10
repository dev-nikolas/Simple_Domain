// Simple Domain — Catálogo Oficial de Modelos Recomendados (Copy Humano y Claro)

export const RECOMMENDED_MODELS = [
  {
    id: 'qwen2.5-coder-3b-instruct',
    repoId: 'Qwen/Qwen2.5-Coder-3B-Instruct',
    displayName: 'Qwen 2.5 Coder 3B',
    geminiTier: 'Programación y tareas complejas',
    taskLabel: 'Programación y Código',
    badge: 'IDEAL PARA CÓDIGO',
    recommendedQuant: 'q4_0_4x4',
    recommendedFwht: true,
    recommendedMaxSeqLen: 4096,
    recommendedSampling: { temperature: 0.2, top_p: 0.9, top_k: 40, repeat_penalty: 1.05 },
    estimatedRawSizeMB: 6180,
    estimatedRelicSizeMB: 1660,
    benchmarkSummary: 'Excelente para escribir, revisar y corregir código en múltiples lenguajes.',
    latencyNote: 'Recomendado en equipos con buena memoria libre.',
    description:
      'Diseñado para programar, analizar proyectos, editar archivos y automatizar tareas técnicas con alta precisión.',
  },
  {
    id: 'qwen2.5-1.5b-instruct',
    repoId: 'Qwen/Qwen2.5-1.5B-Instruct',
    displayName: 'Qwen 2.5 1.5B Instruct',
    geminiTier: 'Uso diario y español',
    taskLabel: 'Oficina y Español',
    badge: 'RECOMENDADO ESPAÑOL',
    recommendedQuant: 'int8_row',
    recommendedFwht: false,
    recommendedMaxSeqLen: 4096,
    recommendedSampling: { temperature: 0.7, top_p: 0.9, top_k: 40, repeat_penalty: 1.1 },
    estimatedRawSizeMB: 3090,
    estimatedRelicSizeMB: 1485,
    benchmarkSummary: 'Muy fluido en español, redacción, resúmenes y lectura de documentos.',
    latencyNote: 'Equilibrio ideal entre velocidad y calidad en equipos de oficina.',
    description:
      'Asistente ágil para conversaciones en español, análisis de documentos, correos y consultas diarias.',
  },
  {
    id: 'qwen2.5-coder-1.5b-instruct',
    repoId: 'Qwen/Qwen2.5-Coder-1.5B-Instruct',
    displayName: 'Qwen 2.5 Coder 1.5B',
    geminiTier: 'Código rápido y ligero',
    taskLabel: 'Programación y Código',
    badge: 'RÁPIDO Y LIGERO',
    recommendedQuant: 'q4_0_4x4',
    recommendedFwht: true,
    recommendedMaxSeqLen: 4096,
    recommendedSampling: { temperature: 0.2, top_p: 0.9, top_k: 40, repeat_penalty: 1.05 },
    estimatedRawSizeMB: 3090,
    estimatedRelicSizeMB: 890,
    benchmarkSummary: 'Genera scripts y resuelve dudas de programación con bajo consumo.',
    latencyNote: 'Responde rápido incluso en computadores de oficina.',
    description:
      'Pensado para crear scripts, revisar errores de código y trabajar con poca memoria RAM.',
  },
  {
    id: 'qwen2.5-coder-0.5b-instruct',
    repoId: 'Qwen/Qwen2.5-Coder-0.5B-Instruct',
    displayName: 'Qwen 2.5 Coder 0.5B',
    geminiTier: 'Ultra ligero',
    taskLabel: 'Oficina y Español',
    badge: 'ULTRA LIGERO',
    recommendedQuant: 'int8_row',
    recommendedFwht: false,
    recommendedMaxSeqLen: 4096,
    recommendedSampling: { temperature: 0.4, top_p: 0.9, top_k: 40, repeat_penalty: 1.05 },
    estimatedRawSizeMB: 990,
    estimatedRelicSizeMB: 270,
    benchmarkSummary: 'Consumo mínimo de memoria y arranque instantáneo.',
    latencyNote: 'Ideal para equipos básicos con 4 GB de RAM.',
    description:
      'Modelo ultracompacto para tareas rápidas en computadores con recursos muy limitados.',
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
