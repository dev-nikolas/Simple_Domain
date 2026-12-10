/**
 * Simple Domain — Explorador Interactivo de Carpetas y Archivos en models/
 * Permite navegar por descargas/clones manuales, analizar en O(1) y convertir a .relic.
 */

import React, { useState, useEffect, useCallback } from 'react';
import { Folder, FolderOpen, FileCode2, RefreshCw, ChevronRight, HardDrive, RotateCcw } from 'lucide-react';
import { buildApiUrl } from '../../../config/endpoints';
import { getStoredToken } from '../../../services/controlPlaneAuth';
import { RelicFileExplorerModal } from '../../../components/fs/RelicFileExplorerModal';
import { AnalysisResult, ModelAnalysisCard } from './ModelAnalysisCard';

interface BrowseItem {
  name: string;
  relativePath: string;
  isDirectory: boolean;
  isRelic?: boolean;
  isActive?: boolean;
  sizeBytes: number;
  sizeMB: number;
}

interface BrowseResult {
  currentPath: string;
  totalEntries: number;
  truncated: boolean;
  maxEntries: number;
  items: BrowseItem[];
}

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
  const [currentPath, setCurrentPath] = useState<string>('');
  const [customRoot, setCustomRoot] = useState<string>('');
  const [isExplorerOpen, setIsExplorerOpen] = useState<boolean>(false);
  const [browseData, setBrowseData] = useState<BrowseResult | null>(null);
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);

  const loadDir = useCallback(async (relPath: string, rootOverride?: string) => {
    const activeRoot = rootOverride !== undefined ? rootOverride : customRoot;
    setIsLoading(true);
    setAnalysis(null);
    try {
      const qs = new URLSearchParams({ path: relPath });
      if (activeRoot) qs.set('root', activeRoot);
      const doFetch = async () => {
        const token = getStoredToken();
        return fetch(buildApiUrl(`/v1/models/browse?${qs.toString()}`), {
          headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        });
      };
      let res = await doFetch();
      if (res.status === 401 || res.status === 503) {
        await new Promise((r) => setTimeout(r, 500));
        res = await doFetch();
      }
      const data = await res.json();
      if (res.ok) {
        setBrowseData(data);
        setCurrentPath(data.currentPath || '');
      }
    } catch (err) {
      console.warn('[ModelFilesBrowser] Error listando:', err);
    } finally {
      setIsLoading(false);
    }
  }, [customRoot]);

  useEffect(() => { loadDir(''); }, [loadDir]);

  const handleSelectRootPath = (selectedPath: string) => {
    setCustomRoot(selectedPath);
    void loadDir('', selectedPath);
  };

  const handleResetRoot = () => {
    setCustomRoot('');
    void loadDir('', '');
  };

  const analyzeTarget = async (targetRelPath: string) => {
    setIsLoading(true);
    try {
      const token = getStoredToken();
      const res = await fetch(buildApiUrl('/v1/models/analyze'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ targetPath: targetRelPath, ...(customRoot ? { rootDir: customRoot } : {}) }),
      });
      setAnalysis((await res.json()) as AnalysisResult);
    } catch (err) {
      setAnalysis({
        ok: false,
        error: {
          code: 'ERR_NETWORK',
          title: 'No se pudo conectar con el Gateway',
          explanation: 'Verifica que el servicio :3000 esté en línea.',
          recoveryAction: { type: 'open_browser', label: 'Reintentar' },
          technicalDetails: err instanceof Error ? err.message : String(err),
        },
      });
    } finally {
      setIsLoading(false);
    }
  };

  const parts = currentPath ? currentPath.split('/').filter(Boolean) : [];

  return (
    <section aria-labelledby="files-browser-heading" className="bg-surface border border-white/10 rounded-2xl p-5 space-y-4 font-sans transition-all duration-200">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 id="files-browser-heading" className="text-base sm:text-lg font-semibold text-white tracking-tight flex items-center gap-2">
            <HardDrive className="w-4 h-4 text-accent-soft" />
            <span>Explorador de Modelos Locales</span>
          </h2>
          <p className="text-xs text-gray-400 mt-0.5">
            Selecciona una carpeta de tu computador para revisar y agregar modelos de IA locales.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setIsExplorerOpen(true)}
            disabled={isLoading}
            className="px-4 py-2 rounded-full bg-accent-muted hover:bg-accent text-white text-xs font-medium inline-flex items-center gap-1.5 transition-all duration-200 cursor-pointer disabled:opacity-50"
          >
            <FolderOpen className="w-3.5 h-3.5" />
            <span>Seleccionar carpeta…</span>
          </button>
          {customRoot && (
            <button
              type="button"
              onClick={handleResetRoot}
              title="Volver a la carpeta por defecto models/"
              className="px-3.5 py-2 rounded-full bg-surface-elevated hover:bg-surface-hover border border-white/10 text-xs font-mono text-gray-200 inline-flex items-center gap-1 transition-all duration-200 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>models/</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => loadDir(currentPath)}
            disabled={isLoading}
            className="px-4 py-2 rounded-full bg-surface-elevated hover:bg-surface-hover border border-white/10 text-xs text-gray-200 font-medium inline-flex items-center gap-1.5 transition-all duration-200 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-accent-soft' : ''}`} />
            <span>Actualizar</span>
          </button>
        </div>
      </div>

      <nav aria-label="Ruta actual" className="flex flex-wrap items-center gap-1 text-xs font-mono bg-canvas border border-white/10 rounded-xl px-3.5 py-2.5">
        <button type="button" onClick={() => loadDir('')} className="text-accent-soft hover:underline font-semibold cursor-pointer">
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
          <button type="button" onClick={() => analyzeTarget(currentPath)} className="ml-auto px-3 py-1 rounded-full bg-accent-muted hover:bg-accent text-white font-sans text-[11px] font-medium transition-all duration-200 cursor-pointer">
            Analizar esta carpeta
          </button>
        )}
      </nav>

      {browseData && (
        <div className="border border-white/10 rounded-xl divide-y divide-white/5 max-h-60 overflow-y-auto bg-canvas">
          {browseData.items.length === 0 ? (
            <div className="p-4 text-center text-xs text-gray-400">Carpeta vacía.</div>
          ) : (
            browseData.items.map((item) => (
              <div key={item.relativePath} className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 sm:gap-2 hover:bg-surface-raised text-xs transition-colors">
                <button
                  type="button"
                  onClick={() => (item.isDirectory ? loadDir(item.relativePath) : analyzeTarget(item.relativePath))}
                  className="flex items-center gap-2 min-w-0 text-left text-gray-200 hover:text-white cursor-pointer flex-1 font-mono"
                >
                  {item.isDirectory ? <Folder className="w-4 h-4 text-accent-soft shrink-0" /> : <FileCode2 className="w-4 h-4 text-gray-400 shrink-0" />}
                  <span className="truncate">{item.name}</span>
                </button>
                <div className="flex items-center justify-end gap-1.5 sm:gap-2 shrink-0 pl-6 sm:pl-0">
                  {item.isActive && <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-[10px] font-medium">Activo</span>}
                  {item.isRelic && !item.isActive && onActivateModel && (
                    <button type="button" disabled={isBusy} onClick={() => onActivateModel(item.relativePath)} className="px-3 py-1 rounded-full bg-accent-muted hover:bg-accent text-[11px] text-white font-medium transition-all duration-200 cursor-pointer active:scale-95">Montar</button>
                  )}
                  {!item.isDirectory && <span className="text-[11px] font-mono text-gray-400">{item.sizeMB} MB</span>}
                  {(item.isDirectory || /\.(gguf|safetensors|relic)$/i.test(item.name)) && (
                    <button type="button" onClick={() => analyzeTarget(item.relativePath)} className="px-3 py-1 rounded-full bg-surface-elevated hover:bg-surface-hover border border-white/10 text-[11px] text-gray-200 hover:text-white font-medium transition-all duration-200 cursor-pointer active:scale-95">Analizar</button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {browseData?.truncated && (
        <p className="text-[11px] text-gray-400">Mostrando las primeras {browseData.maxEntries} entradas de {browseData.totalEntries} (priorizando subcarpetas y pesos).</p>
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
