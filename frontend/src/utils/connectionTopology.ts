export type ClientTopology = 'local_loopback' | 'lan_network' | 'vps_remote';

export interface BrowserTopologyInfo {
  topology: ClientTopology;
  host: string;
  origin: string;
  protocol: string;
  isTailscale: boolean;
  isRemoteWebClient: boolean;
  hostModelOrigin: 'local' | 'vps';
  label: string;
}

export function isLoopbackHostname(host: string): boolean {
  const h = String(host || '').toLowerCase();
  return h === 'localhost' || h === '127.0.0.1' || h === '::1' || h === '[::1]';
}

function isPrivateLanHostname(host: string): boolean {
  const h = String(host || '').toLowerCase();
  if (!h) return false;
  if (h.endsWith('.local')) return true;
  if (/^10\.\d+\.\d+\.\d+$/.test(h)) return true;
  if (/^192\.168\.\d+\.\d+$/.test(h)) return true;
  const m = h.match(/^172\.(\d+)\.\d+\.\d+$/);
  return Boolean(m && Number(m[1]) >= 16 && Number(m[1]) <= 31);
}

export function isTailscaleHostname(host: string): boolean {
  const h = String(host || '').toLowerCase();
  if (!h) return false;
  if (h.endsWith('.ts.net')) return true;
  const m = h.match(/^100\.(\d+)\.\d+\.\d+$/);
  return Boolean(m && Number(m[1]) >= 64 && Number(m[1]) <= 127);
}

export function detectBrowserTopology(): BrowserTopologyInfo {
  if (typeof window === 'undefined' || !window.location) {
    return {
      topology: 'local_loopback',
      host: 'localhost',
      origin: 'http://localhost',
      protocol: 'http:',
      isTailscale: false,
      isRemoteWebClient: false,
      hostModelOrigin: 'local',
      label: 'Instancia Local',
    };
  }
  const host = String(window.location.hostname || 'localhost').toLowerCase();
  const origin = String(window.location.origin || '').replace(/\/+$/, '');
  const protocol = String(window.location.protocol || 'http:');

  if (isLoopbackHostname(host)) {
    return {
      topology: 'local_loopback',
      host,
      origin,
      protocol,
      isTailscale: false,
      isRemoteWebClient: false,
      hostModelOrigin: 'local',
      label: 'Equipo Local',
    };
  }

  const tailscale = isTailscaleHostname(host);
  const lan = isPrivateLanHostname(host);
  return {
    topology: lan ? 'lan_network' : 'vps_remote',
    host,
    origin,
    protocol,
    isTailscale: tailscale,
    isRemoteWebClient: true,
    hostModelOrigin: 'vps',
    label: tailscale ? 'Servidor VPS (Tailscale)' : lan ? 'Servidor en Red Interna' : 'Servidor VPS',
  };
}

export function resolveDynamicGatewayUrl(configuredEnvUrl?: string): string {
  const topo = detectBrowserTopology();
  const cleanEnv = String(configuredEnvUrl || '').trim().replace(/\/+$/, '');
  if (topo.topology === 'local_loopback') {
    if (cleanEnv && isLoopbackHostname(extractHost(cleanEnv))) return cleanEnv;
    return `http://${topo.host}:3001`;
  }
  if (topo.topology === 'lan_network') {
    return `http://${topo.host}:3001`;
  }
  if (cleanEnv && extractHost(cleanEnv) === topo.host) return cleanEnv;
  return `${topo.origin}/gw`;
}

export function resolveDynamicControlPlaneUrl(configuredEnvUrl?: string): string {
  const topo = detectBrowserTopology();
  const cleanEnv = String(configuredEnvUrl || '').trim().replace(/\/+$/, '');
  if (topo.topology === 'local_loopback') {
    if (cleanEnv && isLoopbackHostname(extractHost(cleanEnv))) return cleanEnv;
    return `http://${topo.host}:4100`;
  }
  if (topo.topology === 'lan_network') {
    return `http://${topo.host}:4100`;
  }
  if (cleanEnv && extractHost(cleanEnv) === topo.host) return cleanEnv;
  return `${topo.origin}/cp`;
}

function extractHost(url: string): string {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return '';
  }
}
