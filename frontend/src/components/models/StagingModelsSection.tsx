/**
 * Simple Domain — Bandeja Paso 2: Modelos Descargados en models/staging/ Listos para Conversión
 */

import React, { useState } from 'react';
import { Cpu, FolderGit2, RotateCcw, Trash2, X } from 'lucide-react';
import { ModelJobSnapshot, StagingModelItem } from '../../types/models';

interface StagingModelsSectionProps {
  staging: StagingModelItem[];
  isBusy: boolean;
  activeJob?: ModelJobSnapshot | null;
  onCancelJob?: () => void;
  onConvert: (params: {
    stagingId: string;
    quant: 'q4_0_4x4' | 'int8_row';
    fwht: boolean;
    removeStagingAfter: boolean;
    autoWarmup?: boolean;
  }) => void;
  onResumeDownload: (source: string) => void;
  onDeleteStaging: (stagingId: string) => void;
}

export const StagingModelsSection: React.FC<StagingModelsSectionProps> = ({
  staging,
  isBusy,
  activeJob = null,
  onCancelJob,
  onConvert,
  onResumeDownload,
  onDeleteStaging,
}) => {
  const [quantBySlug, setQuantBySlug] = useState<Record<string, 'q4_0_4x4' | 'int8_row'>>({});
  const [cleanBySlug, setCleanBySlug] = useState<Record<string, boolean>>({});
  const [warmupBySlug, setWarmupBySlug] = useState<Record<string, boolean>>({});

  if (staging.length === 0) return null;

  return (
    <section
      aria-labelledby="staging-step2-heading"
      className="bg-[#0b0d14] border border-cyber-red/40 rounded-xl p-4 sm:p-5 space-y-3.5"
    >
      <div>
        <h2
          id="staging-step2-heading"
          className="font-tech text-base sm:text-lg font-bold text-white uppercase tracking-wider flex items-center gap-2"
        >
          <FolderGit2 className="w-4 h-4 text-cyber-red" />
          <span>Paso 2 · Bandeja de Conversión a .relic ({staging.length})</span>
        </h2>
        <p className="text-xs text-gray-400">
          Modelos descargados localmente en <code>models/staging/</code>. Configura la cuantización e inicia la conversión hacia <code>models/</code>.
        </p>
      </div>

      <div className="space-y-3">
        {staging.map((item) => {
          const selectedQuant = quantBySlug[item.stagingId] || 'q4_0_4x4';
          const removeAfter = cleanBySlug[item.stagingId] ?? true;
          const autoWarmup = warmupBySlug[item.stagingId] ?? true;
          const isReady = item.status === 'ready';
          const isThisJob =
            activeJob?.status === 'running' &&
            activeJob.meta?.stagingId?.toLowerCase() === item.stagingId.toLowerCase();

          return (
            <div
              key={item.stagingId}
              className="bg-[#111420] border border-[#252a3f] rounded-xl p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
            >
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold text-white truncate">{item.displayName}</span>
                  <span className="px-2 py-0.5 rounded bg-white/5 border border-white/10 text-[10px] font-mono uppercase text-gray-300">
                    {item.format}
                  </span>
                  <span className="text-[11px] font-mono text-gray-400">
                    {item.sizeMB} MB
                    {item.expectedSizeMB > item.sizeMB ? ` / ${item.expectedSizeMB} MB` : ''}
                  </span>
                </div>
                <p className={`text-xs ${isReady ? 'text-gray-200' : 'text-cyber-red'}`}>
                  {item.statusReason}
                </p>
                {item.archInfo && (
                  <p className="text-[11px] font-mono text-gray-400">
                    arch={item.archInfo.modelType} · d_model={item.archInfo.hiddenSize} · capas=
                    {item.archInfo.numLayers} · vocab={item.archInfo.vocabSize}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {isReady && item.format !== 'relic_binary' && (
                  <>
                    <label htmlFor={`quant-${item.stagingId}`} className="sr-only">
                      Tipo de cuantización
                    </label>
                    <select
                      id={`quant-${item.stagingId}`}
                      value={selectedQuant}
                      onChange={(e) =>
                        setQuantBySlug((prev) => ({
                          ...prev,
                          [item.stagingId]: e.target.value as 'q4_0_4x4' | 'int8_row',
                        }))
                      }
                      className="bg-[#0b0d14] border border-[#2d334a] rounded-lg px-2.5 py-1.5 text-xs font-mono text-gray-200 focus:outline-none focus:border-cyber-red"
                    >
                      <option value="q4_0_4x4">Q4_0_4X4 + FWHT (Compacto SIMD)</option>
                      <option value="int8_row">INT8_ROW (Máxima Precisión)</option>
                    </select>

                    <label className="inline-flex items-center gap-1.5 text-[11px] text-gray-300 cursor-pointer px-1">
                      <input
                        type="checkbox"
                        checked={removeAfter}
                        onChange={(e) =>
                          setCleanBySlug((prev) => ({
                            ...prev,
                            [item.stagingId]: e.target.checked,
                          }))
                        }
                        className="accent-red-600"
                      />
                      <span>Borrar crudos al terminar</span>
                    </label>

                    <label className="inline-flex items-center gap-1.5 text-[11px] text-gray-300 cursor-pointer px-1">
                      <input
                        type="checkbox"
                        checked={autoWarmup}
                        onChange={(e) =>
                          setWarmupBySlug((prev) => ({
                            ...prev,
                            [item.stagingId]: e.target.checked,
                          }))
                        }
                        className="accent-red-600"
                      />
                      <span>Warmup automático</span>
                    </label>
                  </>
                )}

                {isThisJob && activeJob ? (
                  <div className="w-56 space-y-1">
                    <div className="flex items-center justify-between text-[11px] font-mono text-gray-200">
                      <span className="truncate">
                        {activeJob.type === 'download' ? 'Descargando' : 'Convirtiendo'} · {activeJob.pct}%
                      </span>
                      {onCancelJob && (
                        <button
                          type="button"
                          onClick={onCancelJob}
                          className="ml-2 p-1 rounded bg-red-950/60 hover:bg-cyber-red text-red-200 hover:text-white cursor-pointer"
                          title="Cancelar"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                    <div className="w-full h-1.5 bg-[#1b1f30] rounded-full overflow-hidden">
                      <div
                        className="h-full bg-cyber-red transition-all duration-300"
                        style={{ width: `${Math.max(4, Math.min(100, activeJob.pct))}%` }}
                      />
                    </div>
                  </div>
                ) : isReady ? (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() =>
                      onConvert({
                        stagingId: item.stagingId,
                        quant: selectedQuant,
                        fwht: selectedQuant === 'q4_0_4x4',
                        removeStagingAfter: removeAfter,
                        autoWarmup,
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-cyber-red hover:bg-cyber-red-bright disabled:opacity-50 text-white text-xs font-mono font-bold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                  >
                    <Cpu className="w-3.5 h-3.5" />
                    <span>{autoWarmup ? 'Convertir (+ Warmup)' : 'Convertir'}</span>
                  </button>
                ) : (
                  item.resumable && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => onResumeDownload(item.sourceRepo)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-cyber-red/20 hover:bg-cyber-red border border-cyber-red disabled:opacity-50 text-white text-xs font-mono font-bold transition-colors cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reanudar Paso 1</span>
                    </button>
                  )
                )}

                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => onDeleteStaging(item.stagingId)}
                  aria-label={`Eliminar descarga temporal ${item.displayName}`}
                  title="Eliminar carpeta de staging"
                  className="p-2 rounded-lg bg-white/5 hover:bg-red-950/60 border border-[#2b3044] hover:border-cyber-red text-gray-400 hover:text-red-300 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};

export default StagingModelsSection;
