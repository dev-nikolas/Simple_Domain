import React from 'react';
import { BookOpen, Database, Layers } from 'lucide-react';
import { useModelSettingsEditor } from '../../../hooks/useModelSettingsEditor';

export const CartridgesTabSection: React.FC = () => {
  const { availableCartridges } = useModelSettingsEditor();

  return (
    <section className="space-y-5 animate-m3-fade-up">
      <div className="rounded-2xl bg-surface border border-line-subtle p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-relic-surface-2 border border-relic-border flex items-center justify-center shrink-0 text-relic-muted">
            <Database className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-display text-base font-semibold text-ink-primary">
              Cartuchos de Conocimiento (<span className="font-mono">{availableCartridges.length}</span>)
            </h2>
            <p className="text-xs text-ink-secondary mt-0.5">
              Bases documentales indexadas (<code className="font-mono text-ink-primary">models/cartridges</code>) que puedes montar en tus modelos desde Ajustes del modelo.
            </p>
          </div>
        </div>
      </div>

      {availableCartridges.length === 0 ? (
        <div className="rounded-2xl bg-surface/50 border border-dashed border-white/15 p-8 text-center space-y-2">
          <BookOpen className="w-6 h-6 text-ink-muted mx-auto" />
          <p className="text-sm font-medium text-ink-primary">No hay cartuchos disponibles todavía</p>
          <p className="text-xs text-ink-secondary max-w-md mx-auto">
            Coloca tus cartuchos indexados en <code className="font-mono text-ink-primary">models/cartridges/</code> o súbelos desde la sección de documentos del chat.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {availableCartridges.map((c) => (
            <div
              key={c.id}
              className="rounded-2xl bg-surface border border-line-subtle hover:border-white/15 p-4 space-y-2.5 m3-card-interactive"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-sm font-semibold text-ink-primary truncate">
                  <Layers className="w-4 h-4 text-relic-muted shrink-0" />
                  <span className="truncate">{c.name || c.id}</span>
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-[11px] font-mono tabular-nums shrink-0">
                  {c.chunkCount} fragmentos
                </span>
              </div>
              <div className="text-xs font-mono text-ink-muted truncate">{c.id}</div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
