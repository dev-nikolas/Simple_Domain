/**
 * Simple Domain — Tarjeta de previsualización de fuente de modelo (HF / no-HF).
 */

import React from 'react';
import { CheckCircle2, Download, X } from 'lucide-react';
import { HfModelPreview } from '../../../services/modelsApi';

interface CustomModelPreviewCardProps {
  preview: HfModelPreview;
  isBusy: boolean;
  onCancel: () => void;
  onConfirmDownload: () => void;
}

export const CustomModelPreviewCard: React.FC<CustomModelPreviewCardProps> = ({
  preview,
  isBusy,
  onCancel,
  onConfirmDownload,
}) => {
  if (!preview.isHuggingFace) {
    return (
      <div className="p-3.5 rounded-2xl bg-surface-raised border border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs text-gray-300">
        <span>{preview.message}</span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="px-3.5 py-1.5 rounded-full bg-surface-elevated hover:bg-surface-hover border border-white/10 text-gray-200 font-medium cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={isBusy}
            onClick={onConfirmDownload}
            className="px-4 py-1.5 rounded-full bg-relic-accent hover:bg-relic-accent-hover text-relic-accent-fg font-medium cursor-pointer"
          >
            Descargar de todos modos
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 rounded-2xl bg-surface-raised border border-relic-border space-y-3 text-xs">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="text-sm font-semibold font-mono text-white flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 text-relic-muted" />
            <span>{preview.repoId}</span>
          </div>
          <div className="text-xs text-gray-400 mt-0.5">
            Autor: {preview.author} · Licencia: {preview.license} · Descargas:{' '}
            <span className="font-mono">{(preview.downloads || 0).toLocaleString()}</span>
          </div>
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="p-1.5 rounded-full text-gray-400 hover:text-white hover:bg-white/5 cursor-pointer"
          title="Cancelar"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="flex flex-wrap gap-3 text-xs font-mono text-gray-300 bg-canvas border border-white/10 rounded-xl p-3">
        <span>Tamaño pesos: <strong className="text-white">{preview.totalGB} GB</strong></span>
        <span>Archivos: <strong className="text-white">{preview.weightFilesCount}</strong></span>
        <span>Familia: <strong className="text-relic-muted">{preview.compatibility?.family}</strong></span>
      </div>
      <div className="flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="px-4 py-1.5 rounded-full bg-surface-elevated hover:bg-surface-hover border border-white/10 text-gray-200 font-medium cursor-pointer transition-all duration-200"
        >
          Cancelar
        </button>
        <button
          type="button"
          disabled={isBusy}
          onClick={onConfirmDownload}
          className="px-4 py-1.5 rounded-full bg-relic-accent hover:bg-relic-accent-hover text-relic-accent-fg font-medium inline-flex items-center gap-1.5 cursor-pointer transition-all duration-200"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Confirmar y Descargar</span>
        </button>
      </div>
    </div>
  );
};
