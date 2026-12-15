import fs from 'fs';
import os from 'os';
import path from 'path';
import { execSync } from 'child_process';

const DATA_DIR = process.env.RELIC_DATA_DIR || '/data/relic';
const CONFIG_DIR = path.join(DATA_DIR, 'config');
const CONFIG_FILE = path.join(CONFIG_DIR, 'resources.json');

const PROFILES = Object.freeze({
  conservative: Object.freeze({
    label: 'Conservador',
    ram_budget_mode: 'pct', ram_budget_pct: 50, ram_budget_mb: 6144, ram_reserve_mb: 4096,
    allow_swap_spill: false, max_inference_threads: 2, power_profile: 'power_saver',
    max_prefill_chunk_tokens: 16, max_context_tokens: 2048, disk_min_free_gb: 10, enforce_mode: 'warn',
  }),
  balanced: Object.freeze({
    label: 'Balanceado',
    ram_budget_mode: 'pct', ram_budget_pct: 70, ram_budget_mb: 8192, ram_reserve_mb: 2048,
    allow_swap_spill: false, max_inference_threads: 2, power_profile: 'balanced',
    max_prefill_chunk_tokens: 32, max_context_tokens: 4096, disk_min_free_gb: 10, enforce_mode: 'warn',
  }),
  max: Object.freeze({
    label: 'Máximo (usar lo que necesite)',
    ram_budget_mode: 'auto', ram_budget_pct: 90, ram_budget_mb: 65536, ram_reserve_mb: 1536,
    allow_swap_spill: false, max_inference_threads: 4, power_profile: 'performance',
    max_prefill_chunk_tokens: 64, max_context_tokens: 4096, disk_min_free_gb: 10, enforce_mode: 'warn',
  }),
});

const DEFAULTS = Object.freeze({
  profile: 'balanced',         // conservative|balanced|max|custom
  ram_budget_mode: 'pct',      // auto|pct|mb
  ram_budget_pct: 70,
  ram_budget_mb: 8192,
  ram_reserve_mb: 2048,
  allow_swap_spill: false,
  max_inference_threads: 2,
  power_profile: 'balanced',   // power_saver|balanced|performance
  max_prefill_chunk_tokens: 32,
  max_context_tokens: 4096,
  disk_min_free_gb: 10,
  enforce_mode: 'warn',        // warn|block
  formatPolicy: 'gguf_direct', // gguf_direct|relic_optimized
  autoTuned: true,
});

function ensureDir() { fs.mkdirSync(CONFIG_DIR, { recursive: true }); }

function readRaw() {
  try {
    const raw = fs.readFileSync(CONFIG_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function toInt(v, fallback) {
  const n = Number(v);
  return Number.isFinite(n) ? Math.floor(n) : fallback;
}
function toBool(v, fallback) {
  if (typeof v === 'boolean') return v;
  if (v === 'true') return true;
  if (v === 'false') return false;
  return fallback;
}
function clampNum(n, min, max) { return Math.min(max, Math.max(min, n)); }

function normalizeConfig(raw) {
  const profile = ['conservative', 'balanced', 'max', 'custom'].includes(raw.profile) ? raw.profile : DEFAULTS.profile;
  const mode = raw.ram_budget_mode === 'mb' ? 'mb' : (raw.ram_budget_mode === 'auto' ? 'auto' : DEFAULTS.ram_budget_mode);
  const power = ['power_saver', 'balanced', 'performance'].includes(raw.power_profile) ? raw.power_profile : DEFAULTS.power_profile;
  const enforce = raw.enforce_mode === 'block' ? 'block' : DEFAULTS.enforce_mode;
  const formatPolicy = raw.formatPolicy === 'relic_optimized' ? 'relic_optimized' : DEFAULTS.formatPolicy;
  return {
    profile,
    ram_budget_mode: mode,
    ram_budget_pct: clampNum(toInt(raw.ram_budget_pct, DEFAULTS.ram_budget_pct), 10, 95),
    ram_budget_mb: clampNum(toInt(raw.ram_budget_mb, DEFAULTS.ram_budget_mb), 512, 262144),
    ram_reserve_mb: clampNum(toInt(raw.ram_reserve_mb, DEFAULTS.ram_reserve_mb), 512, 65536),
    allow_swap_spill: toBool(raw.allow_swap_spill, DEFAULTS.allow_swap_spill),
    max_inference_threads: clampNum(toInt(raw.max_inference_threads, DEFAULTS.max_inference_threads), 1, 256),
    power_profile: power,
    max_prefill_chunk_tokens: clampNum(toInt(raw.max_prefill_chunk_tokens, DEFAULTS.max_prefill_chunk_tokens), 1, 4096),
    max_context_tokens: clampNum(toInt(raw.max_context_tokens, DEFAULTS.max_context_tokens), 256, 262144),
    disk_min_free_gb: clampNum(toInt(raw.disk_min_free_gb, DEFAULTS.disk_min_free_gb), 1, 100000),
    enforce_mode: enforce,
    formatPolicy,
    autoTuned: toBool(raw.autoTuned, DEFAULTS.autoTuned),
  };
}

export function getResourceConfig() {
  return normalizeConfig(readRaw());
}

export function getResourceProfiles() {
  return Object.entries(PROFILES).map(([id, p]) => ({ id, label: p.label, ...p }));
}

export function applyResourceProfile(profileId) {
  const preset = PROFILES[profileId];
  if (!preset) return { ok: false, errors: [`Perfil inválido: ${profileId}`] };
  return saveResourceConfig({ profile: profileId, ...preset, autoTuned: false });
}

export function validateResourceConfigPatch(patch) {
  const errors = [];
  const p = patch && typeof patch === 'object' ? patch : {};
  const num = (key, min, max) => {
    if (!(key in p)) return undefined;
    const n = Number(p[key]);
    if (!Number.isFinite(n) || Math.floor(n) !== n) { errors.push(`${key} debe ser entero`); return undefined; }
    if (n < min || n > max) { errors.push(`${key} fuera de rango [${min}, ${max}]`); return undefined; }
    return n;
  };
  const out = {};
  if ('profile' in p) {
    if (!['conservative', 'balanced', 'max', 'custom'].includes(p.profile)) errors.push('profile inválido (conservative|balanced|max|custom)');
    else out.profile = p.profile;
  }
  if ('ram_budget_mode' in p) {
    if (!['auto', 'pct', 'mb'].includes(p.ram_budget_mode)) errors.push('ram_budget_mode inválido (auto|pct|mb)');
    else out.ram_budget_mode = p.ram_budget_mode;
  }
  const pct = num('ram_budget_pct', 10, 95); if (pct !== undefined) out.ram_budget_pct = pct;
  const rb = num('ram_budget_mb', 512, 262144); if (rb !== undefined) out.ram_budget_mb = rb;
  const rr = num('ram_reserve_mb', 512, 65536); if (rr !== undefined) out.ram_reserve_mb = rr;
  const th = num('max_inference_threads', 1, 256); if (th !== undefined) out.max_inference_threads = th;
  const pc = num('max_prefill_chunk_tokens', 1, 4096); if (pc !== undefined) out.max_prefill_chunk_tokens = pc;
  const ctx = num('max_context_tokens', 256, 262144); if (ctx !== undefined) out.max_context_tokens = ctx;
  const dsk = num('disk_min_free_gb', 1, 100000); if (dsk !== undefined) out.disk_min_free_gb = dsk;
  if ('allow_swap_spill' in p) {
    if (typeof p.allow_swap_spill !== 'boolean') errors.push('allow_swap_spill debe ser boolean');
    else out.allow_swap_spill = p.allow_swap_spill;
  }
  if ('power_profile' in p) {
    if (!['power_saver', 'balanced', 'performance'].includes(p.power_profile)) errors.push('power_profile inválido');
    else out.power_profile = p.power_profile;
  }
  if ('enforce_mode' in p) {
    if (!['warn', 'block'].includes(p.enforce_mode)) errors.push('enforce_mode inválido (warn|block)');
    else out.enforce_mode = p.enforce_mode;
  }
  if ('formatPolicy' in p) {
    if (!['gguf_direct', 'relic_optimized'].includes(p.formatPolicy)) errors.push('formatPolicy inválido (gguf_direct|relic_optimized)');
    else out.formatPolicy = p.formatPolicy;
  }
  if ('autoTuned' in p) {
    out.autoTuned = Boolean(p.autoTuned);
  }
  return { ok: errors.length === 0, errors, value: out };
}

export function saveResourceConfig(patch) {
  const { ok, errors, value } = validateResourceConfigPatch(patch);
  if (!ok) return { ok: false, errors };
  const current = getResourceConfig();
  const next = { ...current, ...value, updatedAt: new Date().toISOString() };
  ensureDir();
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(next, null, 2), 'utf8');
  try { fs.chmodSync(CONFIG_FILE, 0o600); } catch (err) {
    console.warn('[ResourceConfig] chmod 0600 skipped:', err?.message || err);
  }
  return { ok: true, config: getResourceConfig() };
}

function readMemInfo() {
  try {
    const raw = fs.readFileSync('/proc/meminfo', 'utf8');
    const get = (k) => {
      const m = raw.match(new RegExp(`^${k}:\\s+(\\d+)\\s+kB`, 'm'));
      return m ? Math.floor(Number(m[1]) / 1024) : null; // MB
    };
    return {
      ram_total_mb: get('MemTotal'),
      ram_available_mb: get('MemAvailable'),
      ram_free_mb: get('MemFree'),
      swap_total_mb: get('SwapTotal'),
      swap_free_mb: get('SwapFree'),
    };
  } catch {
    const total = Math.floor(os.totalmem() / (1024 * 1024));
    const free = Math.floor(os.freemem() / (1024 * 1024));
    return { ram_total_mb: total, ram_available_mb: free, ram_free_mb: free, swap_total_mb: null, swap_free_mb: null };
  }
}

function readDiskFreeGb(targetPath) {
  const candidates = [targetPath, '/'];
  for (const p of candidates) {
    try {
      if (!p) continue;
      const out = execSync(`df -Pk ${JSON.stringify(p)} 2>/dev/null | tail -1 | awk '{print $4}'`, { encoding: 'utf8', timeout: 2000 }).trim();
      const kb = Number(out);
      if (out && Number.isFinite(kb) && kb > 0) return Math.floor((kb / 1024 / 1024) * 100) / 100;
    } catch (err) {
      console.warn('[ResourceConfig] df probe failed:', err?.message || err);
    }
  }
  return null;
}

export function getHostSnapshot() {
  const mem = readMemInfo();
  const cpuCores = os.cpus()?.length || 1;
  const diskFreeGb = readDiskFreeGb(DATA_DIR);
  return { ...mem, cpu_cores: cpuCores, disk_free_gb: diskFreeGb, data_dir: DATA_DIR };
}

export function computeEffectiveLimits(config = getResourceConfig(), host = getHostSnapshot()) {
  const total = Number(host.ram_total_mb) || 0;
  const available = Number(host.ram_available_mb) || 0;
  const cores = Number(host.cpu_cores) || 1;
  const diskFreeGb = Number(host.disk_free_gb);

  let ramDesiredMb;
  let desiredLabel;
  if (config.ram_budget_mode === 'mb') {
    ramDesiredMb = config.ram_budget_mb;
    desiredLabel = `fijo ${ramDesiredMb}MB`;
  } else if (config.ram_budget_mode === 'auto') {
    // "Usar lo que necesite": sin tope artificial; el límite real es la RAM disponible menos reserva.
    ramDesiredMb = Math.max(0, total);
    desiredLabel = `auto (todo el equipo)`;
  } else {
    ramDesiredMb = Math.floor(total * (config.ram_budget_pct / 100));
    desiredLabel = `${config.ram_budget_pct}% de ${total}MB`;
  }
  const ramSafeMb = Math.max(0, available - config.ram_reserve_mb);
  const ramEffectiveMb = Math.min(ramDesiredMb, ramSafeMb);

  let ramLimitReason = 'desired_budget';
  if (config.ram_budget_mode === 'auto') {
    ramLimitReason = ramEffectiveMb === ramSafeMb ? 'available_after_reserve' : 'auto';
  } else if (ramEffectiveMb === ramSafeMb && ramSafeMb < ramDesiredMb) {
    ramLimitReason = 'available_after_reserve';
  } else {
    ramLimitReason = 'desired_budget';
  }

  const threadsEffective = Math.min(config.max_inference_threads, cores);
  const threadsReason = threadsEffective < config.max_inference_threads ? 'cpu_cores' : 'desired_budget';

  return {
    ram_desired_mb: ramDesiredMb,
    ram_safe_mb: ramSafeMb,
    ram_effective_mb: ramEffectiveMb,
    ram_limit_reason: ramLimitReason, // desired_budget | available_after_reserve | auto
    ram_budget_explanation: `modo=${config.ram_budget_mode} (${desiredLabel}), seguro_ahora=${ramSafeMb}MB (available ${available}MB - reserve ${config.ram_reserve_mb}MB), efectivo=${ramEffectiveMb}MB`,
    threads_effective: threadsEffective,
    threads_limit_reason: threadsReason,
    disk_free_gb: Number.isFinite(diskFreeGb) ? diskFreeGb : null,
    disk_min_free_gb: config.disk_min_free_gb,
  };
}

export function getResourceConfigStatus() {
  const config = getResourceConfig();
  const host = getHostSnapshot();
  const effective = computeEffectiveLimits(config, host);
  return { config, host, effective, profiles: getResourceProfiles() };
}

function bytesToMb(bytes) { return Math.ceil(Number(bytes || 0) / (1024 * 1024)); }
function bytesToGb(bytes) { return Number(bytes || 0) / (1024 * 1024 * 1024); }

export function evaluateModelBudget({ sizeBytes = null, estimatedRelicSizeMB = null, kvOverheadMb = null } = {}) {
  const status = getResourceConfigStatus();
  const { config, host, effective } = status;
  const hasRealSize = Number(sizeBytes) > 0;
  const baseMb = hasRealSize ? bytesToMb(sizeBytes) : Math.ceil(Number(estimatedRelicSizeMB || 0));
  const sizeEstimated = !hasRealSize;
  // KV/activations overhead: explicit if given, else conservative default based on model size.
  const overheadExplicit = (kvOverheadMb !== null && kvOverheadMb !== undefined && Number.isFinite(Number(kvOverheadMb)) && Number(kvOverheadMb) >= 0);
  const overheadMb = overheadExplicit
    ? Math.ceil(Number(kvOverheadMb))
    : Math.max(256, Math.ceil(baseMb * 0.20)); // default 20% + min 256MB
  const requiredRamMb = baseMb + overheadMb;
  const requiredDiskGb = bytesToGb((hasRealSize ? Number(sizeBytes) : baseMb * 1024 * 1024));

  const diskFreeGb = Number(host.disk_free_gb);
  const diskMinFreeGb = Number(config.disk_min_free_gb);
  const diskAfterGb = Number.isFinite(diskFreeGb) ? (diskFreeGb - requiredDiskGb) : null;
  const diskOk = Number.isFinite(diskAfterGb) ? (diskAfterGb >= diskMinFreeGb) : true; // if unknown, don't hard block on disk

  const ramOk = requiredRamMb <= effective.ram_effective_mb;
  const reasons = [];
  if (!ramOk) {
    reasons.push({
      code: 'BUDGET_RAM_EXCEEDED',
      message: `RAM insuficiente para presupuesto: requiere ~${requiredRamMb} MB (modelo ${baseMb} MB${sizeEstimated ? ' estimado' : ' real'} + overhead KV/activaciones ${overheadMb} MB), efectivo ${effective.ram_effective_mb} MB (${effective.ram_budget_explanation}).`,
    });
  }
  if (!diskOk) {
    reasons.push({
      code: 'BUDGET_DISK_EXCEEDED',
      message: `Disco insuficiente: requiere ~${requiredDiskGb.toFixed(2)} GB, libre ${diskFreeGb.toFixed(2)} GB, mínimo libre configurado ${diskMinFreeGb} GB.`,
    });
  }

  const ok = reasons.length === 0;
  return {
    ok,
    enforce_mode: config.enforce_mode,
    blocked: !ok && config.enforce_mode === 'block',
    warning: !ok && config.enforce_mode === 'warn',
    reasons,
    estimate: {
      size_bytes: hasRealSize ? Number(sizeBytes) : null,
      size_mb: baseMb,
      size_estimated: sizeEstimated,
      kv_overhead_mb: overheadMb,
      required_ram_mb: requiredRamMb,
      required_disk_gb: Number(requiredDiskGb.toFixed(3)),
    },
    effective,
    host: { ram_total_mb: host.ram_total_mb, ram_available_mb: host.ram_available_mb, disk_free_gb: host.disk_free_gb, cpu_cores: host.cpu_cores },
    config: {
      allow_swap_spill: config.allow_swap_spill,
      enforce_mode: config.enforce_mode,
      ram_reserve_mb: config.ram_reserve_mb,
    },
  };
}
