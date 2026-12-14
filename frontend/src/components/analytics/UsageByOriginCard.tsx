import React from 'react';
import { Cloud, Cpu, Network } from 'lucide-react';
import type { UsageByGroupItem } from '../../types/externalProviders';

interface UsageByOriginCardProps {
  byOrigin?: UsageByGroupItem[];
  byProvider?: UsageByGroupItem[];
}

const ORIGIN_LABEL: Record<string, { label: string; Icon: React.FC<{ className?: string }> }> = {
  local: { label: 'Local', Icon: Cpu },
  vps: { label: 'VPS / Red interna', Icon: Network },
  cloud: { label: 'Cloud', Icon: Cloud },
};

export const UsageByOriginCard: React.FC<UsageByOriginCardProps> = ({
  byOrigin = [],
  byProvider = [],
}) => {
  if (byOrigin.length === 0 && byProvider.length === 0) {
    return null;
  }

  return (
    <section className="rounded-2xl bg-surface border border-white/10 p-5 sm:p-6 space-y-4">
      <h2 className="text-sm font-semibold text-white">Consumo por Origen y Proveedor</h2>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {byOrigin.map((item) => {
          const meta = ORIGIN_LABEL[item.key] || { label: item.key, Icon: Cpu };
          const Icon = meta.Icon;
          return (
            <div key={item.key} className="rounded-xl bg-canvas border border-white/10 p-3.5 space-y-1">
              <div className="flex items-center justify-between text-xs text-gray-300">
                <span className="font-medium">{meta.label}</span>
                <Icon className="w-3.5 h-3.5 text-accent-soft" />
              </div>
              <div className="text-lg font-mono font-semibold text-white">
                {item.totalTokens.toLocaleString()} <span className="text-[11px] font-sans text-gray-400">tokens</span>
              </div>
              <div className="text-[11px] text-gray-400">{item.totalRequests} peticiones</div>
            </div>
          );
        })}
      </div>

      {byProvider.length > 0 && (
        <div className="flex flex-wrap gap-2 pt-2 border-t border-white/10">
          {byProvider.map((p) => (
            <span
              key={p.key}
              className="px-3 py-1 rounded-full bg-canvas border border-white/10 text-xs font-mono text-gray-300"
            >
              {p.key}: {p.totalTokens.toLocaleString()} tok ({p.totalRequests} req)
            </span>
          ))}
        </div>
      )}
    </section>
  );
};
