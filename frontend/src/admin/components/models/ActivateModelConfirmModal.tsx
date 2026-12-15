import React from 'react';
import { AlertTriangle, Cpu, X } from 'lucide-react';
import { InstalledRelicModel } from '../../../types/models';
import { formatModelDisplayInfo } from './modelDisplayHelpers';

interface ActivateModelConfirmModalProps {
  model: InstalledRelicModel | null;
  activeModelName?: string | null;
  onCancel: () => void;
  onConfirm: (model: InstalledRelicModel) => void;
}

export const ActivateModelConfirmModal: React.FC<ActivateModelConfirmModalProps> = ({
  model,
  activeModelName,
  onCancel,
  onConfirm,
}) => {
  if (!model) return null;
  const info = formatModelDisplayInfo(model);

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4" onClick={onCancel}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="activate-model-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-3xl bg-surface border border-line-subtle p-6 space-y-4 shadow-m3-popover animate-m3-dialog-in"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/35 flex items-center justify-center text-amber-300 shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h3 id="activate-model-title" className="font-display text-base font-semibold text-ink-primary">
                Cambiar modelo activo
              </h3>
              <p className="text-xs text-ink-secondary">Afecta a todos los usuarios conectados.</p>
            </div>
          </div>
          <button type="button" onClick={onCancel} aria-label="Cerrar" className="p-1.5 rounded-full hover:bg-white/10 text-ink-secondary cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="rounded-2xl bg-canvas border border-line-subtle p-4 space-y-1.5 text-xs">
          <div className="flex items-center gap-2 font-semibold text-ink-primary">
            <Cpu className="w-4 h-4 text-relic-muted" />
            <span>{info.cleanName}</span>
          </div>
          <p className="text-ink-secondary leading-relaxed">
            {activeModelName
              ? `Se descargará de memoria "${activeModelName}" y se cargará "${info.cleanName}" (~${info.requiredRamGB} GB RAM).`
              : `Se cargará "${info.cleanName}" en memoria (~${info.requiredRamGB} GB RAM).`}
          </p>
        </div>

        <div className="flex items-center justify-end gap-2 pt-1">
          <button type="button" onClick={onCancel} className="px-4 py-2 rounded-full bg-surface-elevated hover:bg-surface-hover border border-line-subtle text-xs font-medium text-ink-primary cursor-pointer">
            Cancelar
          </button>
          <button
            type="button"
            onClick={() => { onConfirm(model); onCancel(); }}
            className="px-5 py-2 rounded-full bg-ink-primary hover:bg-white text-canvas text-xs font-semibold cursor-pointer"
          >
            Activar ahora
          </button>
        </div>
      </div>
    </div>
  );
};
