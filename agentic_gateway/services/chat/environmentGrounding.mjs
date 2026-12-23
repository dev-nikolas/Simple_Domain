// Simple Domain — Grounding del entorno real para el prefijo inmutable del sistema.
//
// El modelo debe saber en qué máquina está hablando: IP, host, workspace, shell,
// motor de inferencia y herramientas realmente habilitadas. Sin esto inventa
// 192.168.1.100, rutas que no existen y ejecuciones que nunca ocurrieron.
//
// Este bloque es ESTABLE por sesión/config (no depende del prompt del usuario),
// por lo que puede vivir en el prefijo inmutable sin romper el KV cache.

import fs from 'node:fs';
import os from 'node:os';

const MAX_TOOL_NAMES = 60;

let cachedHostFacts = null;

function readPublicIpHint() {
  const keys = ['RELIC_HOST_IP', 'HOST_IP', 'PUBLIC_IP', 'RELIC_PUBLIC_IP', 'TAILSCALE_IP', 'RELIC_HOST_LAN_IP'];
  for (const key of keys) {
    const value = String(process.env[key] || '').trim();
    if (value) return value;
  }
  return '';
}

function readPublicUrlHint() {
  const keys = ['RELIC_PUBLIC_URL', 'PUBLIC_URL', 'RELIC_EXTERNAL_URL'];
  for (const key of keys) {
    const value = String(process.env[key] || '').trim();
    if (value) return value;
  }
  return '';
}

function detectContainer() {
  try {
    if (fs.existsSync('/.dockerenv')) return 'Docker';
  } catch {
    // ignore
  }
  try {
    const cgroup = fs.readFileSync('/proc/1/cgroup', 'utf8');
    if (/docker|containerd|kubepods/.test(cgroup)) return 'container';
  } catch {
    // ignore
  }
  return 'host';
}

function readDefaultGateway() {
  try {
    const lines = String(fs.readFileSync('/proc/net/route', 'utf8')).split('\n').slice(1);
    for (const line of lines) {
      const fields = line.trim().split(/\s+/);
      if (fields.length < 3) continue;
      if (fields[1] !== '00000000') continue; // destino 0.0.0.0 = ruta por defecto
      const hex = fields[2];
      if (!/^[0-9a-fA-F]{8}$/.test(hex)) continue;
      const n = parseInt(hex, 16);
      return [n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >> 24) & 255].join('.');
    }
  } catch {
    // sin /proc/net/route (no Linux): sin gateway
  }
  return '';
}

function classifyInterface(name, address) {
  const n = String(name || '');
  if (/^lo\b/.test(n)) return null; // loopback
  if (/^(br-|docker|veth|virbr|tunl|flannel|cni)/.test(n)) return null; // bridges docker/k8s
  if (/^(tailscale|wg|tun|tap|zt|nebula)/.test(n)) return 0; // red de usuario (VPN/mesh)
  if (/^(wl|en|eth|eno|ens|enp|wlan|wlp)/.test(n)) return 1; // interfaz física
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(address)) return 3; // docker bridge suelto
  return 2;
}

function collectHostFacts() {
  if (cachedHostFacts) return cachedHostFacts;

  const addresses = [];
  let interfaces = {};
  try {
    interfaces = os.networkInterfaces();
  } catch {
    interfaces = {};
  }
  for (const [name, list] of Object.entries(interfaces)) {
    for (const entry of list || []) {
      if (entry.family !== 'IPv4' || entry.internal) continue;
      const score = classifyInterface(name, entry.address);
      if (score === null) continue;
      addresses.push({ name, address: entry.address, score });
    }
  }
  // Preferir red de usuario (tailscale) > interfaz física > resto > bridge docker.
  addresses.sort((a, b) => a.score - b.score);

  cachedHostFacts = {
    hostname: (() => {
      try {
        return os.hostname();
      } catch {
        return 'desconocido';
      }
    })(),
    platform: `${os.platform()} ${os.arch()}`,
    runtime: detectContainer(),
    addresses,
    gateway: readDefaultGateway(),
    nodeVersion: process.version,
    cpus: Array.isArray(os.cpus?.()) ? os.cpus().length : 0,
    totalMemGb: Math.round(((os.totalmem?.() || 0) / 1024 ** 3) * 10) / 10,
  };
  return cachedHostFacts;
}

/**
 * Fuerza a re-detectar los datos del host. Solo para tests.
 */
export function resetEnvironmentGroundingCache() {
  cachedHostFacts = null;
}

/**
 * Construye el bloque inmutable de grounding del host/motor para el prefijo Radix KV.
 * No incluye datos variables por turno, fecha, usuario, workspace ni listas dinámicas de herramientas.
 */
export function buildEnvironmentGrounding({
  toolProfile = 'AGENT_TOOLS',
  engineUrl = '',
  activeModelId = '',
} = {}) {
  const facts = collectHostFacts();
  const lines = [];

  const hostIp = facts.addresses[0]?.address || '';
  const allIps = facts.addresses.map((a) => `${a.address} (${a.name})`).join(', ');
  const publicHint = readPublicIpHint();
  const publicUrl = readPublicUrlHint();
  const isContainer = facts.runtime !== 'host';

  const hostBits = [
    facts.hostname,
    facts.runtime === 'host' ? 'proceso en el host' : `en ${facts.runtime}`,
    facts.platform,
    facts.nodeVersion ? `Node ${facts.nodeVersion}` : '',
  ].filter(Boolean);
  lines.push(`- Host: ${hostBits.join(' · ')}`);

  if (publicHint) {
    lines.push(`- IP real del host: ${publicHint}`);
  }
  if (publicUrl) {
    lines.push(`- URL pública del servicio: ${publicUrl}`);
  }
  if (hostIp) {
    if (isContainer) {
      lines.push(`- IP del contenedor: ${hostIp} (red interna ${facts.runtime}; NO es la IP del host)`);
    } else {
      lines.push(`- IP del entorno: ${hostIp}`);
    }
  }
  if (isContainer && facts.gateway) {
    lines.push(`- Host en la red del contenedor (gateway): ${facts.gateway}`);
  }
  if (allIps) {
    lines.push(`- Interfaces: ${allIps}`);
  }
  const serverIp = publicHint || (isContainer ? (facts.gateway || hostIp) : hostIp);
  if (serverIp) {
    lines.push(`- IP a reportar cuando pregunten por "la IP del servidor": ${serverIp}`);
  }
  if (Number(facts.cpus) > 0) {
    lines.push(`- Recursos: ${facts.cpus} CPU · ${facts.totalMemGb} GB RAM`);
  }

  if (toolProfile === 'CHAT_NO_TOOLS') {
    lines.push('- Herramientas activas: ninguna en este turno (no puedes ejecutar comandos, leer archivos ni navegar)');
  }

  if (engineUrl) lines.push(`- Motor de inferencia: ${engineUrl}`);
  if (activeModelId) lines.push(`- Modelo activo: ${activeModelId}`);

  if (lines.length === 0) return '';

  return [
    '## ENTORNO REAL (grounding)',
    ...lines,
    'Reglas de entorno: estos datos son la única verdad disponible sobre la máquina. No inventes IPs, rutas, versiones, nombres de host ni salidas de comandos. Si un dato no aparece aquí, dilo o pídelo. Cuando el usuario pregunte por "la IP", "el servidor" o "el entorno", usa exactamente los valores de esta lista.',
  ].join('\n');
}

/**
 * Construye el contexto dinámico por turno/usuario (fuera del prefijo inmutable Radix KV).
 */
export function buildDynamicTurnContext({
  allowedPaths = [],
  activeWorkspaceRoot = '',
  toolNames = [],
  toolProfile = 'AGENT_TOOLS',
  userRole = 'user',
  now = new Date(),
} = {}) {
  const lines = [];

  const roots = allowedPaths.map((p) => String(p).trim()).filter(Boolean);
  const workspace = String(activeWorkspaceRoot || roots[0] || '').trim();
  if (workspace) lines.push(`- Workspace activo: ${workspace}`);
  if (roots.length > 0) {
    lines.push(`- Rutas permitidas: ${roots.slice(0, 8).join(', ')}${roots.length > 8 ? ` (+${roots.length - 8})` : ''}`);
  }

  const names = toolNames.map((t) => String(t || '').trim()).filter(Boolean).slice(0, MAX_TOOL_NAMES);
  const hasTools = toolProfile !== 'CHAT_NO_TOOLS' && names.length > 0;
  if (hasTools) {
    lines.push(`- Herramientas activas (${names.length}): ${names.join(', ')}`);
  } else {
    lines.push('- Herramientas activas: ninguna en este turno (no puedes ejecutar comandos, leer archivos ni navegar)');
  }

  const dateStr = now instanceof Date && !Number.isNaN(now.getTime())
    ? now.toISOString().slice(0, 10)
    : new Date().toISOString().slice(0, 10);
  if (userRole) lines.push(`- Rol del usuario: ${userRole} · Fecha: ${dateStr}`);

  if (lines.length === 0) return '';
  return ['## CONTEXTO DE SESIÓN', ...lines].join('\n');
}
