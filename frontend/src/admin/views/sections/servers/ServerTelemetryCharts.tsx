import React, { useEffect, useState } from 'react';
import { Activity, Cpu } from 'lucide-react';
import type { ServersOverviewResponse } from '../../../../services/controlPlaneService';

interface ServerTelemetryChartsProps {
  overview: ServersOverviewResponse | null;
}

interface TelemetryPoint {
  avgLatencyMs: number;
  cpuPct: number;
}

export const ServerTelemetryCharts: React.FC<ServerTelemetryChartsProps> = ({ overview }) => {
  const [history, setHistory] = useState<TelemetryPoint[]>([]);

  const servicesList = Object.entries(overview?.services ?? {}).map(([key, svc]) => ({
    key,
    name: svc?.name || key,
    latencyMs: typeof svc?.latencyMs === 'number' ? Math.round(svc.latencyMs) : 0,
  }));

  const nodes = overview?.nodes ?? [];
  const avgCpu = nodes.length > 0
    ? Math.round(nodes.reduce((acc, n) => acc + (n.metrics?.cpuPercent ?? n.cpuPercent ?? 0), 0) / nodes.length)
    : 0;
  const avgRam = nodes.length > 0
    ? Math.round(
        nodes.reduce((acc, n) => {
          const used = n.metrics?.memoryUsedMb ?? n.memoryUsedMb ?? 0;
          const total = n.metrics?.memoryTotalMb ?? n.memoryTotalMb ?? 0;
          return acc + (total > 0 ? (used / total) * 100 : 0);
        }, 0) / nodes.length
      )
    : 0;
  const avgLatency = servicesList.length > 0
    ? Math.round(servicesList.reduce((acc, s) => acc + s.latencyMs, 0) / servicesList.length)
    : 0;

  useEffect(() => {
    if (!overview) return;
    setHistory((prev) => [...prev.slice(-15), { avgLatencyMs: avgLatency, cpuPct: avgCpu }]);
  }, [overview, avgLatency, avgCpu]);

  const maxLatency = Math.max(25, ...servicesList.map((s) => s.latencyMs));
  const sparkPoints = history.length > 1 ? history : [{ avgLatencyMs: avgLatency, cpuPct: avgCpu }, { avgLatencyMs: avgLatency, cpuPct: avgCpu }];
  const maxSpark = Math.max(20, ...sparkPoints.map((p) => p.avgLatencyMs));
  const polylinePts = sparkPoints
    .map((p, idx) => {
      const x = (idx / Math.max(1, sparkPoints.length - 1)) * 280;
      const y = 72 - (p.avgLatencyMs / maxSpark) * 58;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 animate-m3-fade-up">
      <div className="lg:col-span-7 rounded-2xl bg-surface border border-line-subtle p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-ink-primary flex items-center gap-2">
            <Activity className="w-4 h-4 text-relic-muted" />
            <span>Latencia por Servicio</span>
          </h2>
          <span className="text-xs font-mono text-ink-secondary tabular-nums">Promedio: {avgLatency} ms</span>
        </div>

        <div className="space-y-3">
          {servicesList.map((svc) => {
            const pct = Math.min(100, Math.max(4, Math.round((svc.latencyMs / maxLatency) * 100)));
            const barColor = svc.latencyMs > 120 ? 'bg-relic-accent' : svc.latencyMs > 40 ? 'bg-amber-400' : 'bg-emerald-400';
            return (
              <div key={svc.key} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-ink-secondary">{svc.name}</span>
                  <span className="font-mono text-ink-primary tabular-nums">{svc.latencyMs} ms</span>
                </div>
                <div className="h-2 w-full rounded-full bg-canvas overflow-hidden">
                  <div className={`h-full rounded-full transition-all duration-500 ${barColor}`} style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="lg:col-span-5 rounded-2xl bg-surface border border-line-subtle p-5 flex flex-col justify-between gap-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-ink-primary flex items-center gap-2">
            <Cpu className="w-4 h-4 text-relic-muted" />
            <span>Tendencia &amp; Recursos</span>
          </h2>
          <span className="text-xs font-mono text-ink-secondary tabular-nums">{nodes.length} nodo(s)</span>
        </div>

        <div className="rounded-xl bg-canvas border border-line-subtle p-3">
          <svg viewBox="0 0 280 80" className="w-full h-20 overflow-visible" aria-label="Tendencia de latencia media">
            <polyline
              fill="none"
              stroke="var(--text-muted)"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={polylinePts}
            />
          </svg>
          <div className="flex items-center justify-between text-[11px] text-ink-muted font-mono mt-1">
            <span>Tendencia de latencia</span>
            <span>{avgLatency} ms actual</span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-xl bg-canvas border border-line-subtle p-3 space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-ink-secondary">CPU Media</span>
              <span className="font-mono text-ink-primary tabular-nums">{avgCpu}%</span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-surface overflow-hidden">
              <div className="h-full rounded-full bg-relic-accent transition-all duration-500" style={{ width: `${Math.min(100, avgCpu)}%` }} />
            </div>
          </div>
          <div className="rounded-xl bg-canvas border border-line-subtle p-3 space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-ink-secondary">RAM Media</span>
              <span className="font-mono text-ink-primary tabular-nums">{avgRam}%</span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-surface overflow-hidden">
              <div className="h-full rounded-full bg-emerald-400 transition-all duration-500" style={{ width: `${Math.min(100, avgRam)}%` }} />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
