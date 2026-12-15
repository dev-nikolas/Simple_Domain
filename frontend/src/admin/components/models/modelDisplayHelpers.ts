import { InstalledRelicModel } from '../../../types/models';

export interface ModelDisplayInfo {
  cleanName: string;
  familyChip: string;
  sizeChip: string | null;
  quantChip: string;
  isUncensored: boolean;
  requiredRamGB: number;
  speedLabel: string;
  speedWarning: string | null;
  idealFor: string;
}

const KNOWN_AUTHORS =
  /^(huihui[\s_-]*ai|bartowski|unsloth|mlx-community|thebloke|lmstudio-community|microsoft|google|meta-llama|qwen|deepseek-ai|mistralai)[\s/_-]+/i;

function extractParamCount(raw: string): number | null {
  const m = raw.match(/(\d+(?:\.\d+)?)\s*b\b/i);
  return m ? Number(m[1]) : null;
}

function detectFamily(raw: string): string {
  const s = raw.toLowerCase();
  if (s.includes('qwen3') || s.includes('qwen 3')) return 'Qwen 3';
  if (s.includes('qwen2.5') || s.includes('qwen 2.5')) return 'Qwen 2.5';
  if (s.includes('qwen2') || s.includes('qwen 2')) return 'Qwen 2';
  if (s.includes('qwen')) return 'Qwen';
  if (s.includes('llama')) return 'Llama';
  if (s.includes('deepseek')) return 'DeepSeek';
  if (s.includes('gemma')) return 'Gemma';
  if (s.includes('mistral') || s.includes('mixtral')) return 'Mistral';
  if (s.includes('phi')) return 'Phi';
  return 'RELIC';
}

function detectIdealFor(raw: string, paramsB: number | null): string {
  const s = raw.toLowerCase();
  if (s.includes('coder') || s.includes('code')) return 'Código y scripts';
  if (s.includes('r1') || s.includes('reason') || s.includes('think')) return 'Razonamiento';
  if (paramsB !== null && paramsB >= 7) return 'Análisis y chat avanzado';
  return 'Chat general y herramientas';
}

export function normalizeModelTitle(displayName: string, fallbackRaw = ''): string {
  const combined = `${displayName || ''} ${fallbackRaw || ''}`;
  const paramsB = extractParamCount(combined);
  const sizeSuffix = paramsB !== null ? `${paramsB}B` : null;

  let base = (displayName || fallbackRaw || '').replace(/[_-]+/g, ' ').trim();
  base = base.replace(KNOWN_AUTHORS, '').replace(/^(huihui\s+)+/i, '').trim();
  base = base
    .replace(/\bqwen\s*2\.5\b/gi, 'Qwen 2.5')
    .replace(/\bqwen\s*3\b/gi, 'Qwen 3')
    .replace(/\bqwen\s*2\b/gi, 'Qwen 2')
    .replace(/\bllama\s*(\d(?:\.\d)?)\b/gi, 'Llama $1')
    .replace(/\bgemma\s*(\d(?:\.\d)?)\b/gi, 'Gemma $1')
    .replace(/\bphi\s*(\d(?:\.\d)?)\b/gi, 'Phi $1')
    .replace(/\bdeepseek\b/gi, 'DeepSeek')
    .replace(/\bmistral\b/gi, 'Mistral')
    .replace(/\bcoder\b/gi, 'Coder')
    .replace(/\b(abliterated|uncensored|instruct|chat|gguf|relic|v\d+(?:\.\d+)?)\b/gi, '')
    .replace(/(\d+(?:\.\d+)?)\s*b\b/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

  if (/^\d+(?:\.\d+)?\b/.test(base)) {
    base = `${detectFamily(combined)} ${base.replace(/^\d+(?:\.\d+)?\s*/, '')}`.trim();
  }
  if (!base) base = detectFamily(combined);

  return sizeSuffix ? `${base} · ${sizeSuffix}` : base;
}

export function estimateSpeedAndRam(sizeMB: number, paramsB: number | null) {
  const diskGB = (sizeMB || 0) / 1024;
  const requiredRamGB = Math.max(0.8, Math.round((diskGB + 0.65) * 10) / 10);

  if (paramsB !== null && paramsB >= 7) {
    return {
      requiredRamGB,
      speedLabel: '2–6 tok/s en CPU',
      speedWarning: 'Modelo grande: puede responder lento sin GPU.',
    };
  }
  if (paramsB !== null && paramsB >= 3) {
    return {
      requiredRamGB,
      speedLabel: '8–16 tok/s en CPU',
      speedWarning: null,
    };
  }
  return {
    requiredRamGB,
    speedLabel: '18–35 tok/s en CPU',
    speedWarning: null,
  };
}

export function formatModelDisplayInfo(m: InstalledRelicModel): ModelDisplayInfo {
  const raw = `${m.displayName || ''} ${m.id || ''} ${m.slug || ''}`;
  const isUncensored = /abliterated|uncensored|dolphin|heretic/i.test(raw);
  const paramsB = extractParamCount(raw);
  const familyChip = detectFamily(raw);
  const sizeChip = paramsB !== null ? `${paramsB}B` : null;
  const quantRaw = String(
    (m as { quant?: string }).quant || (raw.toLowerCase().includes('int8') ? 'INT8' : 'Q4'),
  ).toUpperCase();
  const quantChip = quantRaw.includes('INT8') ? 'INT8' : quantRaw.includes('Q4') ? 'Q4' : quantRaw;
  const { requiredRamGB, speedLabel, speedWarning } = estimateSpeedAndRam(m.sizeMB || 0, paramsB);

  return {
    cleanName: normalizeModelTitle(m.displayName || m.id || '', raw),
    familyChip,
    sizeChip,
    quantChip,
    isUncensored,
    requiredRamGB,
    speedLabel,
    speedWarning,
    idealFor: detectIdealFor(raw, paramsB),
  };
}

export function formatCatalogSpecs(
  displayName: string,
  repoId: string,
  estimatedRelicSizeMB: number,
) {
  const raw = `${displayName} ${repoId}`;
  const paramsB = extractParamCount(raw);
  const { requiredRamGB, speedLabel, speedWarning } = estimateSpeedAndRam(
    estimatedRelicSizeMB,
    paramsB,
  );
  return {
    cleanName: normalizeModelTitle(displayName, repoId),
    requiredRamGB,
    speedLabel,
    speedWarning,
    idealFor: detectIdealFor(raw, paramsB),
  };
}
