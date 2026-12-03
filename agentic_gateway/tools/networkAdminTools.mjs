// Simple Domain — Herramientas de Red Administrativas (port_scan y ssh con aprobación)

import net from 'node:net';
import dns from 'node:dns/promises';
import crypto from 'node:crypto';
import { exec, spawn } from 'node:child_process';
import { HOST_RE } from './networkGuard.mjs';

export const MAX_TOOL_OUTPUT_CHARS = 4000;
export const TOOL_TIMEOUT_MS = 10000;
export const APPROVAL_TTL_MS = 60000;

const MAX_PORTS = 100;
const CONNECT_TIMEOUT_MS = 1500;
const CONCURRENCY = 20;
const COMMON_PORTS = [
  21, 22, 23, 25, 53, 80, 110, 135, 139, 143, 443, 445, 993, 995,
  1433, 3000, 3306, 3389, 5173, 5432, 6379, 8000, 8080, 8443, 27017,
];
const SERVICES = {
  21: 'ftp', 22: 'ssh', 23: 'telnet', 25: 'smtp', 53: 'dns', 80: 'http',
  110: 'pop3', 135: 'msrpc', 139: 'netbios', 143: 'imap', 443: 'https', 445: 'smb',
  1433: 'mssql', 3000: 'http-alt', 3306: 'mysql', 3389: 'rdp', 5173: 'vite',
  5432: 'postgresql', 6379: 'redis', 8000: 'http-alt', 8080: 'http-proxy',
  8443: 'https-alt', 27017: 'mongodb',
};

const pendingPortScanApprovals = new Map();
const pendingSshApprovals = new Map();
const USER_RE = /^[a-zA-Z0-9._-]+$/;
const SSH_BLOCKED_CMD_RE = /\b(?:rm\s+-[a-z]*r[a-z]*f[a-z]*\s+\/|mkfs\b|dd\s+if=|shutdown\b|reboot\b|halt\b)/i;

export function truncateOutput(rawText, maxChars = MAX_TOOL_OUTPUT_CHARS) {
  const str = String(rawText ?? '');
  if (str.length <= maxChars) {
    return { text: str, truncated: false };
  }
  return {
    text: `${str.slice(0, maxChars)}\n... [salida recortada a ${maxChars} caracteres]`,
    truncated: true,
  };
}

export function killPid(pid) {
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

function isPrivateIp(ip) {
  return (
    /^127\./.test(ip) ||
    /^10\./.test(ip) ||
    /^192\.168\./.test(ip) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(ip) ||
    /^169\.254\./.test(ip) ||
    ip === '::1'
  );
}

function parsePorts(spec) {
  if (!spec) return COMMON_PORTS;
  const out = new Set();
  for (const part of String(spec).split(',')) {
    const m = part.trim().match(/^(\d{1,5})(?:-(\d{1,5}))?$/);
    if (!m) throw new Error('puertos inválidos');
    const a = Number(m[1]);
    const b = m[2] ? Number(m[2]) : a;
    if (a < 1 || b > 65535 || a > b) throw new Error('rango fuera de límites');
    for (let p = a; p <= b; p++) {
      out.add(p);
      if (out.size > MAX_PORTS) throw new Error(`máximo ${MAX_PORTS} puertos`);
    }
  }
  return [...out].sort((x, y) => x - y);
}

function probePort(ip, port) {
  return new Promise((resolve) => {
    const s = net.connect({ host: ip, port });
    let banner = '';
    let done = false;
    let bannerTimer = null;
    const finish = (state) => {
      if (done) return;
      done = true;
      if (bannerTimer) clearTimeout(bannerTimer);
      s.destroy();
      resolve({ port, state, banner: banner.replace(/[\r\n]+/g, ' ').trim().slice(0, 80) });
    };
    s.setTimeout(CONNECT_TIMEOUT_MS, () => finish('filtered'));
    s.on('connect', () => {
      bannerTimer = setTimeout(() => finish('open'), 400);
    });
    s.on('data', (d) => {
      if (banner.length < 160) banner += d.toString('latin1');
    });
    s.on('error', (e) => finish(e.code === 'ECONNREFUSED' ? 'closed' : 'filtered'));
  });
}

export async function portScanTool(args = {}, { allowPublic = false, requestedBy = 'chat' } = {}) {
  const t0 = Date.now();
  try {
    const host = String(args.host ?? '').trim();
    if (!host || host.length > 253 || !HOST_RE.test(host)) {
      throw new Error('host inválido');
    }
    const ports = parsePorts(args.ports);
    const { address } = await dns.lookup(host);

    if (!isPrivateIp(address) && !allowPublic) {
      const approvalId = `apr_scan_${crypto.randomUUID().slice(0, 8)}`;
      const expiresAt = Date.now() + APPROVAL_TTL_MS;
      const timer = setTimeout(() => {
        pendingPortScanApprovals.delete(approvalId);
        console.info(`[Audit:port_scan] approvalId=${approvalId} expired (auto-rejected after ${APPROVAL_TTL_MS}ms)`);
      }, APPROVAL_TTL_MS);
      timer.unref?.();
      pendingPortScanApprovals.set(approvalId, {
        host, address, ports: args.ports || null, requestedBy, createdAt: Date.now(), expiresAt, timer,
      });
      return {
        status: 'approval_required',
        approvalId,
        expiresInMs: APPROVAL_TTL_MS,
        output: `${host} (${address}) es una IP pública: requiere aprobación del operador antes de escanear (expira en 60s).`,
        truncated: false,
        ms: Date.now() - t0,
      };
    }

    console.info(`[Audit:port_scan] requestedBy=${requestedBy} host=${host} address=${address} ports=${ports.length}`);
    const results = [];
    const queue = [...ports];
    await Promise.all(
      Array.from({ length: Math.min(CONCURRENCY, queue.length) }, async () => {
        while (queue.length > 0) {
          const p = queue.shift();
          results.push(await probePort(address, p));
        }
      })
    );
    results.sort((a, b) => a.port - b.port);

    const open = results.filter((r) => r.state === 'open');
    const closedCount = results.filter((r) => r.state === 'closed').length;
    const filteredCount = results.filter((r) => r.state === 'filtered').length;
    const lines = [
      `Escaneo TCP de ${host} (${address}), ${ports.length} puertos:`,
      ...open.map((r) => `${r.port}/tcp open ${SERVICES[r.port] ?? 'desconocido'}${r.banner ? ` | ${r.banner}` : ''}`),
      `${open.length} abiertos, ${closedCount} cerrados, ${filteredCount} filtrados`,
    ];

    const { text, truncated } = truncateOutput(lines.join('\n'));
    return { status: 'done', output: text, truncated, ms: Date.now() - t0 };
  } catch (err) {
    return { status: 'error', output: `Error en port_scan: ${err.message}`, truncated: false, ms: Date.now() - t0 };
  }
}

export async function resolvePortScanApproval(approvalId, approved) {
  const entry = pendingPortScanApprovals.get(approvalId);
  if (!entry) return null;
  clearTimeout(entry.timer);
  pendingPortScanApprovals.delete(approvalId);
  if (entry.expiresAt && Date.now() > entry.expiresAt) {
    return {
      status: 'rejected',
      approvalId,
      output: `Solicitud expirada (60s sin respuesta): escaneo de ${entry.host} rechazado por defecto.`,
      durationMs: 0,
    };
  }
  if (!approved) {
    return {
      status: 'rejected',
      approvalId,
      output: `Escaneo de ${entry.host} (${entry.address}) rechazado por el operador.`,
      durationMs: 0,
    };
  }
  const out = await portScanTool(
    { host: entry.host, ports: entry.ports || undefined },
    { allowPublic: true, requestedBy: `${entry.requestedBy}:approved` }
  );
  return {
    status: out.status === 'done' ? 'completed' : out.status,
    approvalId,
    stdout: out.output,
    durationMs: out.ms,
  };
}

function runSshCommand({ address, user, port, command }, { abortSignal = null } = {}) {
  const t0 = Date.now();
  const sshArgs = [
    '-o', 'BatchMode=yes',
    '-o', 'ConnectTimeout=5',
    '-o', 'StrictHostKeyChecking=accept-new',
    '-p', String(port),
    `${user}@${address}`,
    command,
  ];
  console.info(`[ToolExec] spawn ssh -p ${port} ${user}@${address}`);

  return new Promise((resolve) => {
    let stdout = '';
    let stderr = '';
    let settled = false;
    const child = spawn('ssh', sshArgs, { shell: false, windowsHide: true });

    const finish = (status, extraErr = '') => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (abortSignal) abortSignal.removeEventListener('abort', onAbort);
      const raw = [stdout.trim(), stderr.trim(), extraErr].filter(Boolean).join('\n') || '(sin salida)';
      const { text, truncated } = truncateOutput(raw);
      resolve({ status, output: text, truncated, ms: Date.now() - t0 });
    };

    const onAbort = () => {
      killPid(child.pid);
      finish('error', 'SSH cancelado por el usuario.');
    };

    if (abortSignal) {
      if (abortSignal.aborted) {
        killPid(child.pid);
        return finish('error', 'SSH cancelado por el usuario.');
      }
      abortSignal.addEventListener('abort', onAbort, { once: true });
    }

    const timer = setTimeout(() => {
      killPid(child.pid);
      finish('error', `Timeout SSH excedido (${TOOL_TIMEOUT_MS / 1000}s).`);
    }, TOOL_TIMEOUT_MS);

    child.stdout?.on('data', (d) => {
      if (stdout.length < MAX_TOOL_OUTPUT_CHARS * 2) stdout += d.toString('utf8');
    });
    child.stderr?.on('data', (d) => {
      if (stderr.length < MAX_TOOL_OUTPUT_CHARS * 2) stderr += d.toString('utf8');
    });
    child.on('error', (err) => finish('error', err.message));
    child.on('close', (code) => finish(code === 0 ? 'done' : 'error'));
  });
}

export async function sshTool(args = {}, { allowPrivateAuto = false, requestedBy = 'chat' } = {}) {
  const t0 = Date.now();
  try {
    const host = String(args.host ?? '').trim();
    const user = String(args.user ?? '').trim();
    const command = String(args.command ?? '').trim();
    const port = args.port === undefined ? 22 : Number(args.port);

    if (!host || host.length > 253 || !HOST_RE.test(host)) throw new Error('host inválido');
    if (!user || user.length > 64 || !USER_RE.test(user)) throw new Error('usuario SSH inválido');
    if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('puerto SSH inválido');
    if (!command) throw new Error('comando SSH requerido');
    if (SSH_BLOCKED_CMD_RE.test(command)) throw new Error('comando bloqueado por política de seguridad');

    const { address } = await dns.lookup(host);
    if (!isPrivateIp(address)) {
      return {
        status: 'error',
        output: `Acceso SSH restringido a red local/privada (${host} resolvió a ${address}).`,
        truncated: false,
        ms: Date.now() - t0,
      };
    }

    if (allowPrivateAuto) {
      return runSshCommand({ address, user, port, command });
    }

    const approvalId = `apr_ssh_${crypto.randomUUID().slice(0, 8)}`;
    const expiresAt = Date.now() + APPROVAL_TTL_MS;
    const timer = setTimeout(() => {
      pendingSshApprovals.delete(approvalId);
      console.info(`[Audit:ssh] approvalId=${approvalId} expired (auto-rejected after ${APPROVAL_TTL_MS}ms)`);
    }, APPROVAL_TTL_MS);
    timer.unref?.();
    pendingSshApprovals.set(approvalId, { host, address, user, port, command, requestedBy, expiresAt, timer });

    return {
      status: 'approval_required',
      approvalId,
      expiresInMs: APPROVAL_TTL_MS,
      output: `SSH a ${user}@${host} (${address}:${port}) -> "${command}" requiere aprobación (expira en 60s).`,
      truncated: false,
      ms: Date.now() - t0,
    };
  } catch (err) {
    return { status: 'error', output: `Error en ssh: ${err.message}`, truncated: false, ms: Date.now() - t0 };
  }
}

export async function resolveSshApproval(approvalId, approved) {
  const entry = pendingSshApprovals.get(approvalId);
  if (!entry) return null;
  clearTimeout(entry.timer);
  pendingSshApprovals.delete(approvalId);
  if (entry.expiresAt && Date.now() > entry.expiresAt) {
    return {
      status: 'rejected',
      approvalId,
      output: 'Solicitud SSH expirada (60s sin respuesta): rechazada por defecto.',
      durationMs: 0,
    };
  }
  if (!approved) {
    return {
      status: 'rejected',
      approvalId,
      output: `SSH a ${entry.user}@${entry.host} rechazado por el operador.`,
      durationMs: 0,
    };
  }
  const out = await runSshCommand(entry);
  return {
    status: out.status === 'done' ? 'completed' : out.status,
    approvalId,
    stdout: out.output,
    durationMs: out.ms,
  };
}
