// Simple Domain — 3-Tier Sandboxed Shell Executor (SRP)
// Nivel 1: Auto-ejecutar (solo lectura sin encadenamiento)
// Nivel 2: Pedir confirmación en chat (escritura / encadenamiento && ; | >)
// Nivel 3: Bloqueo duro (catastróficos o fuera del workspace)
// Interruptor Azure/Producción: RELIC_ENABLE_SHELL

import crypto from 'node:crypto';
import { exec, spawn } from 'node:child_process';

const MAX_OUTPUT_BYTES = 8 * 1024; // 8 KB
const SHELL_TIMEOUT_MS = 10000; // 10 s
const SHELL_APPROVAL_TTL_MS = 60000; // 60 s
const MAX_PENDING_APPROVALS = 100;

function killProcessTree(pid) {
  if (!pid) return;
  try {
    if (process.platform === 'win32') {
      exec(`taskkill /pid ${pid} /T /F`, { windowsHide: true }, () => {});
    } else {
      process.kill(pid, 'SIGKILL');
    }
  } catch {
    // Proceso ya terminado
  }
}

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

const SENSITIVE_READONLY_PATH_REGEX = /(?:^|[\s/\\])\.env(?:\b|\.|[\s/\\]|$)|\/etc\/(?:passwd|shadow|sudoers)\b|169\.254\.169\.254|metadata\.google\.internal|metadata\.azure\.internal|(?:^|[\s/\\])\.ssh(?:[/\\]|$)|\bid_rsa\b/i;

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
  if (SENSITIVE_READONLY_PATH_REGEX.test(cmd)) {
    return { tier: 3, action: 'blocked', reason: 'Acceso bloqueado a ruta o endpoint sensible (Nivel 3).' };
  }
  for (const rx of LEVEL1_READONLY_PATTERNS) {
    if (rx.test(cmd)) {
      return { tier: 1, action: 'auto', reason: 'Comando de solo lectura permitido automáticamente (Nivel 1).' };
    }
  }
  return { tier: 2, action: 'approval_required', reason: 'Requiere aprobación del usuario antes de ejecutarse (Nivel 2).' };
}

function runRawCommand(command, cwd = process.cwd(), { onOutput = null, abortSignal = null } = {}) {
  return new Promise((resolve) => {
    const t0 = Date.now();
    let stdout = '';
    let stderr = '';
    let settled = false;

    const child = spawn(command, {
      cwd,
      shell: true,
      windowsHide: true,
    });

    const finish = (status, extraErr = '') => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (abortSignal) abortSignal.removeEventListener('abort', onAbort);
      const finalErr = extraErr ? (stderr ? `${stderr}\n${extraErr}` : extraErr) : stderr;
      resolve({
        status,
        command,
        stdout: stdout.slice(0, MAX_OUTPUT_BYTES),
        stderr: finalErr.slice(0, MAX_OUTPUT_BYTES),
        durationMs: Date.now() - t0,
      });
    };

    const onAbort = () => {
      killProcessTree(child.pid);
      finish('error', 'Comando detenido por el usuario.');
    };
    if (abortSignal) {
      if (abortSignal.aborted) {
        killProcessTree(child.pid);
        return finish('error', 'Comando detenido por el usuario.');
      }
      abortSignal.addEventListener('abort', onAbort, { once: true });
    }

    const timer = setTimeout(() => {
      killProcessTree(child.pid);
      finish('error', `Timeout excedido (${SHELL_TIMEOUT_MS / 1000}s).`);
    }, SHELL_TIMEOUT_MS);

    const pushChunk = (isErr, buf) => {
      const text = buf.toString('utf8');
      if (isErr) {
        if (stderr.length < MAX_OUTPUT_BYTES) stderr += text;
      } else {
        if (stdout.length < MAX_OUTPUT_BYTES) stdout += text;
      }
      if (onOutput) {
        onOutput((stdout + (stderr ? `\n${stderr}` : '')).slice(0, MAX_OUTPUT_BYTES));
      }
    };

    child.stdout?.on('data', (d) => pushChunk(false, d));
    child.stderr?.on('data', (d) => pushChunk(true, d));
    child.on('error', (err) => finish('error', err.message));
    child.on('close', (code) => finish(code === 0 ? 'completed' : 'error'));
  });
}

export async function executeShellTool(command, { cwd = process.cwd(), env = process.env, onOutput = null, abortSignal = null } = {}) {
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
    const now = Date.now();
    for (const [id, entry] of pendingApprovals.entries()) {
      if (entry.expiresAt && now > entry.expiresAt) {
        clearTimeout(entry.timer);
        pendingApprovals.delete(id);
      }
    }
    if (pendingApprovals.size >= MAX_PENDING_APPROVALS) {
      const oldestKey = pendingApprovals.keys().next().value;
      if (oldestKey !== undefined) {
        const oldest = pendingApprovals.get(oldestKey);
        if (oldest?.timer) clearTimeout(oldest.timer);
        pendingApprovals.delete(oldestKey);
      }
    }
    const approvalId = `apr_${crypto.randomUUID().slice(0, 8)}`;
    const expiresAt = now + SHELL_APPROVAL_TTL_MS;
    const timer = setTimeout(() => {
      pendingApprovals.delete(approvalId);
      console.info(`[Audit:shell] approvalId=${approvalId} expired (auto-rejected after ${SHELL_APPROVAL_TTL_MS}ms)`);
    }, SHELL_APPROVAL_TTL_MS);
    timer.unref?.();
    pendingApprovals.set(approvalId, { command: String(command).trim(), cwd, createdAt: now, expiresAt, timer });
    return {
      status: 'approval_required',
      tier: 2,
      approvalId,
      expiresInMs: SHELL_APPROVAL_TTL_MS,
      command: String(command).trim(),
      reason: `${verdict.reason} (expira en 60s)`,
    };
  }

  console.info(`[ToolExec] spawn shell: ${String(command).trim()}`);
  return runRawCommand(String(command).trim(), cwd, { onOutput, abortSignal });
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
  clearTimeout(entry.timer);
  pendingApprovals.delete(approvalId);
  if (entry.expiresAt && Date.now() > entry.expiresAt) {
    return { status: 'rejected', approvalId, command: entry.command, reason: 'Expirada (60s).' };
  }
  if (!approved) {
    return { status: 'rejected', approvalId, command: entry.command };
  }
  console.info(`[ToolExec] spawn approved shell: ${entry.command}`);
  const out = await runRawCommand(entry.command, entry.cwd);
  return { ...out, approvalId };
}
