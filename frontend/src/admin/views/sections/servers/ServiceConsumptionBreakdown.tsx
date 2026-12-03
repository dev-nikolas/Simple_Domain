import React from 'react';
import { Activity, Cpu, Database, Layers, Shield, Wifi } from 'lucide-react';
import { ServiceConsumptionBreakdown as BreakdownData } from '../../../../services/controlPlaneService';

export interface ServiceConsumptionBreakdownProps {
  breakdown?: BreakdownData;
}

const fmtNum = (val: number | null | undefined, suffix = ''): string =>
  typeof val === 'number' && Number.isFinite(val) ? `${val.toFixed(1)}${suffix}` : '—';

const fmtInt = (val: number | null | undefined, suffix = ''): string =>
  typeof val === 'number' && Number.isFinite(val) ? `${Math.round(val).toLocaleString()}${suffix}` : '—';

export const ServiceConsumptionBreakdown: React.FC<ServiceConsumptionBreakdownProps> = ({ breakdown }) => {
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
      metrics: [
        { label: 'Streams SSE / MCP', value: `${fmtInt(breakdown?.gateway?.activeSseStreams)} SSE · ${fmtInt(breakdown?.gateway?.mcpToolsCount)} tools` },
        { label: 'CPU / RSS', value: `${fmtNum(breakdown?.gateway?.cpuPercent, '%')} · ${fmtNum(breakdown?.gateway?.rssMemoryMb, ' MB')}` },
      ],
      why:
        breakdown?.gateway?.reason ||
        'Streaming SSE hacia clientes, enrutamiento agéntico y ejecución de herramientas relic_mcp.',
    },
    {
      key: 'engine',
      title: 'RELIC Engine',
      icon: Cpu,
      metrics: [
        { label: 'Modelo / KV Cache', value: `${breakdown?.engine?.activeModel || 'Ninguno'} · ${fmtNum(breakdown?.engine?.kvCacheMb, ' MB')}` },
        { label: 'RSS / Velocidad', value: `${fmtNum(breakdown?.engine?.rssMemoryMb, ' MB')} · ${fmtNum(breakdown?.engine?.tokensPerSec, ' tok/s')}` },
      ],
      why:
        breakdown?.engine?.reason ||
        'Pesos GGUF/mmap en memoria, Radix KV Cache multi-sesión e inferencia especulativa.',
    },
    {
      key: 'controlPlane',
      title: 'Control Plane',
      icon: Shield,
      metrics: [
        { label: 'CPU / RSS', value: `${fmtNum(breakdown?.controlPlane?.cpuPercent, '%')} · ${fmtNum(breakdown?.controlPlane?.rssMemoryMb, ' MB')}` },
        { label: 'Peticiones activas', value: fmtInt(breakdown?.controlPlane?.activeRequests) },
      ],
      why:
        breakdown?.controlPlane?.reason ||
        'Autenticación JWT, RBAC, auditoría de uso y agregación de telemetría de nodos.',
    },
  ];

  return (
    <section className="space-y-3">
      <h2 className="font-tech font-bold text-xs text-gray-400 uppercase tracking-widest flex items-center gap-2">
        <Layers className="w-3.5 h-3.5 text-cyber-red" />
        <span>Desglose de Consumo por Servicio (Qué &amp; Por Qué)</span>
      </h2>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        {cards.map(({ key, title, icon: Icon, metrics, why }) => (
          <div key={key} className="rounded-lg bg-[#0B0D14] border border-[#232736] p-4 space-y-2.5 flex flex-col justify-between">
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-xs font-tech font-bold text-white uppercase tracking-wider">
                <Icon className="w-4 h-4 text-cyber-red shrink-0" />
                <span>{title}</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {metrics.map((m) => (
                  <div key={m.label} className="rounded bg-[#050508] border border-[#232736] px-2.5 py-1.5 min-w-0">
                    <div className="text-[9px] uppercase text-gray-500 truncate">{m.label}</div>
                    <div className="text-xs font-mono font-bold text-gray-100 truncate">{m.value}</div>
                  </div>
                ))}
              </div>
            </div>
            <p className="text-[11px] text-gray-400 font-sans leading-relaxed border-t border-[#232736]/70 pt-2">
              {why}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
};
