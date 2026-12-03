import React from 'react';
import { Activity, Cpu, Database, Shield, Wifi } from 'lucide-react';
import { ServersOverviewResponse, ServiceHealthInfo } from '../../../../services/controlPlaneService';

const CORE_SERVICE_KEYS: Array<{
  key: 'postgres' | 'redis' | 'controlPlane' | 'gateway' | 'engine';
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { key: 'postgres', label: 'PostgreSQL', icon: Database },
  { key: 'redis', label: 'Redis', icon: Activity },
  { key: 'controlPlane', label: 'Control Plane', icon: Shield },
  { key: 'gateway', label: 'Agentic Gateway', icon: Wifi },
  { key: 'engine', label: 'RELIC Engine', icon: Cpu },
];

export function formatServerStatusBadge(status: string): string {
  const normalized = String(status || 'offline').toLowerCase();
  if (normalized === 'online' || normalized === 'healthy' || normalized === 'ok') {
    return 'bg-emerald-950/60 border-emerald-500/40 text-emerald-300';
  }
  if (normalized === 'degraded' || normalized === 'warming') {
    return 'bg-amber-950/60 border-amber-500/40 text-amber-300';
  }
  return 'bg-red-950/60 border-red-500/40 text-red-300';
}

export interface ServerHealthGridProps {
  services?: ServersOverviewResponse['services'];
}

export const ServerHealthGrid: React.FC<ServerHealthGridProps> = ({ services }) => (
  <section className="space-y-3">
    <h2 className="font-tech font-bold text-xs text-gray-400 uppercase tracking-widest">
      Servicios Centrales
    </h2>
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
      {CORE_SERVICE_KEYS.map(({ key, label, icon: Icon }) => {
        const svc: ServiceHealthInfo | undefined = services?.[key];
        const status = svc?.status ?? 'offline';
        return (
          <div key={key} className="rounded-lg bg-[#0B0D14] border border-[#232736] p-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-xs font-bold text-white truncate">
                <Icon className="w-4 h-4 text-cyber-red shrink-0" />
                <span className="truncate">{svc?.name || label}</span>
              </span>
              <span className={`text-[10px] px-2 py-0.5 rounded border uppercase font-bold ${formatServerStatusBadge(status)}`}>
                {status}
              </span>
            </div>
            <div className="text-[11px] text-gray-400 truncate">
              {typeof svc?.latencyMs === 'number'
                ? `Latencia: ${Math.round(svc.latencyMs)} ms`
                : svc?.details || 'Sin telemetría'}
            </div>
          </div>
        );
      })}
    </div>
  </section>
);
