// Simple Domain — Guardián Anti-SSRF y Sonda de Latencia TCP (Fallback)

import net from 'node:net';
import dns from 'node:dns/promises';

export const HOST_RE = /^[a-zA-Z0-9.-]{1,253}$/;

const INTERNAL_DOCKER_HOSTS = new Set([
  'localhost',
  'postgres',
  'redis',
  'control_plane',
  'relic_ai',
  'agentic_gateway',
  'frontend',
  'docker-socket-proxy',
]);

function createSsrfError(message) {
  const err = new Error(message);
  err.code = 'ERR_SSRF_BLOCKED';
  err.statusCode = 403;
  return err;
}

export function isBlockedIp(ip) {
  let addr = String(ip ?? '').trim().toLowerCase();
  if (!addr) return true;
  if (addr.startsWith('::ffff:')) {
    addr = addr.slice(7);
  }
  const ipVer = net.isIP(addr);
  if (ipVer === 4) {
    const [a, b] = addr.split('.').map(Number);
    if (a === 127 || a === 10 || a === 0) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 169 && b === 254) return true;
    return false;
  }
  if (ipVer === 6) {
    if (addr === '::1' || addr === '::' || addr === '0:0:0:0:0:0:0:1' || addr === '0:0:0:0:0:0:0:0') {
      return true;
    }
    if (/^f[cd][0-9a-f]{2}:/i.test(addr)) return true;
    if (/^fe[89ab][0-9a-f]:/i.test(addr)) return true;
    return false;
  }
  return false;
}

export async function validateAndGuardHost(host, { isAdmin = false, lookupFn = dns.lookup } = {}) {
  const trimmed = String(host ?? '').trim();
  if (!trimmed || trimmed.length > 253) {
    throw new Error('host inválido (solo letras, números, "." y "-")');
  }
  const lower = trimmed.toLowerCase();

  if (!isAdmin) {
    if (INTERNAL_DOCKER_HOSTS.has(lower) || lower.endsWith('.local') || lower.endsWith('.internal')) {
      throw createSsrfError(`Acceso bloqueado (403 ERR_SSRF_BLOCKED): host interno no permitido (${trimmed}).`);
    }
  }

  const ipVer = net.isIP(trimmed);
  if (ipVer !== 0) {
    if (!isAdmin && isBlockedIp(trimmed)) {
      throw createSsrfError(`Acceso bloqueado (403 ERR_SSRF_BLOCKED): IP privada o reservada (${trimmed}).`);
    }
    return { host: trimmed, addresses: [trimmed], isLiteralIp: true };
  }

  if (trimmed.startsWith('-') || !HOST_RE.test(trimmed)) {
    throw new Error('host inválido (solo letras, números, "." y "-")');
  }

  if (isAdmin) {
    return { host: trimmed, addresses: [], isLiteralIp: false };
  }

  const resolved = await lookupFn(trimmed, { all: true });
  const records = Array.isArray(resolved) ? resolved : [resolved];
  const addresses = [];
  for (const rec of records) {
    const addr = rec?.address;
    if (!addr) continue;
    if (isBlockedIp(addr)) {
      throw createSsrfError(`Acceso bloqueado (403 ERR_SSRF_BLOCKED): ${trimmed} resolvió a IP privada/reservada (${addr}).`);
    }
    addresses.push(addr);
  }
  return { host: trimmed, addresses, isLiteralIp: false };
}

function singleTcpConnect(host, port, timeoutMs, connectFn, abortSignal) {
  return new Promise((resolve, reject) => {
    if (abortSignal?.aborted) {
      return reject(new Error('Ping cancelado por el usuario.'));
    }
    const start = performance.now();
    let settled = false;
    const socket = connectFn({ host, port });

    const cleanup = () => {
      if (abortSignal) abortSignal.removeEventListener('abort', onAbort);
      socket.removeAllListeners?.();
      socket.destroy?.();
    };
    const onAbort = () => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error('Ping cancelado por el usuario.'));
    };
    if (abortSignal) abortSignal.addEventListener('abort', onAbort, { once: true });

    socket.setTimeout?.(timeoutMs, () => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error(`Timeout TCP (${timeoutMs}ms) en ${host}:${port}`));
    });
    socket.on('connect', () => {
      if (settled) return;
      settled = true;
      const rtt = Math.max(0.1, Number((performance.now() - start).toFixed(2)));
      cleanup();
      resolve(rtt);
    });
    socket.on('error', (err) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(err);
    });
  });
}

export async function tcpLatencyProbe(
  host,
  { count = 3, timeoutMs = 3000, ports = [443, 80], abortSignal = null, connectFn = net.createConnection } = {}
) {
  let activePort = ports[0];
  const samples = [];
  let lastErr = null;

  for (const port of ports) {
    try {
      const rtt = await singleTcpConnect(host, port, timeoutMs, connectFn, abortSignal);
      activePort = port;
      samples.push(rtt);
      break;
    } catch (err) {
      lastErr = err;
      if (abortSignal?.aborted) break;
    }
  }

  if (samples.length === 0) {
    return {
      status: 'error',
      output: `Fallback TCP falló para ${host}: ${lastErr?.message || 'sin respuesta'}`,
    };
  }

  for (let i = 1; i < count; i++) {
    if (abortSignal?.aborted) break;
    try {
      samples.push(await singleTcpConnect(host, activePort, timeoutMs, connectFn, abortSignal));
    } catch (err) {
      lastErr = err;
    }
  }

  const min = Math.min(...samples).toFixed(2);
  const max = Math.max(...samples).toFixed(2);
  const avg = (samples.reduce((a, b) => a + b, 0) / samples.length).toFixed(2);
  const lines = [
    `TCP ping ${host}:${activePort} (fallback sin binario ping):`,
    ...samples.map((ms, idx) => `seq=${idx + 1} port=${activePort} rtt=${ms.toFixed(2)} ms`),
    `${samples.length}/${count} paquetes exitosos | rtt min/avg/max = ${min}/${avg}/${max} ms`,
  ];
  return { status: 'done', output: lines.join('\n'), port: activePort, samples };
}
