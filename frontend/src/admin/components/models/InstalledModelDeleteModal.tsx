/**
 * Simple Domain — Modal de confirmación para eliminar un modelo instalado.
 */

import React from 'react';
import { AlertTriangle, Trash2 } from 'lucide-react';
import { InstalledRelicModel } from '../../../types/models';

interface InstalledModelDeleteModalProps {
  model: InstalledRelicModel;
  onCancel: () => void;
  onConfirm: () => void;
}

export const InstalledModelDeleteModal: React.FC<InstalledModelDeleteModalProps> = ({
  model,
  onCancel,
  onConfirm,
}) => (
  <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
    <div className="bg-surface border border-white/10 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl font-sans">
      <div className="flex items-center gap-3 text-relic-muted">
        <div className="p-2.5 rounded-xl bg-relic-surface-2 border border-relic-border">
          <AlertTriangle className="w-6 h-6" />
        </div>
        <div>
          <h3 className="text-base font-semibold text-white">Eliminar modelo</h3>
          <p className="text-xs text-gray-400">Esta acción no se puede deshacer.</p>
        </div>
      </div>

      <p className="text-xs text-gray-300 leading-relaxed">
        ¿Deseas eliminar permanentemente{' '}
        <code className="text-white font-mono bg-white/10 px-1.5 py-0.5 rounded">{model.relativePath}</code>{' '}
        (<span className="font-mono">{(model.sizeMB / 1024).toFixed(2)} GB</span>)?
      </p>

      <div className="flex items-center justify-end gap-2.5 pt-2">
        <button
          type="button"
          onClick={onCancel}
          className="px-4 py-2 rounded-full bg-surface-elevated hover:bg-surface-hover border border-white/10 text-gray-200 hover:text-white text-xs font-medium transition-all duration-200 cursor-pointer"
        >
          Cancelar
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className="px-4 py-2 rounded-full bg-relic-accent hover:bg-relic-accent-hover text-relic-accent-fg text-xs font-medium transition-all duration-200 cursor-pointer flex items-center gap-1.5"
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span>Confirmar eliminación</span>
        </button>
      </div>
    </div>
  </div>
);
