/**
 * Simple Domain — Pantalla de Bienvenida RELIC (estado vacío guiado)
 * Diseño Google Material 3 Dark con acentos carmesí suave y soporte móvil fluido.
 */

import React, { Suspense } from 'react';
import { Code2, Download, FolderOpen, FolderSearch, RefreshCw, Wifi } from 'lucide-react';

const RelicCore3D = React.lazy(() => import('../components/layout/RelicCore3D'));

interface QuickActionTilesProps {
  hasInstalledModels?: boolean;
  engineOnline?: boolean;
  onOpenModelsHub?: () => void;
  onQuickDownloadRecommended?: () => void;
  onRetryEngine?: () => void;
  onSendMessage?: (text: string) => void;
}

const GUIDED = [
  {
    title: 'Código verificable',
    icon: <Code2 className="w-4 h-4 text-[#e06c7a] shrink-0" />,
    prompt:
      'Crea una función en Python llamada `is_palindrome(text: str) -> bool` que ignore mayúsculas y espacios. Incluye 3 casos de prueba y ejecútalos para verificar el resultado. Muestra la salida de la verificación.',
  },
  {
    title: 'Análisis local en sandbox',
    icon: <FolderSearch className="w-4 h-4 text-[#e06c7a] shrink-0" />,
    prompt:
      'Analiza en sandbox los archivos del directorio de trabajo actual: enumera los archivos relevantes, identifica el propósito del proyecto y señala 2 riesgos o mejoras concretas con evidencia (ruta/archivo).',
  },
  {
    title: 'Consulta de red / diagnóstico',
    icon: <Wifi className="w-4 h-4 text-[#e06c7a] shrink-0" />,
    prompt:
      'Haz un diagnóstico de red básico: comprueba la resolución DNS y la conectividad hacia example.com (o un host equivalente). Reporta latencia/resultado y qué indica cada paso.',
  },
] as const;

export const QuickActionTiles: React.FC<QuickActionTilesProps> = ({
  hasInstalledModels = true,
  engineOnline = true,
  onOpenModelsHub,
  onQuickDownloadRecommended,
  onRetryEngine,
  onSendMessage,
}) => {
  return (
    <div className="flex-1 flex flex-col items-center justify-center px-3 sm:px-6 py-6 text-center w-full max-w-xl min-w-0 mx-auto select-none font-sans overflow-x-hidden">
      <div className="relative mb-5 flex items-center justify-center">
        <div className="absolute w-24 h-24 bg-[#9e2a3b]/20 rounded-full blur-2xl" />
        <Suspense fallback={<img src="/relic_logo.svg" alt="RELIC" className="w-20 h-20 relative z-10" />}>
          <div className="relative z-10">
            <RelicCore3D size={88} />
          </div>
        </Suspense>
      </div>

      <h1 className="text-2xl sm:text-3xl font-semibold text-white tracking-tight mb-2">
        ¿Por dónde empezamos?
      </h1>
      <p className="text-xs sm:text-sm text-gray-400 max-w-md mx-auto leading-relaxed">
        Elige un modelo recomendado, cárgalo y prueba un caso guiado local verificable.
      </p>

      {!hasInstalledModels && (
        <div className="mt-6 w-full rounded-2xl bg-[#14161c] border border-white/10 p-4 sm:p-5 space-y-3 text-left">
          <div className="text-sm font-semibold text-white">No hay modelos .relic instalados</div>
          <p className="text-xs text-gray-400 leading-relaxed">
            Descarga el modelo recomendado o abre el hub de modelos para instalar uno existente.
          </p>
          <div className="flex flex-col sm:flex-row flex-wrap gap-2">
            {onQuickDownloadRecommended && (
              <button
                type="button"
                onClick={onQuickDownloadRecommended}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 min-h-[44px] sm:min-h-[38px] rounded-full bg-[#9e2a3b] hover:bg-[#b83244] text-white text-xs font-medium transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 shrink-0" />
                <span>Descargar Qwen 2.5 1.5B (recomendado)</span>
              </button>
            )}
            {onOpenModelsHub && (
              <button
                type="button"
                onClick={onOpenModelsHub}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 min-h-[44px] sm:min-h-[38px] rounded-full bg-[#1a1d24] hover:bg-[#232732] border border-white/10 hover:border-white/20 text-gray-200 text-xs font-medium transition-colors cursor-pointer"
              >
                <FolderOpen className="w-3.5 h-3.5 text-[#e06c7a] shrink-0" />
                <span>Abrir hub de modelos</span>
              </button>
            )}
          </div>
        </div>
      )}

      {hasInstalledModels && !engineOnline && onRetryEngine && (
        <div className="mt-5 w-full flex flex-col sm:flex-row items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-[#14161c] border border-white/10 text-xs">
          <span className="text-gray-300">Motor local en espera</span>
          <button
            type="button"
            onClick={onRetryEngine}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-[44px] sm:min-h-[36px] rounded-full bg-[#9e2a3b] hover:bg-[#b83244] text-white font-medium transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5 shrink-0" />
            <span>Reintentar conexión</span>
          </button>
        </div>
      )}

      {onSendMessage && (
        <div className="mt-6 w-full grid grid-cols-1 gap-2.5 text-left">
          {GUIDED.map((g) => (
            <button
              key={g.title}
              type="button"
              onClick={() => onSendMessage(g.prompt)}
              className="flex items-center gap-3 px-4 py-3 min-h-[44px] rounded-2xl bg-[#14161c] border border-white/10 hover:bg-[#1a1d24] hover:border-white/20 text-xs text-gray-100 transition-colors cursor-pointer min-w-0"
            >
              {g.icon}
              <span className="font-medium truncate">{g.title}</span>
              <span className="ml-auto px-2.5 py-0.5 rounded-full bg-white/5 text-[11px] text-gray-400 shrink-0">
                Probar
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

export default QuickActionTiles;
