/**
 * Simple Domain — Explorador Interactivo de Carpetas y Archivos en models/
 * Permite navegar por descargas/clones manuales, analizar en O(1) y convertir a .relic.
 */

import React, { useState, useEffect, useCallback } from 'react';
import { Folder, FileCode2, Cpu, RefreshCw, ChevronRight, HardDrive } from 'lucide-react';
import { buildApiUrl } from '../../config/endpoints';
import { ActionableErrorCard, ActionableErrorPayload } from './ActionableErrorCard';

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

interface AnalysisResult {
  ok: boolean;
  classification?: string;
  targetPath?: string;
  shardsCount?: number;
  totalBytes?: number;
  estimatedRelicBytes?: number;
  archMeta?: { modelType: string; hiddenSize: number; numLayers: number; vocabSize: number } | null;
  warnings?: string[];
  error?: ActionableErrorPayload;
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
  const [browseData, setBrowseData] = useState<BrowseResult | null>(null);
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [quant, setQuant] = useState<'q4_0_4x4' | 'int8_row'>('q4_0_4x4');

  const loadDir = useCallback(async (relPath: string) => {
    setIsLoading(true);
    setAnalysis(null);
    try {
      const res = await fetch(buildApiUrl(`/v1/models/browse?path=${encodeURIComponent(relPath)}`));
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
  }, []);

  useEffect(() => {
    loadDir('');
  }, [loadDir]);

  const analyzeTarget = async (targetRelPath: string) => {
    setIsLoading(true);
    try {
      const res = await fetch(buildApiUrl('/v1/models/analyze'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetPath: targetRelPath }),
      });
      const data = (await res.json()) as AnalysisResult;
      setAnalysis(data);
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
    <section
      aria-labelledby="files-browser-heading"
      className="bg-[#0b0d14] border border-[#232738] rounded-xl p-4 sm:p-5 space-y-4 font-mono"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 id="files-browser-heading" className="font-tech text-base sm:text-lg font-bold text-white uppercase tracking-wider flex items-center gap-2">
            <HardDrive className="w-4 h-4 text-cyber-red" />
            <span>Explorador de Archivos en models/</span>
          </h2>
          <p className="text-xs text-gray-400">
            Navega por tus carpetas clonadas o descargas manuales y analízalas en O(1) antes de convertir a <code>.relic</code>.
          </p>
        </div>

        <button
          type="button"
          onClick={() => loadDir(currentPath)}
          disabled={isLoading}
          className="px-3 py-1.5 rounded-lg bg-[#121521] hover:bg-[#1a1e2e] border border-[#2b3044] text-xs text-gray-200 inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-cyber-red' : ''}`} />
          <span>Actualizar</span>
        </button>
      </div>

      {/* Breadcrumb */}
      <nav aria-label="Ruta actual" className="flex flex-wrap items-center gap-1 text-xs bg-[#07080d] border border-[#1f2436] rounded-lg px-3 py-2">
        <button
          type="button"
          onClick={() => loadDir('')}
          className="text-cyber-red hover:underline font-bold cursor-pointer"
        >
          models
        </button>
        {parts.map((p, idx) => {
          const sub = parts.slice(0, idx + 1).join('/');
          return (
            <React.Fragment key={sub}>
              <ChevronRight className="w-3.5 h-3.5 text-gray-500" />
              <button
                type="button"
                onClick={() => loadDir(sub)}
                className="text-gray-200 hover:text-white hover:underline cursor-pointer"
              >
                {p}
              </button>
            </React.Fragment>
          );
        })}
        {currentPath && (
          <button
            type="button"
            onClick={() => analyzeTarget(currentPath)}
            className="ml-auto px-2.5 py-1 rounded bg-cyber-red/20 hover:bg-cyber-red border border-cyber-red text-white text-[11px] font-bold cursor-pointer"
          >
            Analizar esta carpeta
          </button>
        )}
      </nav>

      {/* Listado */}
      {browseData && (
        <div className="border border-[#1f2436] rounded-lg divide-y divide-[#181c2b] max-h-60 overflow-y-auto bg-[#08090f]">
          {browseData.items.length === 0 ? (
            <div className="p-4 text-center text-xs text-gray-400">Carpeta vacía.</div>
          ) : (
            browseData.items.map((item) => (
              <div
                key={item.relativePath}
                className="px-3 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 sm:gap-2 hover:bg-white/5 text-xs"
              >
                <button
                  type="button"
                  onClick={() => (item.isDirectory ? loadDir(item.relativePath) : analyzeTarget(item.relativePath))}
                  className="flex items-center gap-2 min-w-0 text-left text-gray-200 hover:text-white cursor-pointer flex-1"
                >
                  {item.isDirectory ? (
                    <Folder className="w-4 h-4 text-cyber-red shrink-0" />
                  ) : (
                    <FileCode2 className="w-4 h-4 text-gray-400 shrink-0" />
                  )}
                  <span className="truncate">{item.name}</span>
                </button>
                <div className="flex items-center justify-end gap-1.5 sm:gap-2 shrink-0 pl-6 sm:pl-0">
                  {item.isActive && (
                    <span className="px-1.5 py-0.5 rounded bg-emerald-950/60 border border-emerald-500/50 text-emerald-300 text-[10px] font-bold">
                      ACTIVO
                    </span>
                  )}
                  {item.isRelic && !item.isActive && onActivateModel && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => onActivateModel(item.relativePath)}
                      className="px-2.5 py-1 rounded bg-cyber-red/20 hover:bg-cyber-red border border-cyber-red text-[11px] text-white font-bold cursor-pointer active:scale-95"
                    >
                      Montar
                    </button>
                  )}
                  {!item.isDirectory && <span className="text-[10px] sm:text-[11px] text-gray-400">{item.sizeMB} MB</span>}
                  {(item.isDirectory || /\.(gguf|safetensors|relic)$/i.test(item.name)) && (
                    <button
                      type="button"
                      onClick={() => analyzeTarget(item.relativePath)}
                      className="px-2.5 py-1 rounded bg-[#141724] hover:bg-cyber-red border border-[#2a2f45] text-[11px] text-gray-200 hover:text-white cursor-pointer active:scale-95"
                    >
                      Analizar
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {browseData?.truncated && (
        <p className="text-[11px] text-gray-400">
          Mostrando las primeras {browseData.maxEntries} entradas de {browseData.totalEntries} (priorizando subcarpetas y pesos).
        </p>
      )}

      {/* Resultado del análisis O(1) */}
      {analysis && !analysis.ok && analysis.error && (
        <ActionableErrorCard
          error={analysis.error}
          onRecoveryAction={(act) => {
            if (act.type === 'open_browser') loadDir('');
            else if (act.type === 'download_hf') onJumpToRecommended?.();
          }}
        />
      )}

      {analysis && analysis.ok && (
        <div className="bg-[#111420] border border-cyber-red/50 rounded-xl p-4 space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="text-[10px] uppercase text-cyber-red font-bold">{analysis.classification}</span>
              <h3 className="text-sm font-bold text-white">{analysis.targetPath}</h3>
            </div>
            <span className="text-gray-300">
              {analysis.shardsCount} archivo(s) · {((analysis.totalBytes || 0) / 1024 ** 3).toFixed(2)} GB
            </span>
          </div>

          {analysis.archMeta && (
            <p className="text-gray-400">
              arch={analysis.archMeta.modelType} · d_model={analysis.archMeta.hiddenSize} · capas=
              {analysis.archMeta.numLayers} · vocab={analysis.archMeta.vocabSize}
            </p>
          )}

          {analysis.warnings && analysis.warnings.length > 0 && (
            <p className="text-gray-300 bg-black/30 p-2 rounded border border-[#2b3044]">
              {analysis.warnings[0]}
            </p>
          )}

          {analysis.classification !== 'RELIC_BINARY' && analysis.targetPath && (
            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <select
                value={quant}
                onChange={(e) => setQuant(e.target.value as 'q4_0_4x4' | 'int8_row')}
                className="bg-[#0b0d14] border border-[#2d334a] rounded-lg px-2.5 py-1.5 text-xs text-gray-200"
              >
                <option value="q4_0_4x4">Q4_0_4X4 + FWHT (Compacto SIMD)</option>
                <option value="int8_row">INT8_ROW (Máxima Precisión)</option>
              </select>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => onConvertTarget(analysis.targetPath!, quant, quant === 'q4_0_4x4')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-cyber-red hover:bg-cyber-red-bright disabled:opacity-50 text-white font-bold cursor-pointer"
              >
                <Cpu className="w-3.5 h-3.5" />
                <span>Convertir a .relic</span>
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
};

export default ModelFilesBrowser;
