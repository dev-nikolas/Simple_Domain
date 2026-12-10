import React from 'react';
import { Activity, Cpu, Database, Shield, Wifi } from 'lucide-react';
import {
  ServersOverviewResponse,
  ServiceHealthInfo,
  ServiceHealthStatus,
} from '../../../../services/controlPlaneService';
import { formatTimestampTime } from './serverMetricFormatters';

const CORE_SERVICE_KEYS: Array<{
  key: 'postgres' | 'redis' | 'controlPlane' | 'gateway' | 'engine';
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { key: 'controlPlane', label: 'Control Plane', icon: Shield },
  { key: 'postgres', label: 'PostgreSQL', icon: Database },
  { key: 'redis', label: 'Redis', icon: Activity },
  { key: 'gateway', label: 'Agentic Gateway', icon: Wifi },
  { key: 'engine', label: 'RELIC Engine', icon: Cpu },
];

export function normalizeServiceHealthStatus(status?: string): ServiceHealthStatus {
  const normalized = String(status || '').trim().toLowerCase();
  if (normalized === 'ok' || normalized === 'online' || normalized === 'healthy') {
    return 'ok';
  }
  if (normalized === 'degraded' || normalized === 'warming') {
    return 'degraded';
  }
  if (normalized === 'unresponsive' || normalized === 'timeout' || normalized === 'stale') {
    return 'unresponsive';
  }
  return 'down';
}

export function formatServerStatusBadge(status: string): string {
  const normalized = String(status || 'down').trim().toLowerCase();
  if (normalized === 'ok' || normalized === 'online' || normalized === 'healthy') {
    return 'bg-emerald-950/60 border-emerald-500/40 text-emerald-300';
  }
  if (normalized === 'degraded' || normalized === 'warming') {
    return 'bg-amber-950/60 border-amber-500/40 text-amber-300';
  }
  if (normalized === 'unresponsive' || normalized === 'timeout' || normalized === 'stale') {
    return 'bg-orange-950/60 border-orange-500/40 text-orange-300';
  }
  return 'bg-red-950/60 border-red-500/40 text-red-300';
}

export interface ServerHealthGridProps {
  services?: ServersOverviewResponse['services'];
}

export const ServerHealthGrid: React.FC<ServerHealthGridProps> = ({ services }) => (
  <section className="space-y-3">
    <h2 className="font-medium text-xs text-gray-400 uppercase tracking-wider">
      Servicios Centrales
    </h2>
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
      {CORE_SERVICE_KEYS.map(({ key, label, icon: Icon }) => {
        const svc: ServiceHealthInfo | undefined = services?.[key];
        const status = normalizeServiceHealthStatus(svc?.status);
        const checkedAt = formatTimestampTime(svc?.lastCheckedAt);
        return (
          <div key={key} className="rounded-2xl bg-surface border border-white/10 hover:border-white/20 hover:bg-surface-raised p-4 space-y-2 transition-all duration-200">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-white truncate">
                <Icon className="w-4 h-4 text-accent-soft shrink-0" />
                <span className="truncate">{svc?.name || label}</span>
              </span>
              <span className={`text-[10px] px-2 py-0.5 rounded-full border uppercase font-medium shrink-0 ${formatServerStatusBadge(status)}`}>
                {status}
              </span>
            </div>
            <div className="text-xs text-gray-400 truncate">
              {typeof svc?.latencyMs === 'number'
                ? (
                  <>
                    Latencia: <span className="font-mono text-gray-200">{Math.round(svc.latencyMs)} ms</span>
                  </>
                )
                : svc?.details || 'Sin telemetría'}
            </div>
            <div className="text-[11px] text-gray-500 font-mono truncate" title={svc?.lastCheckedAt || undefined}>
              Verificado: {checkedAt}
            </div>
          </div>
        );
      })}
    </div>
  </section>
);
