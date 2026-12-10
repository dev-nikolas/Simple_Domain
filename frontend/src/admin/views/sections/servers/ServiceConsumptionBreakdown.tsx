import React from 'react';
import { Layers } from 'lucide-react';
import { buildServiceConsumptionCards } from './serviceConsumptionBreakdownBuilder';
import type { ServiceConsumptionBreakdownProps } from './serviceConsumptionBreakdownModel';

export type { ServiceConsumptionBreakdownProps };

export const ServiceConsumptionBreakdown: React.FC<ServiceConsumptionBreakdownProps> = ({
  breakdown,
  services,
}) => {
  const cards = buildServiceConsumptionCards({ breakdown, services });

  return (
    <section className="space-y-3">
      <h2 className="font-medium text-xs text-gray-400 uppercase tracking-wider flex items-center gap-2">
        <Layers className="w-3.5 h-3.5 text-accent-soft" />
        <span>Desglose de Consumo por Servicio (Qué &amp; Por Qué)</span>
      </h2>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        {cards.map(({ key, title, icon: Icon, metrics, why }) => (
          <div
            key={key}
            className="rounded-2xl bg-surface border border-white/10 hover:border-white/20 hover:bg-surface-raised p-5 space-y-3 flex flex-col justify-between transition-all duration-200"
          >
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
