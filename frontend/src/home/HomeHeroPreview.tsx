import React from 'react';
import { CheckCircle2, Cpu, Lock, ShieldCheck } from 'lucide-react';

export const HERO_SPECS = [
  '4–8 GB de RAM',
  'Sin telemetría externa',
  'API compatible con OpenAI',
  'Modo sin internet',
];

const RUNTIME_STATUS = [
  { label: 'Motor de asistencia', status: 'Ejemplo', tone: 'text-relic-ok' },
  { label: 'Memoria estimada', status: '4–8 GB', tone: 'text-relic-text' },
  { label: 'Conectores disponibles', status: 'Configurables', tone: 'text-relic-warn' },
  { label: 'Control de acceso', status: 'Activo', tone: 'text-relic-ok' },
];

const PREVIEW_METRICS = [
  { label: 'Modo', value: 'Local / VPS', tone: 'text-relic-text' },
  { label: 'Memoria ref.', value: '4–8 GB', tone: 'text-relic-text' },
  { label: 'Privacidad', value: 'Aislada', tone: 'text-relic-ok' },
];

export const HomeHeroPreview: React.FC = () => (
  <div className="rounded-card bg-relic-surface-1 border border-relic-border p-6 space-y-6">
    <div className="flex items-center justify-between gap-2 text-xs">
      <span className="text-relic-muted font-medium">Simple Domain · Resumen</span>
      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-badge bg-relic-surface-2 border border-relic-border text-relic-muted font-medium whitespace-nowrap">
        Vista ilustrativa
      </span>
    </div>

    <div className="rounded-card bg-relic-bg p-4 space-y-2.5 text-xs">
      <div className="flex items-center justify-between text-relic-muted pb-2 border-b border-relic-border">
        <span className="font-medium text-relic-text">Capacidades del entorno</span>
        <span className="inline-flex items-center gap-1 text-relic-ok">
          <CheckCircle2 className="w-3.5 h-3.5" />
          Referencia
        </span>
      </div>
      {RUNTIME_STATUS.map((item) => (
        <div key={item.label} className="flex items-center justify-between gap-3">
          <span className="text-relic-muted">{item.label}</span>
          <span className={`font-medium whitespace-nowrap ${item.tone}`}>{item.status}</span>
        </div>
      ))}
    </div>

    <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
      {PREVIEW_METRICS.map((metric) => (
        <div key={metric.label} className="rounded-card bg-relic-bg px-3 py-3 min-w-0">
          <div className="text-xs text-relic-muted">{metric.label}</div>
          <div className={`font-display font-semibold text-sm sm:text-base mt-0.5 whitespace-nowrap ${metric.tone}`}>
            {metric.value}
          </div>
        </div>
      ))}
    </div>

    <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-relic-border text-xs text-relic-muted">
      <span className="inline-flex items-center gap-1.5"><Cpu className="w-3.5 h-3.5 text-relic-muted" />CPU optimizada</span>
      <span className="inline-flex items-center gap-1.5"><Lock className="w-3.5 h-3.5 text-relic-warn" />Control RBAC</span>
      <span className="inline-flex items-center gap-1.5"><ShieldCheck className="w-3.5 h-3.5 text-relic-ok" />Entorno privado</span>
    </div>
  </div>
);
