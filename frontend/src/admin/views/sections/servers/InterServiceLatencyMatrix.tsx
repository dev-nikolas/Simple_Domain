import React from 'react';
import { ArrowLeftRight, Network } from 'lucide-react';
import { InterServiceLatencies } from '../../../../services/controlPlaneService';

export interface InterServiceLatencyMatrixProps {
  latencies?: InterServiceLatencies;
}

interface LatencyRow {
  from: string;
  to: string;
  latencyMs: number | null | undefined;
}

function getLatencyStyle(ms: number | null | undefined): {
  badge: string;
  text: string;
  label: string;
} {
  if (typeof ms !== 'number' || !Number.isFinite(ms)) {
    return {
      badge: 'bg-zinc-900/80 border-zinc-700 text-gray-400',
      text: 'text-gray-500',
      label: 'SIN MEDIDA',
    };
  }
  if (ms < 15) {
    return {
      badge: 'bg-emerald-950/60 border-emerald-500/40 text-emerald-300',
      text: 'text-emerald-300',
      label: 'ÓPTIMA',
    };
  }
  if (ms <= 60) {
    return {
      badge: 'bg-amber-950/60 border-amber-500/40 text-amber-300',
      text: 'text-amber-300',
      label: 'MODERADA',
    };
  }
  return {
    badge: 'bg-red-950/60 border-red-500/40 text-red-300',
    text: 'text-red-300',
    label: 'ALTA',
  };
}

export const InterServiceLatencyMatrix: React.FC<InterServiceLatencyMatrixProps> = ({ latencies }) => {
  const rows: LatencyRow[] = [
    { from: 'Gateway', to: 'ControlPlane', latencyMs: latencies?.gatewayToControlPlaneMs },
    { from: 'Gateway', to: 'Engine', latencyMs: latencies?.gatewayToEngineMs },
    { from: 'Gateway', to: 'Redis', latencyMs: latencies?.gatewayToRedisMs },
    { from: 'Gateway', to: 'relic_mcp', latencyMs: latencies?.gatewayToMcpMs },
    { from: 'ControlPlane', to: 'Postgres', latencyMs: latencies?.controlPlaneToPostgresMs },
    { from: 'ControlPlane', to: 'Redis', latencyMs: latencies?.controlPlaneToRedisMs },
  ];

  const extraLinks = (latencies?.links ?? []).filter(
    (l) => !rows.some((r) => r.from === l.from && r.to === l.to)
  );
  const allRows: LatencyRow[] = [
    ...rows,
    ...extraLinks.map((l) => ({ from: l.from, to: l.to, latencyMs: l.latencyMs })),
  ];

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-medium text-xs text-gray-400 uppercase tracking-wider flex items-center gap-2">
          <Network className="w-3.5 h-3.5 text-accent-soft" />
          <span>Matriz de Latencia Inter-Servicio</span>
        </h2>
        <div className="flex items-center gap-3 text-[11px] font-mono text-gray-400">
          <span className="text-emerald-300">● &lt;15 ms</span>
          <span className="text-amber-300">● 15–60 ms</span>
          <span className="text-danger-soft">● &gt;60 ms</span>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {allRows.map((row) => {
          const style = getLatencyStyle(row.latencyMs);
          return (
            <div
              key={`${row.from}-${row.to}`}
              className="rounded-2xl bg-surface border border-white/10 hover:border-white/20 hover:bg-surface-raised px-4 py-3.5 flex items-center justify-between gap-3 transition-all duration-200"
            >
              <div className="min-w-0 space-y-0.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-white truncate">
                  <span>{row.from}</span>
                  <ArrowLeftRight className="w-3 h-3 text-accent-soft shrink-0" />
                  <span>{row.to}</span>
                </div>
                <div className="text-[11px] text-gray-500">RTT de enlace interno</div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span className={`text-sm font-mono font-semibold ${style.text}`}>
                  {typeof row.latencyMs === 'number' ? `${Math.round(row.latencyMs)} ms` : '—'}
                </span>
                <span className={`text-[10px] px-2 py-0.5 rounded-full border uppercase font-medium ${style.badge}`}>
                  {style.label}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
