/**
 * Simple Domain — Pantalla de Bienvenida RELIC con Núcleo 3D Lazy + Empty States Guiados
 */

import React, { Suspense } from 'react';
import { Download, FolderOpen, RefreshCw } from 'lucide-react';

const RelicCore3D = React.lazy(() => import('../components/layout/RelicCore3D'));

interface QuickActionTilesProps {
  hasInstalledModels?: boolean;
  engineOnline?: boolean;
  onOpenModelsHub?: () => void;
  onQuickDownloadRecommended?: () => void;
  onRetryEngine?: () => void;
}

export const QuickActionTiles: React.FC<QuickActionTilesProps> = ({
  hasInstalledModels = true,
  engineOnline = true,
  onOpenModelsHub,
  onQuickDownloadRecommended,
  onRetryEngine,
}) => {
  return (
    <div className="flex-1 flex flex-col items-center justify-center p-4 sm:p-6 text-center max-w-xl mx-auto select-none font-sans">
      <div className="relative mb-5 flex items-center justify-center">
        <div className="absolute w-24 h-24 bg-cyber-red/20 rounded-full blur-2xl animate-pulse" />
        <Suspense fallback={<img src="/relic_logo.svg" alt="RELIC" className="w-20 h-20 relative z-10" />}>
          <div className="relative z-10">
            <RelicCore3D size={88} />
          </div>
        </Suspense>
      </div>

      <h1 className="text-2xl sm:text-3xl font-semibold text-white tracking-tight mb-2">
        ¿Por dónde empezamos?
      </h1>
      <p className="text-xs sm:text-sm text-gray-400 max-w-md mx-auto leading-relaxed font-mono">
        Agente local autónomo para análisis de seguridad, diagnóstico y auditoría sin telemetría externa.
      </p>

      {/* Empty States Guiados cuando no hay modelos o el motor C99 está caído */}
      {!hasInstalledModels && (
        <div className="mt-6 w-full bg-[#0b0d14] border border-cyber-red/50 rounded-xl p-4 space-y-3 text-left font-mono">
          <div className="text-xs font-bold text-white">No hay modelos .relic instalados</div>
          <p className="text-[11px] text-gray-400 font-sans">
            Descarga el modelo recomendado o abre el explorador de <code>models/</code> para convertir uno existente.
          </p>
          <div className="flex flex-wrap gap-2">
            {onQuickDownloadRecommended && (
              <button
                type="button"
                onClick={onQuickDownloadRecommended}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-cyber-red hover:bg-cyber-red-bright text-white text-xs font-bold cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>1. Descargar Qwen 2.5 1.5B recomendado</span>
              </button>
            )}
            {onOpenModelsHub && (
              <button
                type="button"
                onClick={onOpenModelsHub}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#141724] hover:bg-[#1d2133] border border-[#2b3044] text-gray-200 text-xs font-bold cursor-pointer"
              >
                <FolderOpen className="w-3.5 h-3.5 text-cyber-red" />
                <span>Abrir explorador de models/</span>
              </button>
            )}
          </div>
        </div>
      )}

      {hasInstalledModels && !engineOnline && onRetryEngine && (
        <div className="mt-5 flex items-center gap-3 px-4 py-2.5 rounded-xl bg-[#0b0d14] border border-[#2b3044] text-xs font-mono">
          <span className="text-gray-400">Motor C99 (:8080) en espera</span>
          <button
            type="button"
            onClick={onRetryEngine}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-cyber-red/20 hover:bg-cyber-red border border-cyber-red text-white font-bold cursor-pointer"
          >
            <RefreshCw className="w-3 h-3" />
            <span>Reintentar conexión con motor C99</span>
          </button>
        </div>
      )}
    </div>
  );
};

export default QuickActionTiles;
