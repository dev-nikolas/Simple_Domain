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
      <h2 className="font-medium text-xs text-ink-secondary uppercase tracking-wider flex items-center gap-2">
        <Layers className="w-3.5 h-3.5 text-relic-muted" />
        <span>Consumo por Servicio</span>
      </h2>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        {cards.map(({ key, title, icon: Icon, metrics, why }) => (
          <div
            key={key}
            className="rounded-2xl bg-surface border border-line-subtle hover:border-white/20 hover:bg-surface-raised p-5 space-y-3 flex flex-col justify-between transition-all duration-200"
          >
            <div className="space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-ink-primary tracking-tight">
                <Icon className="w-4 h-4 text-relic-muted shrink-0" />
                <span>{title}</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {metrics.map((m) => (
                  <div key={m.label} className="rounded-xl bg-canvas border border-line-subtle px-3 py-2 min-w-0">
                    <div className="text-xs text-ink-muted truncate">{m.label}</div>
                    <div className="text-xs font-medium tabular-nums text-ink-primary truncate">{m.value}</div>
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
