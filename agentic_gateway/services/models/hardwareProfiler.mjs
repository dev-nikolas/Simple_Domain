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

  return {
    cpuModel,
    vendor: parsed.vendor,
    family: parsed.family,
    generation: parsed.generation,
    logicalCores,
    recommendedThreads: Math.max(1, logicalCores - 1),
    totalRamGB,
    freeRamGB,
    avx2,
    platform: process.platform,
  };
}

export function evaluateRecommendedModel(rec, hw) {
  let effectiveQuant = rec.recommendedQuant;
  let effectiveSizeMB = rec.estimatedRelicSizeMB;

  // Si un modelo viene en INT8 por defecto pero la RAM libre es justa (< 4 GB), sugerir Q4_0_4x4 (~55% tamaño)
  if (effectiveQuant === 'int8_row' && hw.freeRamGB < 4.0) {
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
      fitStatus: 'no_avx2',
      fitLabel: 'Sin AVX2',
      fitReason: `CPU (${hw.family}) sin soporte AVX2 verificado; puede fallar al ejecutar binario AVX2.`,
    };
  }

  if (requiredRamGB > hw.freeRamGB * 1.15 && requiredRamGB > hw.totalRamGB * 0.65) {
    return {
      ...rec,
      recommendedQuant: effectiveQuant,
      estimatedRelicSizeMB: effectiveSizeMB,
      estimatedRamGB: requiredRamGB,
      fitStatus: 'incompatible_ram',
      fitLabel: 'RAM insuficiente',
      fitReason: `Requiere ~${requiredRamGB} GB RAM; disponibles ${hw.freeRamGB} GB libres (${hw.totalRamGB} GB total).`,
    };
  }

  if (requiredRamGB > hw.freeRamGB * 0.8) {
    return {
      ...rec,
      recommendedQuant: effectiveQuant,
      estimatedRelicSizeMB: effectiveSizeMB,
      estimatedRamGB: requiredRamGB,
      fitStatus: 'tight',
      fitLabel: 'Ajustado',
      fitReason: `Ejecutable en ${effectiveQuant.toUpperCase()} (~${requiredRamGB} GB), aunque justo con ${hw.freeRamGB} GB libres.`,
    };
  }

  return {
    ...rec,
    recommendedQuant: effectiveQuant,
    estimatedRelicSizeMB: effectiveSizeMB,
    estimatedRamGB: requiredRamGB,
    fitStatus: 'optimal',
    fitLabel: 'Óptimo para este equipo',
    fitReason: `Se ajusta con holgura en ${effectiveQuant.toUpperCase()} (~${requiredRamGB} GB de ${hw.freeRamGB} GB libres).`,
  };
}
