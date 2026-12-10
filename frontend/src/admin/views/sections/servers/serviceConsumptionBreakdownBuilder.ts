import { Activity, Cpu, Database, Shield, Wifi } from 'lucide-react';
import { formatTokPerSec, pickFiniteNumber } from './serverMetricFormatters';
import {
  appendRuntimeTelemetry,
  fmtInt,
  fmtNum,
  type MetricItem,
  type ServiceConsumptionBreakdownProps,
  type ServiceConsumptionCardData,
} from './serviceConsumptionBreakdownModel';

export function buildServiceConsumptionCards({
  breakdown,
  services,
}: ServiceConsumptionBreakdownProps): ServiceConsumptionCardData[] {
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
  if (engineTokPerSec !== null) engineMetrics.push({ label: 'tok/s', value: formatTokPerSec(engineTokPerSec) });

  const controlPlaneMetrics: MetricItem[] = [
    {
      label: 'CPU / RSS',
      value: `${fmtNum(breakdown?.controlPlane?.cpuPercent, '%')} · ${fmtNum(breakdown?.controlPlane?.rssMemoryMb, ' MB')}`,
    },
    { label: 'Peticiones activas', value: fmtInt(breakdown?.controlPlane?.activeRequests) },
  ];
  appendRuntimeTelemetry(controlPlaneMetrics, breakdown?.controlPlane, services?.controlPlane);

  return [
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
}
