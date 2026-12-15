import React from 'react';
import { AlertTriangle, Download } from 'lucide-react';

interface Props {
  engineOnline: boolean;
  hasModels: boolean;
  activeModelPresent: boolean;
  memoryIssue: boolean;
  chatDisabledReason?: string | null;
  onRetryEngine?: () => void;
  onQuickDownloadRecommended?: () => void;
}

export const QuickStartStatusBanners: React.FC<Props> = ({
  engineOnline, hasModels, activeModelPresent, memoryIssue, chatDisabledReason, onRetryEngine, onQuickDownloadRecommended,
}) => (
  <div className="space-y-2.5">
    {!engineOnline && (
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-2xl bg-warning-bg border border-amber-500/35 text-amber-100">
        <div className="flex items-start gap-2.5 text-xs min-w-0">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <div className="min-w-0">
            <div className="font-semibold">Motor local desconectado</div>
            <div className="text-amber-100/80 mt-0.5">Inicia o reintenta el motor local para poder cargar modelos y chatear.</div>
          </div>
        </div>
        {onRetryEngine && (
          <button type="button" onClick={onRetryEngine} className="w-full sm:w-auto px-4 py-2 min-h-[44px] sm:min-h-[36px] rounded-full bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-100 text-xs font-medium transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relic-accent focus-visible:ring-offset-2 focus-visible:ring-offset-canvas">Reintentar conexión</button>
        )}
      </div>
    )}

    {engineOnline && !hasModels && (
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-2xl bg-danger-bg border border-relic-danger/40 text-red-100">
        <div className="flex items-start gap-2.5 text-xs min-w-0">
          <AlertTriangle className="w-4 h-4 text-danger shrink-0 mt-0.5" />
          <div className="min-w-0">
            <div className="font-semibold">No hay modelo cargado/instalado</div>
            <div className="text-red-100/80 mt-0.5">Descarga el modelo recomendado para empezar (ligero, ideal para 8-16 GB de RAM).</div>
          </div>
        </div>
        {onQuickDownloadRecommended && (
          <button type="button" onClick={onQuickDownloadRecommended} className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-[44px] sm:min-h-[36px] rounded-full bg-relic-accent hover:bg-relic-accent-hover text-relic-accent-fg text-xs font-medium transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relic-accent focus-visible:ring-offset-2 focus-visible:ring-offset-canvas">
            <Download className="w-3.5 h-3.5 shrink-0" />
            <span>Descargar recomendado</span>
          </button>
        )}
      </div>
    )}

    {engineOnline && hasModels && !activeModelPresent && (
      <div className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-warning-bg border border-amber-500/35 text-amber-100 text-xs">
        <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
        <div className="min-w-0">
          <div className="font-semibold">No hay modelo activo</div>
          <div className="text-amber-100/80 mt-0.5">Selecciona un modelo y pulsa “Cargar modelo” para habilitar el chat.</div>
        </div>
      </div>
    )}

    {memoryIssue && (
      <div className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-danger-bg border border-relic-danger/40 text-red-100 text-xs">
        <AlertTriangle className="w-4 h-4 text-danger shrink-0 mt-0.5" />
        <div className="min-w-0">
          <div className="font-semibold">Memoria insuficiente</div>
          <div className="text-red-100/80 mt-0.5">El modelo puede no caber en la RAM disponible. Prueba un modelo más pequeño (recomendado: Qwen 2.5 1.5B) o cierra otras aplicaciones.</div>
          {chatDisabledReason && <div className="mt-1.5 text-xs font-mono text-red-200/75 break-words">Detalle: {chatDisabledReason}</div>}
        </div>
      </div>
    )}
  </div>
);
