// Simple Domain — Perfilador de Hardware para Recomendación de Modelos Cuantizados
// Evalúa CPU, generación, soporte AVX2, RAM total/libre y recomienda cuantización (Q4 vs INT8).

import os from 'node:os';
import fs from 'node:fs';

export function parseCpuGeneration(cpuModel = '') {
  const model = String(cpuModel || '').trim();
  const intelCore = model.match(/i[3579]-(\d{4,5})/i);
  if (intelCore) {
    const num = intelCore[1];
    const gen = num.length >= 5 ? Number(num.slice(0, 2)) : Number(num.slice(0, 1));
    return { vendor: 'Intel', family: 'Core', generation: gen, avx2Likely: gen >= 4 };
  }
  const intelUltra = model.match(/Core\s+Ultra\s+\d/i);
  if (intelUltra) {
    return { vendor: 'Intel', family: 'Core Ultra', generation: 15, avx2Likely: true };
  }
  if (/Celeron|Pentium/i.test(model)) {
    const genMatch = model.match(/\b(N\d{3,4}|J\d{3,4}|G\d{3,4})\b/i);
    return { vendor: 'Intel', family: 'Celeron/Pentium', generation: genMatch ? genMatch[1] : null, avx2Likely: false };
  }
  const ryzen = model.match(/Ryzen\s+\d\s+(\d{4})/i);
  if (ryzen) {
    const series = Number(ryzen[1][0]);
    return { vendor: 'AMD', family: 'Ryzen', generation: series, avx2Likely: true };
  }
  if (/AMD/i.test(model)) {
    return { vendor: 'AMD', family: 'AMD', generation: null, avx2Likely: !/Athlon\s+II|FX-|Sempron/i.test(model) };
  }
  if (/Apple\s+M\d/i.test(model)) {
    return { vendor: 'Apple', family: 'Apple Silicon', generation: null, avx2Likely: true };
  }
  return { vendor: 'Desconocido', family: model || 'CPU Genérico', generation: null, avx2Likely: true };
}

function detectLinuxAvx2() {
  try {
    if (process.platform !== 'linux') return null;
    const cpuinfo = fs.readFileSync('/proc/cpuinfo', 'utf8');
    return /\bavx2\b/i.test(cpuinfo);
  } catch {
    return null;
  }
}

export function classifyFiveTierHardware(totalRamGB) {
  if (totalRamGB <= 4.5) return 'baja';
  if (totalRamGB <= 9) return 'media-baja';
  if (totalRamGB <= 18) return 'media';
  if (totalRamGB <= 36) return 'media-alta';
  return 'alta';
}

function classifyHardwareTier(totalRamGB) {
  if (totalRamGB < 7) {
    return {
      recommendedTier: 'low_4gb',
      recommendedQuant: 'q4_0_4x4',
      recommendedModelSlug: 'qwen2.5-coder-0.5b-instruct',
    };
  }
  if (totalRamGB < 12) {
    return {
      recommendedTier: 'mid_8gb',
      recommendedQuant: 'q4_0_4x4',
      recommendedModelSlug: 'qwen2.5-1.5b-instruct',
    };
  }
  return {
    recommendedTier: 'high_16gb_plus',
    recommendedQuant: 'q4_0_4x4',
    recommendedModelSlug: 'qwen2.5-coder-3b-instruct',
  };
}

function buildHardwareLimitations({ totalRamGB, avx2 }) {
  const limitations = [];
  if (totalRamGB < 8) {
    limitations.push(
      'Equipo con menos de 8 GB de RAM: el modo multiagente se ejecuta de forma secuencial y los documentos extensos quedan limitados.'
    );
  }
  if (!avx2) {
    limitations.push(
      'CPU sin soporte AVX2 verificado: el motor nativo requiere AVX2/FMA para aceleración óptima.'
    );
  }
  return limitations;
}

export function detectHardwareProfile(overrides = {}) {
  const cpus = overrides.cpus || os.cpus() || [];
  const cpuModel = overrides.cpuModel || cpus[0]?.model || 'CPU Desconocido';
  const logicalCores = overrides.logicalCores || cpus.length || 2;
  const totalBytes = overrides.totalMemBytes ?? os.totalmem();
  const freeBytes = overrides.freeMemBytes ?? os.freemem();

  const totalRamGB = Math.round((totalBytes / 1024 ** 3) * 100) / 100;
  const freeRamGB = Math.round((freeBytes / 1024 ** 3) * 100) / 100;
  const parsed = parseCpuGeneration(cpuModel);
  const linuxAvx2 = overrides.avx2 !== undefined ? overrides.avx2 : detectLinuxAvx2();
  const avx2 = linuxAvx2 !== null ? Boolean(linuxAvx2) : parsed.avx2Likely;
  const recommendedThreads = Math.max(1, logicalCores - 1);
  const tierInfo = classifyHardwareTier(totalRamGB);
  const hardwareTier5 = classifyFiveTierHardware(totalRamGB);
  const limitations = buildHardwareLimitations({ totalRamGB, avx2 });

  return {
    cpuModel,
    vendor: parsed.vendor,
    family: parsed.family,
    generation: parsed.generation,
    logicalCores,
    recommendedThreads,
    totalRamGB,
    freeRamGB,
    avx2,
    platform: process.platform,
    hardwareTier5,
    recommendedTier: tierInfo.recommendedTier,
    recommendedQuant: tierInfo.recommendedQuant,
    recommendedModelSlug: tierInfo.recommendedModelSlug,
    limitations,
  };
}

function estimateBenchmarkFromHardware(hw) {
  let tokPerSec;
  let ttftMs;
  if (!hw.avx2) {
    tokPerSec = Math.max(2.5, Math.round(hw.logicalCores * 0.9 * 10) / 10);
    ttftMs = 1450;
  } else if (hw.recommendedTier === 'high_16gb_plus') {
    tokPerSec = Math.min(38, Math.max(14, Math.round((hw.recommendedThreads * 2.4 + 6) * 10) / 10));
    ttftMs = 240;
  } else if (hw.recommendedTier === 'mid_8gb') {
    tokPerSec = Math.min(24, Math.max(8, Math.round((hw.recommendedThreads * 2.0 + 4) * 10) / 10));
    ttftMs = 380;
  } else {
    tokPerSec = Math.min(14, Math.max(4.5, Math.round((hw.recommendedThreads * 1.6 + 2) * 10) / 10));
    ttftMs = 620;
  }

  return {
    measured: false,
    engineOnline: false,
    tokPerSec,
    ttftMs,
    tokensGenerated: 0,
    elapsedMs: 0,
    recommendedTier: hw.recommendedTier,
    recommendedQuant: hw.recommendedQuant,
    recommendedModelSlug: hw.recommendedModelSlug,
    hardwareProfile: hw,
    note: 'Motor RELIC offline: estimación calibrada según CPU, AVX2 y RAM disponible.',
  };
}

export async function runShortBenchmark({ engineClient = null, hardwareProfile = null } = {}) {
  const hw = hardwareProfile || detectHardwareProfile();
  const fetchImpl = engineClient?.fetchImpl || globalThis.fetch;
  const baseUrl =
    typeof engineClient?.getBaseUrl === 'function'
      ? engineClient.getBaseUrl()
      : String(engineClient?.baseUrl || '').replace(/\/+$/, '');

  if (!engineClient || !baseUrl || typeof fetchImpl !== 'function') {
    return estimateBenchmarkFromHardware(hw);
  }

  const headers = {
    'Content-Type': 'application/json',
    ...(typeof engineClient.getAuthHeaders === 'function' ? engineClient.getAuthHeaders() : {}),
  };

  try {
    const startedAt = performance.now();
    const resp = await fetchImpl(`${baseUrl}/v1/chat/completions`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model: 'relic_core',
        messages: [{ role: 'user', content: 'Responde brevemente: benchmark listo.' }],
        max_tokens: 12,
        temperature: 0,
        stream: false,
      }),
      signal: AbortSignal.timeout(10000),
    });

    if (!resp.ok) {
      return estimateBenchmarkFromHardware(hw);
    }

    const afterHeaders = performance.now();
    const json = await resp.json();
    const finishedAt = performance.now();

    const elapsedMs = Math.max(1, Math.round(finishedAt - startedAt));
    const ttftMs = Number.isFinite(Number(json?.timings?.prompt_ms))
      ? Math.max(1, Math.round(Number(json.timings.prompt_ms)))
      : Math.max(1, Math.round(afterHeaders - startedAt));
    const text = String(json?.choices?.[0]?.message?.content || '');
    const tokensGenerated =
      Number(json?.usage?.completion_tokens || json?.timings?.predicted_n || 0) ||
      Math.max(1, Math.min(12, Math.ceil(text.length / 4) || 12));
    const tokPerSec = Number.isFinite(Number(json?.timings?.predicted_per_second))
      ? Math.round(Number(json.timings.predicted_per_second) * 100) / 100
      : Math.round((tokensGenerated / Math.max(0.001, elapsedMs / 1000)) * 100) / 100;

    return {
      measured: true,
      engineOnline: true,
      tokPerSec,
      ttftMs,
      tokensGenerated,
      elapsedMs,
      recommendedTier: hw.recommendedTier,
      recommendedQuant: hw.recommendedQuant,
      recommendedModelSlug: hw.recommendedModelSlug,
      hardwareProfile: hw,
    };
  } catch {
    return estimateBenchmarkFromHardware(hw);
  }
}

export function evaluateRecommendedModel(rec, hw, effectiveBudget = null) {
  let effectiveQuant = rec.recommendedQuant;
  let effectiveSizeMB = rec.estimatedRelicSizeMB;

  const budgetRamMB = Number(effectiveBudget?.ram_effective_mb);
  const hasBudget = Number.isFinite(budgetRamMB) && budgetRamMB > 0;
  const budgetRamGB = hasBudget ? Math.round((budgetRamMB / 1024) * 100) / 100 : hw.freeRamGB;

  // Si un modelo viene en INT8 por defecto pero la RAM efectiva es justa (< 4 GB), sugerir Q4_0_4x4 (~55% tamaño)
  if (effectiveQuant === 'int8_row' && budgetRamGB < 4.0) {
    effectiveQuant = 'q4_0_4x4';
    effectiveSizeMB = Math.round(rec.estimatedRelicSizeMB * 0.58);
  }

  const requiredRamGB = Math.round(((effectiveSizeMB / 1024) + 0.55) * 100) / 100;

  if (!hw.avx2) {
    return {
      ...rec,
      recommendedQuant: effectiveQuant,
      estimatedRelicSizeMB: effectiveSizeMB,
      estimatedRamGB: requiredRamGB,
      budgetRamGB,
      fitStatus: 'no_avx2',
      fitLabel: 'Sin AVX2',
      fitReason: `CPU (${hw.family}) sin soporte AVX2 verificado; puede fallar al ejecutar binario AVX2.`,
    };
  }

  const exceedsBudget = hasBudget
    ? requiredRamGB > budgetRamGB
    : requiredRamGB > hw.freeRamGB * 1.15 && requiredRamGB > hw.totalRamGB * 0.65;

  if (exceedsBudget) {
    return {
      ...rec,
      recommendedQuant: effectiveQuant,
      estimatedRelicSizeMB: effectiveSizeMB,
      estimatedRamGB: requiredRamGB,
      budgetRamGB,
      fitStatus: 'incompatible_ram',
      fitLabel: hasBudget ? 'Excede presupuesto' : 'RAM insuficiente',
      fitReason: hasBudget
        ? `Requiere ~${requiredRamGB} GB; presupuesto efectivo configurado: ${budgetRamGB} GB (${hw.totalRamGB} GB total en host).`
        : `Requiere ~${requiredRamGB} GB RAM; disponibles ${hw.freeRamGB} GB libres (${hw.totalRamGB} GB total).`,
    };
  }

  if (requiredRamGB > budgetRamGB * 0.82) {
    return {
      ...rec,
      recommendedQuant: effectiveQuant,
      estimatedRelicSizeMB: effectiveSizeMB,
      estimatedRamGB: requiredRamGB,
      budgetRamGB,
      fitStatus: 'tight',
      fitLabel: 'Ajustado',
      fitReason: `Ejecutable en ${effectiveQuant.toUpperCase()} (~${requiredRamGB} GB), ajustado al límite de ${budgetRamGB} GB.`,
    };
  }

  return {
    ...rec,
    recommendedQuant: effectiveQuant,
    estimatedRelicSizeMB: effectiveSizeMB,
    estimatedRamGB: requiredRamGB,
    budgetRamGB,
    fitStatus: 'optimal',
    fitLabel: 'Óptimo para este equipo',
    fitReason: `Se ajusta con holgura en ${effectiveQuant.toUpperCase()} (~${requiredRamGB} GB de ${budgetRamGB} GB disponibles).`,
  };
}
