/**
 * Simple Domain — Pantalla de Bienvenida RELIC (estado vacío guiado)
 * Mantiene compatibilidad visual y muestra acciones de arranque claras.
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
    icon: <Code2 className="w-4 h-4 text-cyber-red" />,
    prompt:
      'Crea una función en Python llamada `is_palindrome(text: str) -> bool` que ignore mayúsculas y espacios. Incluye 3 casos de prueba y ejecútalos para verificar el resultado. Muestra la salida de la verificación.',
  },
  {
    title: 'Análisis local en sandbox',
    icon: <FolderSearch className="w-4 h-4 text-cyber-red" />,
    prompt:
      'Analiza en sandbox los archivos del directorio de trabajo actual: enumera los archivos relevantes, identifica el propósito del proyecto y señala 2 riesgos o mejoras concretas con evidencia (ruta/archivo).',
  },
  {
    title: 'Consulta de red / diagnóstico',
    icon: <Wifi className="w-4 h-4 text-cyber-red" />,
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
        Elige un modelo recomendado, cárgalo y prueba un caso guiado local verificable.
      </p>

      {!hasInstalledModels && (
        <div className="mt-6 w-full bg-[#0b0d14] border border-cyber-red/50 rounded-xl p-4 space-y-3 text-left font-mono">
          <div className="text-xs font-bold text-white">No hay modelos .relic instalados</div>
          <p className="text-[11px] text-gray-400 font-sans">
            Descarga el modelo recomendado o abre el hub de modelos para instalar uno existente.
          </p>
          <div className="flex flex-wrap gap-2">
            {onQuickDownloadRecommended && (
              <button
                type="button"
                onClick={onQuickDownloadRecommended}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-cyber-red hover:bg-cyber-red-bright text-white text-xs font-bold cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Descargar Qwen 2.5 1.5B (recomendado)</span>
              </button>
            )}
            {onOpenModelsHub && (
              <button
                type="button"
                onClick={onOpenModelsHub}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#141724] hover:bg-[#1d2133] border border-[#2b3044] text-gray-200 text-xs font-bold cursor-pointer"
              >
                <FolderOpen className="w-3.5 h-3.5 text-cyber-red" />
                <span>Abrir hub de modelos</span>
              </button>
            )}
          </div>
        </div>
      )}

      {hasInstalledModels && !engineOnline && onRetryEngine && (
        <div className="mt-5 flex items-center gap-3 px-4 py-2.5 rounded-xl bg-[#0b0d14] border border-[#2b3044] text-xs font-mono">
          <span className="text-gray-400">Motor local en espera</span>
          <button
            type="button"
            onClick={onRetryEngine}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-cyber-red/20 hover:bg-cyber-red border border-cyber-red text-white font-bold cursor-pointer"
          >
            <RefreshCw className="w-3 h-3" />
            <span>Reintentar conexión</span>
          </button>
        </div>
      )}

      {onSendMessage && (
        <div className="mt-6 w-full grid grid-cols-1 gap-2 text-left">
          {GUIDED.map((g) => (
            <button
              key={g.title}
              type="button"
              onClick={() => onSendMessage(g.prompt)}
              className="flex items-center gap-2 px-3 py-2.5 rounded-lg bg-[#0b0d14] border border-[#232736] hover:border-cyber-red/50 text-xs text-gray-200 cursor-pointer"
            >
              {g.icon}
              <span className="font-medium">{g.title}</span>
              <span className="ml-auto text-[10px] text-gray-500 font-mono">Probar</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

export default QuickActionTiles;
