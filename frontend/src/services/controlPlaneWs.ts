import { getControlPlaneUrl } from './controlPlaneAuth';

export function buildServersWsUrl(ticket: string): string {
  const base = getControlPlaneUrl().trim().replace(/\/+$/, '');
  const wsBase = base.startsWith('https://')
    ? `wss://${base.slice('https://'.length)}`
    : base.startsWith('http://')
      ? `ws://${base.slice('http://'.length)}`
      : base.startsWith('wss://') || base.startsWith('ws://')
        ? base
        : `${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location.host}${base.startsWith('/') ? base : `/${base}`}`;
  return `${wsBase}/ws/servers?ticket=${encodeURIComponent(ticket)}`;
}
