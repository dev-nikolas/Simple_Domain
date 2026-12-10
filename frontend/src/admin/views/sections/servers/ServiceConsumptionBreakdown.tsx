import React from 'react';
import { Activity, Cpu, Database, Layers, Shield, Wifi } from 'lucide-react';
import {
  ServersOverviewResponse,
  ServiceConsumptionBreakdown as BreakdownData,
  ServiceHealthInfo,
} from '../../../../services/controlPlaneService';
import {
  formatQueueSlots,
  formatTokPerSec,
  formatVram,
  pickFiniteNumber,
} from './serverMetricFormatters';

export interface ServiceConsumptionBreakdownProps {
  breakdown?: BreakdownData;
  services?: ServersOverviewResponse['services'];
}

interface MetricItem {
  label: string;
  value: string;
}

interface RuntimeTelemetrySource {
  vramMb?: number | null;
  queueDepth?: number | null;
  slotsBusy?: number | null;
  slotsTotal?: number | null;
  tokPerSec?: number | null;
  tokensPerSec?: number | null;
}

const fmtNum = (val: number | null | undefined, suffix = ''): string =>
  typeof val === 'number' && Number.isFinite(val) ? `${val.toFixed(1)}${suffix}` : '—';

const fmtInt = (val: number | null | undefined, suffix = ''): string =>
  typeof val === 'number' && Number.isFinite(val) ? `${Math.round(val).toLocaleString()}${suffix}` : '—';

function appendRuntimeTelemetry(
  metrics: MetricItem[],
  breakdownItem?: RuntimeTelemetrySource,
  serviceInfo?: ServiceHealthInfo,
  includeTokPerSec = true
): void {
  const vramMb = pickFiniteNumber(breakdownItem?.vramMb, serviceInfo?.vramMb);
  const queueDepth = pickFiniteNumber(breakdownItem?.queueDepth, serviceInfo?.queueDepth);
  const slotsBusy = pickFiniteNumber(breakdownItem?.slotsBusy, serviceInfo?.slotsBusy);
  const slotsTotal = pickFiniteNumber(breakdownItem?.slotsTotal, serviceInfo?.slotsTotal);
  const tokPerSec = pickFiniteNumber(
    breakdownItem?.tokPerSec,
    breakdownItem?.tokensPerSec,
    serviceInfo?.tokPerSec
  );

  if (vramMb !== null) {
    metrics.push({ label: 'VRAM', value: formatVram(vramMb) });
  }
  if (queueDepth !== null || slotsBusy !== null || slotsTotal !== null) {
    metrics.push({
      label: 'Cola / Slots',
      value: formatQueueSlots(queueDepth, slotsBusy, slotsTotal),
    });
  }
  if (includeTokPerSec && tokPerSec !== null) {
    metrics.push({ label: 'tok/s', value: formatTokPerSec(tokPerSec) });
  }
}

export const ServiceConsumptionBreakdown: React.FC<ServiceConsumptionBreakdownProps> = ({
  breakdown,
  services,
}) => {
  const gatewayMetrics: MetricItem[] = [
    {
      label: 'Streams SSE / MCP',
      value: `${fmtInt(breakdown?.gateway?.activeSseStreams)} SSE · ${fmtInt(breakdown?.gateway?.mcpToolsCount)} tools`,
    },
    {
      label: 'CPU / RSS',
      value: `${fmtNum(breakdown?.gateway?.cpuPercent, '%')} · ${fmtNum(breakdown?.gateway?.rssMemoryMb, ' MB')}`,
    },
  ];
  appendRuntimeTelemetry(gatewayMetrics, breakdown?.gateway, services?.gateway);

  const engineTokPerSec = pickFiniteNumber(
    breakdown?.engine?.tokPerSec,
    breakdown?.engine?.tokensPerSec,
    services?.engine?.tokPerSec
  );
  const engineMetrics: MetricItem[] = [
    {
      label: 'Modelo / KV Cache',
      value: `${breakdown?.engine?.activeModel || 'Ninguno'} · ${fmtNum(breakdown?.engine?.kvCacheMb, ' MB')}`,
    },
    {
      label: 'RSS / Velocidad',
      value: `${fmtNum(breakdown?.engine?.rssMemoryMb, ' MB')} · ${formatTokPerSec(engineTokPerSec)}`,
    },
  ];
  appendRuntimeTelemetry(engineMetrics, breakdown?.engine, services?.engine, false);
  if (engineTokPerSec !== null) {
    engineMetrics.push({ label: 'tok/s', value: formatTokPerSec(engineTokPerSec) });
  }

  const controlPlaneMetrics: MetricItem[] = [
    {
      label: 'CPU / RSS',
      value: `${fmtNum(breakdown?.controlPlane?.cpuPercent, '%')} · ${fmtNum(breakdown?.controlPlane?.rssMemoryMb, ' MB')}`,
    },
    { label: 'Peticiones activas', value: fmtInt(breakdown?.controlPlane?.activeRequests) },
  ];
  appendRuntimeTelemetry(controlPlaneMetrics, breakdown?.controlPlane, services?.controlPlane);

  const cards = [
    {
      key: 'postgres',
      title: 'PostgreSQL',
      icon: Database,
      metrics: [
        { label: 'Tamaño DB', value: fmtNum(breakdown?.postgres?.dbSizeMb, ' MB') },
        {
          label: 'Conexiones',
          value:
            typeof breakdown?.postgres?.activeConnections === 'number'
              ? `${breakdown.postgres.activeConnections}${
                  typeof breakdown.postgres.maxConnections === 'number' ? ` / ${breakdown.postgres.maxConnections}` : ''
                }`
              : '—',
        },
      ],
      why:
        breakdown?.postgres?.reason ||
        'Persistencia de usuarios, sesiones de chat, políticas de modelos y métricas históricas.',
    },
    {
      key: 'redis',
      title: 'Redis',
      icon: Activity,
      metrics: [
        {
          label: 'Memoria',
          value:
            typeof breakdown?.redis?.usedMemoryMb === 'number'
              ? `${breakdown.redis.usedMemoryMb.toFixed(1)}${
                  typeof breakdown.redis.maxMemoryMb === 'number' ? ` / ${breakdown.redis.maxMemoryMb.toFixed(0)} MB` : ' MB'
                }`
              : '—',
        },
        { label: 'Claves / Hit', value: `${fmtInt(breakdown?.redis?.keysCount)} · ${fmtNum(breakdown?.redis?.hitRatePercent, '%')}` },
      ],
      why:
        breakdown?.redis?.reason ||
        'Caché de estado efímero, rate-limiting y coordinación rápida entre Gateway y Control Plane.',
    },
    {
      key: 'gateway',
      title: 'Agentic Gateway',
      icon: Wifi,
      metrics: gatewayMetrics,
      why:
        breakdown?.gateway?.reason ||
        'Streaming SSE hacia clientes, enrutamiento agéntico y ejecución de herramientas relic_mcp.',
    },
    {
      key: 'engine',
      title: 'RELIC Engine',
      icon: Cpu,
      metrics: engineMetrics,
      why:
        breakdown?.engine?.reason ||
        'Pesos GGUF/mmap en memoria, Radix KV Cache multi-sesión e inferencia especulativa.',
    },
    {
      key: 'controlPlane',
      title: 'Control Plane',
      icon: Shield,
      metrics: controlPlaneMetrics,
      why:
        breakdown?.controlPlane?.reason ||
        'Autenticación JWT, RBAC, auditoría de uso y agregación de telemetría de nodos.',
    },
  ];

  return (
    <section className="space-y-3">
      <h2 className="font-medium text-xs text-gray-400 uppercase tracking-wider flex items-center gap-2">
        <Layers className="w-3.5 h-3.5 text-accent-soft" />
        <span>Desglose de Consumo por Servicio (Qué &amp; Por Qué)</span>
      </h2>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        {cards.map(({ key, title, icon: Icon, metrics, why }) => (
          <div key={key} className="rounded-2xl bg-surface border border-white/10 hover:border-white/20 hover:bg-surface-raised p-5 space-y-3 flex flex-col justify-between transition-all duration-200">
            <div className="space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-white tracking-tight">
                <Icon className="w-4 h-4 text-accent-soft shrink-0" />
                <span>{title}</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {metrics.map((m) => (
                  <div key={m.label} className="rounded-xl bg-canvas border border-white/10 px-3 py-2 min-w-0">
                    <div className="text-[10px] text-gray-500 truncate">{m.label}</div>
                    <div className="text-xs font-mono font-semibold text-gray-100 truncate">{m.value}</div>
                  </div>
                ))}
              </div>
            </div>
            <p className="text-xs text-gray-400 font-sans leading-relaxed border-t border-white/10 pt-2.5">
              {why}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
};
