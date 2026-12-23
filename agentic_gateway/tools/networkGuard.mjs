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

function isBlockedIpv4(a, b) {
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64.0.0/10
  if (a === 169 && b === 254) return true; // Link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a >= 224) return true; // Multicast (224.0.0.0/4) y reservadas/broadcast (240.0.0.0/4)
  return false;
}

function parseIpv6Groups(rawAddr) {
  let addr = rawAddr.split('%')[0].toLowerCase();
  const lastColon = addr.lastIndexOf(':');
  if (lastColon !== -1 && addr.includes('.')) {
    const ipv4Tail = addr.slice(lastColon + 1);
    if (net.isIP(ipv4Tail) !== 4) return null;
    const [o1, o2, o3, o4] = ipv4Tail.split('.').map(Number);
    addr = `${addr.slice(0, lastColon)}:${((o1 << 8) | o2).toString(16)}:${((o3 << 8) | o4).toString(16)}`;
  }
  const halves = addr.split('::');
  if (halves.length > 2) return null;
  const left = halves[0] ? halves[0].split(':').filter(Boolean) : [];
  const right = halves.length === 2 && halves[1] ? halves[1].split(':').filter(Boolean) : [];
  const missing = 8 - left.length - right.length;
  if (halves.length === 2 ? missing < 0 : missing !== 0) return null;
  const parts = halves.length === 2 ? [...left, ...Array(missing).fill('0'), ...right] : left;
  if (parts.length !== 8) return null;
  const groups = parts.map((p) => (/^[0-9a-f]{1,4}$/.test(p) ? parseInt(p, 16) : NaN));
  return groups.every((g) => Number.isInteger(g) && g >= 0 && g <= 0xffff) ? groups : null;
}

export function isBlockedIp(ip) {
  const addr = String(ip ?? '').trim().toLowerCase().split('%')[0];
  if (!addr) return true;
  const ipVer = net.isIP(addr);
  if (ipVer === 4) {
    const [a, b] = addr.split('.').map(Number);
    return isBlockedIpv4(a, b);
  }
  if (ipVer === 6) {
    const groups = parseIpv6Groups(addr);
    if (!groups) return true;
    const isAllZeroPrefix = groups[0] === 0 && groups[1] === 0 && groups[2] === 0 && groups[3] === 0 && groups[4] === 0;
    // IPv4-mapped IPv6 (::ffff:a.b.c.d o ::ffff:xxxx:yyyy)
    if (isAllZeroPrefix && groups[5] === 0xffff) {
      const a = (groups[6] >> 8) & 0xff;
      const b = groups[6] & 0xff;
      return isBlockedIpv4(a, b);
    }
    // :: (unspecified) y ::1 (loopback)
    if (isAllZeroPrefix && groups[5] === 0 && groups[6] === 0 && (groups[7] === 0 || groups[7] === 1)) {
      return true;
    }
    if ((groups[0] & 0xfe00) === 0xfc00) return true; // fc00::/7 ULA
    if ((groups[0] & 0xffc0) === 0xfe80) return true; // fe80::/10 link-local
    if ((groups[0] & 0xff00) === 0xff00) return true; // ff00::/8 multicast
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
  { count = 3, timeoutMs = 3000, ports = [443, 80], abortSignal = null, connectFn = net.createConnection, displayHost = null } = {}
) {
  const label = displayHost || host;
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
      output: `Fallback TCP falló para ${label}: ${lastErr?.message || 'sin respuesta'}`,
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
    `TCP ping ${label}:${activePort} (fallback sin binario ping):`,
    ...samples.map((ms, idx) => `seq=${idx + 1} port=${activePort} rtt=${ms.toFixed(2)} ms`),
    `${samples.length}/${count} paquetes exitosos | rtt min/avg/max = ${min}/${avg}/${max} ms`,
  ];
  return { status: 'done', output: lines.join('\n'), port: activePort, samples };
}
