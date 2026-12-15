/**
 * Simple Domain — Explorador Interactivo de Carpetas y Archivos en models/
 * Permite navegar por descargas/clones manuales, analizar en O(1) y convertir a .relic.
 */

import React from 'react';
import { FolderOpen, RefreshCw, ChevronRight, HardDrive, RotateCcw } from 'lucide-react';
import { RelicFileExplorerModal } from '../../../components/fs/RelicFileExplorerModal';
import { ModelAnalysisCard } from './ModelAnalysisCard';
import { ModelFilesBrowserList } from './ModelFilesBrowserList';
import { useModelFilesBrowser } from '../../../hooks/useModelFilesBrowser';

interface ModelFilesBrowserProps {
  isBusy: boolean;
  onConvertTarget: (targetPath: string, quant: 'q4_0_4x4' | 'int8_row', fwht: boolean) => void;
  onActivateModel?: (modelId: string) => void;
  onJumpToRecommended?: () => void;
}

export const ModelFilesBrowser: React.FC<ModelFilesBrowserProps> = ({
  isBusy,
  onConvertTarget,
  onActivateModel,
  onJumpToRecommended,
}) => {
  const {
    currentPath, customRoot, isExplorerOpen, setIsExplorerOpen, browseData, analysis, isLoading,
    loadDir, handleSelectRootPath, handleResetRoot, analyzeTarget,
  } = useModelFilesBrowser();
  const parts = currentPath ? currentPath.split('/').filter(Boolean) : [];

  return (
    <section aria-labelledby="files-browser-heading" className="bg-surface border border-white/10 rounded-2xl p-5 space-y-4 font-sans transition-all duration-200">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 id="files-browser-heading" className="text-base sm:text-lg font-semibold text-white tracking-tight flex items-center gap-2">
            <HardDrive className="w-4 h-4 text-relic-muted" />
            <span>Carpetas del servidor</span>
          </h2>
          <p className="text-xs text-gray-400 mt-0.5">Explora carpetas del servidor para analizar modelos locales y convertirlos a .relic.</p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => setIsExplorerOpen(true)} disabled={isLoading} className="px-4 py-2 rounded-full bg-relic-accent hover:bg-relic-accent-hover text-relic-accent-fg text-xs font-medium inline-flex items-center gap-1.5 transition-all duration-200 cursor-pointer disabled:opacity-50">
            <FolderOpen className="w-3.5 h-3.5" />
            <span>Seleccionar carpeta…</span>
          </button>
          {customRoot && (
            <button type="button" onClick={handleResetRoot} title="Volver a la carpeta por defecto models/" className="px-3.5 py-2 rounded-full bg-surface-elevated hover:bg-surface-hover border border-white/10 text-xs font-mono text-gray-200 inline-flex items-center gap-1 transition-all duration-200 cursor-pointer">
              <RotateCcw className="w-3.5 h-3.5" />
              <span>models/</span>
            </button>
          )}
          <button type="button" onClick={() => loadDir(currentPath)} disabled={isLoading} className="px-4 py-2 rounded-full bg-surface-elevated hover:bg-surface-hover border border-white/10 text-xs text-gray-200 font-medium inline-flex items-center gap-1.5 transition-all duration-200 cursor-pointer">
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-relic-muted' : ''}`} />
            <span>Actualizar</span>
          </button>
        </div>
      </div>

      <nav aria-label="Ruta actual" className="flex flex-wrap items-center gap-1 text-xs font-mono bg-canvas border border-white/10 rounded-xl px-3.5 py-2.5">
        <button type="button" onClick={() => loadDir('')} className="text-relic-muted hover:underline font-semibold cursor-pointer">
          {customRoot || 'models'}
        </button>
        {parts.map((p, idx) => {
          const sub = parts.slice(0, idx + 1).join('/');
          return (
            <React.Fragment key={sub}>
              <ChevronRight className="w-3.5 h-3.5 text-gray-500" />
              <button type="button" onClick={() => loadDir(sub)} className="text-gray-200 hover:text-white hover:underline cursor-pointer">{p}</button>
            </React.Fragment>
          );
        })}
        {currentPath && (
          <button type="button" onClick={() => analyzeTarget(currentPath)} className="ml-auto px-3 py-1 rounded-full bg-relic-accent hover:bg-relic-accent-hover text-relic-accent-fg font-sans text-xs font-medium transition-all duration-200 cursor-pointer">
            Analizar esta carpeta
          </button>
        )}
      </nav>

      {browseData && (
        <ModelFilesBrowserList
          items={browseData.items}
          isBusy={isBusy}
          onNavigate={(relPath) => void loadDir(relPath)}
          onAnalyze={(relPath) => void analyzeTarget(relPath)}
          onActivateModel={onActivateModel}
        />
      )}
      {browseData?.truncated && (
        <p className="text-xs text-gray-400">Mostrando las primeras {browseData.maxEntries} entradas de {browseData.totalEntries} (priorizando subcarpetas y pesos).</p>
      )}
      {analysis && (
        <ModelAnalysisCard analysis={analysis} isBusy={isBusy} onConvertTarget={onConvertTarget} onOpenRoot={() => loadDir('')} onJumpToRecommended={onJumpToRecommended} />
      )}
      <RelicFileExplorerModal
        isOpen={isExplorerOpen}
        onClose={() => setIsExplorerOpen(false)}
        onSelectPath={handleSelectRootPath}
        initialPath={customRoot || undefined}
        title="Seleccionar carpeta de modelos"
      />
    </section>
  );
};

export default ModelFilesBrowser;
