// Simple Domain — Detector de Topología de Conexión por Petición (Loopback / LAN / VPS)

function extractHostname(raw) {
  const value = String(raw || '').trim();
  if (!value) return '';
  try {
    const withProto = /^https?:\/\//i.test(value) ? value : `http://${value}`;
    return new URL(withProto).hostname.toLowerCase();
  } catch {
    return value.split(',')[0].trim().replace(/:\d+$/, '').toLowerCase();
  }
}

function extractProtocol(req, rawOrigin) {
  const xfProto = String(req?.headers?.['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  if (xfProto === 'https' || xfProto === 'http') return xfProto;
  if (/^https:\/\//i.test(String(rawOrigin || ''))) return 'https';
  return 'http';
}

function isLoopbackHost(host) {
  return host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '[::1]';
}

function isPrivateLanHost(host) {
  if (!host) return false;
  if (host.endsWith('.local')) return true;
  if (/^10\.\d+\.\d+\.\d+$/.test(host)) return true;
  if (/^192\.168\.\d+\.\d+$/.test(host)) return true;
  const m172 = host.match(/^172\.(\d+)\.\d+\.\d+$/);
  if (m172 && Number(m172[1]) >= 16 && Number(m172[1]) <= 31) return true;
  return false;
}

function isTailscaleHost(host) {
  if (!host) return false;
  if (host.endsWith('.ts.net')) return true;
  const m = host.match(/^100\.(\d+)\.\d+\.\d+$/);
  return Boolean(m && Number(m[1]) >= 64 && Number(m[1]) <= 127);
}

const LOOPBACK_REMOTE_ADDRESSES = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);

function hasUntrustedProxyHeaders(headers = {}) {
  return Boolean(
    headers['x-forwarded-for'] ||
    headers['x-real-ip'] ||
    headers['x-forwarded-host'] ||
    headers.forwarded
  );
}

export function isTrustedLoopbackRequest(req = null) {
  const headers = req?.headers || {};
  if (hasUntrustedProxyHeaders(headers)) {
    return false;
  }
  const remoteAddr = String(req?.socket?.remoteAddress || '').trim().toLowerCase();
  return LOOPBACK_REMOTE_ADDRESSES.has(remoteAddr);
}

export function detectRequestTopology(req = null, configuredProfile = null) {
  const headers = req?.headers || {};
  const rawOrigin = String(headers.origin || headers.referer || '').trim();
  const xfHost = String(headers['x-forwarded-host'] || '').split(',')[0].trim();
  const directHost = String(headers.host || '').split(',')[0].trim();

  const originHost = extractHostname(rawOrigin);
  const headerHost = extractHostname(xfHost || directHost);
  const effectiveHost =
    (originHost && !isLoopbackHost(originHost) ? originHost : '') ||
    (headerHost && !isLoopbackHost(headerHost) ? headerHost : '') ||
    originHost ||
    headerHost ||
    extractHostname(configuredProfile?.vpsHost || configuredProfile?.localUrl) ||
    'localhost';

  const remoteAddr = String(req?.socket?.remoteAddress || '').trim().toLowerCase();
  const hasProxy = Boolean(headers['x-forwarded-for'] || headers['x-real-ip'] || headers.forwarded);
  const remoteIsUntrusted = Boolean(remoteAddr && !LOOPBACK_REMOTE_ADDRESSES.has(remoteAddr));

  const protocol = extractProtocol(req, rawOrigin);
  const tailscale = isTailscaleHost(effectiveHost);
  const loopback =
    !hasProxy &&
    !remoteIsUntrusted &&
    isLoopbackHost(effectiveHost) &&
    configuredProfile?.mode !== 'vps_ssh';
  const lan = !loopback && isPrivateLanHost(effectiveHost);

  if (loopback) {
    return {
      topology: 'local_loopback',
      transport: 'loopback',
      host: effectiveHost,
      protocol,
      isTailscale: false,
      isRemoteWebClient: false,
      hostModelOrigin: 'local',
      canDownloadToClientFromWeb: false,
      status: 'connected',
    };
  }

  return {
    topology: lan ? 'lan_network' : 'vps_remote',
    transport: tailscale ? 'tailscale_https' : lan ? 'lan_http' : 'https_remote',
    host: effectiveHost,
    protocol,
    isTailscale: tailscale,
    isRemoteWebClient: true,
    hostModelOrigin: 'vps',
    canDownloadToClientFromWeb: false,
    status: 'connected',
  };
}
