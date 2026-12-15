import React from 'react';
import { Cloud, Cpu, Lock, Network } from 'lucide-react';
import type { ModelOrigin } from '../../types/externalProviders';

export function inferModelOrigin(
  modelId: string,
  explicitOrigin?: ModelOrigin,
  hostModelOrigin: 'local' | 'vps' = 'local'
): ModelOrigin {
  if (explicitOrigin === 'cloud') return 'cloud';
  if (explicitOrigin === 'vps') return 'vps';
  if (explicitOrigin === 'local') return hostModelOrigin === 'vps' ? 'vps' : 'local';
  const lower = String(modelId || '').toLowerCase();
  if (/^(bedrock|aws_bedrock|azure|azure_openai|gemini|qwen_cloud|openai):/.test(lower)) {
    return 'cloud';
  }
  if (lower.startsWith('vps:') || lower.includes('@vps')) {
    return 'vps';
  }
  return hostModelOrigin;
}

const ORIGIN_META: Record<ModelOrigin, { label: string; cls: string; Icon: React.FC<{ className?: string }> }> = {
  local: {
    label: 'Local',
    cls: 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300',
    Icon: Cpu,
  },
  vps: {
    label: 'VPS / Red interna',
    cls: 'bg-sky-500/15 border-sky-500/30 text-sky-300',
    Icon: Network,
  },
  cloud: {
    label: 'Cloud',
    cls: 'bg-purple-500/15 border-purple-500/30 text-purple-300',
    Icon: Cloud,
  },
};

export const ModelOriginBadge: React.FC<{
  origin: ModelOrigin;
  blockedReason?: string | null;
}> = ({ origin, blockedReason }) => {
  const meta = ORIGIN_META[origin];
  const Icon = meta.Icon;

  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <span className={`px-2 py-0.5 rounded-full text-xs font-medium border inline-flex items-center gap-1 ${meta.cls}`}>
        <Icon className="w-3 h-3" />
        <span>{meta.label}</span>
      </span>
      {blockedReason && (
        <span className="px-2 py-0.5 rounded-full text-xs font-mono border bg-red-500/15 border-red-500/30 text-red-300 inline-flex items-center gap-1">
          <Lock className="w-2.5 h-2.5" />
          <span>{blockedReason === 'AIRGAPPED_MODE_ACTIVE' ? 'Bloqueado (Air-Gapped)' : 'Sin permiso Cloud'}</span>
        </span>
      )}
    </span>
  );
};

export const ModelOriginFilterBar: React.FC<{
  selected: 'all' | ModelOrigin;
  onSelect: (origin: 'all' | ModelOrigin) => void;
  availableOrigins?: ModelOrigin[];
}> = ({ selected, onSelect, availableOrigins }) => {
  const allOptions: Array<{ id: 'all' | ModelOrigin; label: string }> = [
    { id: 'all', label: 'Todos' },
    { id: 'local', label: 'Local' },
    { id: 'vps', label: 'Servidor VPS' },
    { id: 'cloud', label: 'Cloud' },
  ];
  const options = availableOrigins
    ? allOptions.filter((opt) => opt.id === 'all' || availableOrigins.includes(opt.id))
    : allOptions;
  return (
    <div className="flex flex-wrap items-center gap-2">
      {options.map((opt) => (
        <button
          key={opt.id}
          type="button"
          onClick={() => onSelect(opt.id)}
          className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
            selected === opt.id
              ? 'bg-relic-surface-2 border-relic-border text-white'
              : 'bg-surface border-white/10 text-gray-400 hover:text-white'
          }`}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
};
