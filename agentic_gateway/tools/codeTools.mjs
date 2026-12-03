// Simple Domain — Ejecución Multi-Lenguaje, Edición con Diff y Monitor de Procesos Activos
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { exec, spawn } from 'node:child_process';
import { APPROVAL_TTL_MS, MAX_TOOL_OUTPUT_CHARS, TOOL_TIMEOUT_MS, truncateOutput } from './namedTools.mjs';
import { resolveAllowedPath, writeFileTool, createFolderTool } from './fileTools.mjs';
export { writeFileTool, createFolderTool };

const LANGUAGE_RUNNERS = {
  python: { ext: '.py', cmd: process.platform === 'win32' ? 'python' : 'python3', args: (f) => [f] },
  py: { ext: '.py', cmd: process.platform === 'win32' ? 'python' : 'python3', args: (f) => [f] },
  node: { ext: '.mjs', cmd: 'node', args: (f) => [f] },
  javascript: { ext: '.mjs', cmd: 'node', args: (f) => [f] },
  js: { ext: '.mjs', cmd: 'node', args: (f) => [f] },
  typescript: { ext: '.ts', cmd: 'npx', args: (f) => ['tsx', f] },
  ts: { ext: '.ts', cmd: 'npx', args: (f) => ['tsx', f] },
  bash: { ext: '.sh', cmd: 'bash', args: (f) => [f] },
  sh: { ext: '.sh', cmd: 'sh', args: (f) => [f] },
  powershell: { ext: '.ps1', cmd: 'powershell', args: (f) => ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', f] },
  ps1: { ext: '.ps1', cmd: 'powershell', args: (f) => ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', f] },
  go: { ext: '.go', cmd: 'go', args: (f) => ['run', f] },
  ruby: { ext: '.rb', cmd: 'ruby', args: (f) => [f] },
  php: { ext: '.php', cmd: 'php', args: (f) => [f] },
  rust: { ext: '.rs', cmd: 'rustc', args: (f, bin) => [f, '-o', bin], runBin: true },
  c: { ext: '.c', cmd: 'gcc', args: (f, bin) => [f, '-o', bin], runBin: true },
  cpp: { ext: '.cpp', cmd: 'g++', args: (f, bin) => [f, '-o', bin], runBin: true },
  java: { ext: '.java', cmd: 'java', args: (f) => [f] },
};

const activeProcesses = new Map();
const pendingCodeApprovals = new Map();

function killPidTree(pid) {
  if (!pid) return;
  try {
    if (process.platform === 'win32') exec(`taskkill /pid ${pid} /T /F`, { windowsHide: true }, () => {});
    else process.kill(pid, 'SIGKILL');
  } catch { /* terminado */ }
}

export function listActiveProcesses() {
  const now = Date.now();
  return [...activeProcesses.values()].map((p) => ({
    id: p.id, name: p.name, command: p.command, pid: p.pid, elapsedMs: now - p.startedAt,
  }));
}

export function killActiveProcess(id) {
  const proc = activeProcesses.get(id);
  if (!proc) return false;
  killPidTree(proc.pid);
  activeProcesses.delete(id);
  return true;
}

function runSpawnTracked(name, cmd, args, cwd) {
  const t0 = Date.now();
  const procId = `proc_${crypto.randomUUID().slice(0, 8)}`;
  return new Promise((resolve) => {
    let stdout = '', stderr = '', settled = false;
    const child = spawn(cmd, args, { cwd, shell: false, windowsHide: true });
    activeProcesses.set(procId, { id: procId, name, command: `${cmd} ${args.join(' ')}`, pid: child.pid, startedAt: t0 });
    const finish = (status, extra = '') => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      activeProcesses.delete(procId);
      const raw = [stdout.trim(), stderr.trim(), extra].filter(Boolean).join('\n') || '(sin salida)';
      const { text, truncated } = truncateOutput(raw);
      resolve({ status, output: text, truncated, ms: Date.now() - t0 });
    };
    const timer = setTimeout(() => { killPidTree(child.pid); finish('error', `Timeout (${TOOL_TIMEOUT_MS / 1000}s).`); }, TOOL_TIMEOUT_MS);
    child.stdout?.on('data', (d) => { if (stdout.length < MAX_TOOL_OUTPUT_CHARS * 2) stdout += d.toString('utf8'); });
    child.stderr?.on('data', (d) => { if (stderr.length < MAX_TOOL_OUTPUT_CHARS * 2) stderr += d.toString('utf8'); });
    child.on('error', (e) => finish('error', `No se encontró el runtime "${cmd}": ${e.message}`));
    child.on('close', (c) => finish(c === 0 ? 'done' : 'error'));
  });
}

async function executeCodeEntry(entry) {
  const runner = LANGUAGE_RUNNERS[entry.language];
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'relic-code-'));
  const srcFile = path.join(tmpDir, `main${runner.ext}`);
  const binFile = path.join(tmpDir, process.platform === 'win32' ? 'main.exe' : 'main');
  try {
    await fs.writeFile(srcFile, entry.code, 'utf8');
    if (runner.runBin) {
      const comp = await runSpawnTracked(`compile:${entry.language}`, runner.cmd, runner.args(srcFile, binFile), tmpDir);
      if (comp.status !== 'done') return comp;
      return await runSpawnTracked(`run:${entry.language}`, binFile, [], tmpDir);
    }
    return await runSpawnTracked(`run:${entry.language}`, runner.cmd, runner.args(srcFile), tmpDir);
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  }
}

export async function runCodeTool(args = {}) {
  const t0 = Date.now();
  const language = String(args.language ?? '').trim().toLowerCase();
  const code = String(args.code ?? '');
  if (!LANGUAGE_RUNNERS[language]) {
    return { status: 'error', output: `Lenguaje no soportado: "${language}". Soportados: ${Object.keys(LANGUAGE_RUNNERS).join(', ')}.`, truncated: false, ms: Date.now() - t0 };
  }
  if (!code.trim()) return { status: 'error', output: 'El campo "code" está vacío.', truncated: false, ms: Date.now() - t0 };
  const approvalId = `apr_code_${crypto.randomUUID().slice(0, 8)}`;
  const expiresAt = Date.now() + APPROVAL_TTL_MS;
  const timer = setTimeout(() => pendingCodeApprovals.delete(approvalId), APPROVAL_TTL_MS);
  timer.unref?.();
  pendingCodeApprovals.set(approvalId, { type: 'run_code', language, code, expiresAt, timer });
  return { status: 'approval_required', approvalId, output: `Ejecutar código ${language} requiere aprobación (expira en 60s).`, truncated: false, ms: Date.now() - t0 };
}

export async function editFileTool(args = {}, { allowedPaths = [] } = {}) {
  const t0 = Date.now();
  const rawPath = String(args.path ?? '').trim();
  const search = String(args.search ?? '');
  const replace = String(args.replace ?? '');
  if (!rawPath || !search) return { status: 'error', output: 'Se requieren "path" y "search".', truncated: false, ms: Date.now() - t0 };
  const check = await resolveAllowedPath(rawPath, allowedPaths);
  if (check.error) return { status: 'error', code: check.code, output: check.error, truncated: false, ms: Date.now() - t0 };
  const { resolved } = check;
  try {
    const content = await fs.readFile(resolved, 'utf8');
    if (!content.includes(search)) return { status: 'error', output: 'No se encontró el bloque "search" en el archivo.', truncated: false, ms: Date.now() - t0 };
    const diff = [...search.split('\n').map((l) => `- ${l}`), ...replace.split('\n').map((l) => `+ ${l}`)].join('\n');
    const approvalId = `apr_edit_${crypto.randomUUID().slice(0, 8)}`;
    const expiresAt = Date.now() + APPROVAL_TTL_MS;
    const timer = setTimeout(() => pendingCodeApprovals.delete(approvalId), APPROVAL_TTL_MS);
    timer.unref?.();
    pendingCodeApprovals.set(approvalId, { type: 'edit_file', resolved, search, replace, expiresAt, timer });
    return { status: 'approval_required', approvalId, output: `Vista previa de edición en ${resolved}:\n${diff}`, truncated: false, ms: Date.now() - t0 };
  } catch (err) {
    return { status: 'error', output: `Error leyendo archivo: ${err.message}`, truncated: false, ms: Date.now() - t0 };
  }
}

export async function resolveCodeApproval(approvalId, approved) {
  const entry = pendingCodeApprovals.get(approvalId);
  if (!entry) return null;
  clearTimeout(entry.timer);
  pendingCodeApprovals.delete(approvalId);
  if (Date.now() > entry.expiresAt) return { status: 'rejected', approvalId, output: 'Solicitud expirada (60s).', durationMs: 0 };
  if (!approved) return { status: 'rejected', approvalId, output: 'Operación rechazada por el usuario.', durationMs: 0 };
  if (entry.type === 'run_code') {
    const out = await executeCodeEntry(entry);
    return { status: out.status === 'done' ? 'completed' : 'error', approvalId, stdout: out.output, durationMs: out.ms };
  }
  const cur = await fs.readFile(entry.resolved, 'utf8');
  await fs.writeFile(entry.resolved, cur.replace(entry.search, entry.replace), 'utf8');
  return { status: 'completed', approvalId, stdout: `Archivo actualizado: ${entry.resolved}`, durationMs: 5 };
}
