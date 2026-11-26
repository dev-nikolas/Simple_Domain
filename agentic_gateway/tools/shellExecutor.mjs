// Simple Domain — 3-Tier Sandboxed Shell Executor (SRP)
// Nivel 1: Auto-ejecutar (solo lectura sin encadenamiento)
// Nivel 2: Pedir confirmación en chat (escritura / encadenamiento && ; | >)
// Nivel 3: Bloqueo duro (catastróficos o fuera del workspace)
// Interruptor Azure/Producción: RELIC_ENABLE_SHELL

import crypto from 'node:crypto';
import { exec } from 'node:child_process';
import { promisify } from 'node:util';

const execAsync = promisify(exec);
const MAX_OUTPUT_BYTES = 8 * 1024; // 8 KB
const SHELL_TIMEOUT_MS = 10000; // 10 s

const LEVEL3_BLOCKED_PATTERNS = [
  /\brm\s+-[a-z]*r[a-z]*f[a-z]*\s+\//i,
  /\brm\s+-[a-z]*f[a-z]*r[a-z]*\s+\//i,
  /\b(format|shutdown|reboot|halt|mkfs|fdisk|diskpart)\b/i,
  /\breg\s+delete\b/i,
  /\bdd\s+if=/i,
  /\bdel\s+\/s\s+\/q\s+[a-z]:\\/i,
  /(^|\s)\.\.[\\/]/,
];

const CHAINING_OR_REDIRECT_REGEX = /(&&|\|\||[;|><`]|[$]\()/;

const LEVEL1_READONLY_PATTERNS = [
  /^(ls|dir|pwd|whoami|hostname|date)(\s+[^&|;><`]+)?$/i,
  /^(cat|type|head|tail)\s+[a-zA-Z0-9._\\/-]+$/i,
  /^echo\s+[^&|;><`]+$/i,
  /^ping\s+(-[nc]\s+\d+\s+)?[a-zA-Z0-9._:-]+(\s+-[nc]\s+\d+)?$/i,
  /^git\s+(status|log|diff|branch|rev-parse)(\s+[^&|;><`]+)?$/i,
  /^(node|npm|python|python3)\s+(--version|-v)$/i,
  /^curl\s+(?!.*(-X\s*(POST|PUT|DELETE|PATCH)|--data|-d\s|-o\s|-O\b))[^&|;><`]+$/i,
];

const pendingApprovals = new Map();

export function isShellEnabled(env = process.env) {
  if (env.RELIC_ENABLE_SHELL === 'false' || env.RELIC_ENABLE_SHELL === '0') return false;
  if (env.NODE_ENV === 'production' && env.RELIC_ENABLE_SHELL !== 'true') return false;
  return true;
}

export function classifyShellCommand(rawCommand) {
  const cmd = String(rawCommand || '').trim();
  if (!cmd) {
    return { tier: 3, action: 'blocked', reason: 'Comando vacío.' };
  }
  for (const rx of LEVEL3_BLOCKED_PATTERNS) {
    if (rx.test(cmd)) {
      return { tier: 3, action: 'blocked', reason: 'Comando bloqueado por política de seguridad (Nivel 3).' };
    }
  }
  if (CHAINING_OR_REDIRECT_REGEX.test(cmd)) {
    return { tier: 2, action: 'approval_required', reason: 'Contiene operadores de encadenamiento o redirección (Nivel 2).' };
  }
  for (const rx of LEVEL1_READONLY_PATTERNS) {
    if (rx.test(cmd)) {
      return { tier: 1, action: 'auto', reason: 'Comando de solo lectura permitido automáticamente (Nivel 1).' };
    }
  }
  return { tier: 2, action: 'approval_required', reason: 'Requiere aprobación del usuario antes de ejecutarse (Nivel 2).' };
}

async function runRawCommand(command, cwd = process.cwd()) {
  const t0 = Date.now();
  try {
    const { stdout, stderr } = await execAsync(command, {
      cwd,
      timeout: SHELL_TIMEOUT_MS,
      maxBuffer: MAX_OUTPUT_BYTES * 2,
      windowsHide: true,
    });
    return {
      status: 'completed',
      command,
      stdout: String(stdout || '').slice(0, MAX_OUTPUT_BYTES),
      stderr: String(stderr || '').slice(0, MAX_OUTPUT_BYTES),
      durationMs: Date.now() - t0,
    };
  } catch (err) {
    return {
      status: 'error',
      command,
      stdout: String(err.stdout || '').slice(0, MAX_OUTPUT_BYTES),
      stderr: String(err.stderr || err.message || 'Error ejecutando comando').slice(0, MAX_OUTPUT_BYTES),
      durationMs: Date.now() - t0,
    };
  }
}

export async function executeShellTool(command, { cwd = process.cwd(), env = process.env } = {}) {
  if (!isShellEnabled(env)) {
    return {
      status: 'blocked',
      tier: 3,
      code: 'ERR_SHELL_DISABLED',
      error: 'La ejecución de consola está desactivada en este entorno (RELIC_ENABLE_SHELL=false).',
    };
  }

  const verdict = classifyShellCommand(command);
  if (verdict.tier === 3) {
    return { status: 'blocked', tier: 3, code: 'ERR_SHELL_BLOCKED', error: verdict.reason, command };
  }

  if (verdict.tier === 2) {
    const approvalId = `apr_${crypto.randomUUID().slice(0, 8)}`;
    pendingApprovals.set(approvalId, { command: String(command).trim(), cwd, createdAt: Date.now() });
    return {
      status: 'approval_required',
      tier: 2,
      approvalId,
      command: String(command).trim(),
      reason: verdict.reason,
    };
  }

  return runRawCommand(String(command).trim(), cwd);
}

export async function resolveShellApproval(approvalId, approved, { env = process.env } = {}) {
  if (!isShellEnabled(env)) {
    const err = new Error('Consola desactivada (RELIC_ENABLE_SHELL=false).');
    err.httpStatus = 403;
    throw err;
  }
  const entry = pendingApprovals.get(approvalId);
  if (!entry) {
    const err = new Error('Solicitud de aprobación no encontrada o ya expiró.');
    err.httpStatus = 404;
    throw err;
  }
  pendingApprovals.delete(approvalId);
  if (!approved) {
    return { status: 'rejected', approvalId, command: entry.command };
  }
  const out = await runRawCommand(entry.command, entry.cwd);
  return { ...out, approvalId };
}
