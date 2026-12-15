/**
 * Simple Domain — Bandeja Paso 2: Fuentes Descargadas en models/<slug>/source/ Listas para Conversión
 */

import React, { useState } from 'react';
import { Cpu, FolderGit2, RotateCcw, Trash2, X } from 'lucide-react';
import { ModelJobSnapshot, StagingModelItem } from '../../../types/models';
import { ModelFamilyLogo } from '../../../components/models/ModelFamilyLogo';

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
    <section aria-labelledby="staging-step2-heading" className="bg-surface border border-white/10 rounded-2xl p-5 space-y-4 font-sans transition-all duration-200">
      <div>
        <h2 id="staging-step2-heading" className="text-base sm:text-lg font-semibold text-white tracking-tight flex items-center gap-2">
          <FolderGit2 className="w-4 h-4 text-relic-muted" />
          <span>Paso 2 · Bandeja de Conversión a .relic <span className="font-mono text-gray-400">({staging.length})</span></span>
        </h2>
        <p className="text-xs text-gray-400 mt-0.5">
          Fuentes de modelos descargadas en <code className="font-mono text-gray-300">models/&lt;id&gt;/source/</code>. Configura la cuantización e inicia la conversión hacia <code className="font-mono text-gray-300">models/&lt;id&gt;/</code>.
        </p>
      </div>

      <div className="space-y-3">
        {staging.map((item) => {
          const selectedQuant = quantBySlug[item.stagingId] || 'q4_0_4x4';
          const removeAfter = cleanBySlug[item.stagingId] ?? true;
          const autoWarmup = warmupBySlug[item.stagingId] ?? true;
          const isReady = item.status === 'ready';
          const isThisJob = activeJob?.status === 'running' && activeJob.meta?.stagingId?.toLowerCase() === item.stagingId.toLowerCase();

          return (
            <div key={item.stagingId} className="bg-surface border border-white/10 hover:border-white/20 hover:bg-surface-raised rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3.5 transition-all duration-200">
              <div className="flex items-start gap-3 min-w-0">
                <ModelFamilyLogo modelIdOrName={`${item.stagingId} ${item.displayName}`} size={40} />
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-white truncate">{item.displayName}</span>
                    <span className="px-2 py-0.5 rounded-full bg-white/5 border border-white/10 text-xs font-mono uppercase text-gray-300">{item.format}</span>
                    <span className="text-xs font-mono text-gray-400">
                      {item.sizeMB} MB{item.expectedSizeMB > item.sizeMB ? ` / ${item.expectedSizeMB} MB` : ''}
                    </span>
                  </div>
                  <p className={`text-xs ${isReady ? 'text-gray-200' : 'text-danger-soft'}`}>{item.statusReason}</p>
                  {item.archInfo && (
                    <p className="text-xs font-mono text-gray-400">
                      arch={item.archInfo.modelType} · d_model={item.archInfo.hiddenSize} · capas={item.archInfo.numLayers} · vocab={item.archInfo.vocabSize}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {isReady && item.format !== 'relic_binary' && (
                  <>
                    <label htmlFor={`quant-${item.stagingId}`} className="sr-only">Tipo de cuantización</label>
                    <select
                      id={`quant-${item.stagingId}`}
                      value={selectedQuant}
                      onChange={(e) => setQuantBySlug((prev) => ({ ...prev, [item.stagingId]: e.target.value as 'q4_0_4x4' | 'int8_row' }))}
                      className="bg-canvas border border-white/10 rounded-xl px-3 py-1.5 text-xs font-mono text-gray-200 focus:outline-none focus:border-relic-accent"
                    >
                      <option value="q4_0_4x4">Q4_0_4X4 + FWHT (Compacto SIMD)</option>
                      <option value="int8_row">INT8_ROW (Máxima Precisión)</option>
                    </select>

                    <label className="inline-flex items-center gap-1.5 text-xs text-gray-300 cursor-pointer px-1">
                      <input type="checkbox" checked={removeAfter} onChange={(e) => setCleanBySlug((prev) => ({ ...prev, [item.stagingId]: e.target.checked }))} className="accent-accent" />
                      <span>Borrar crudos al terminar</span>
                    </label>

                    <label className="inline-flex items-center gap-1.5 text-xs text-gray-300 cursor-pointer px-1">
                      <input type="checkbox" checked={autoWarmup} onChange={(e) => setWarmupBySlug((prev) => ({ ...prev, [item.stagingId]: e.target.checked }))} className="accent-accent" />
                      <span>Warmup automático</span>
                    </label>
                  </>
                )}

                {isThisJob && activeJob ? (
                  <div className="w-56 space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-mono text-gray-200">
                      <span className="truncate">{activeJob.type === 'download' ? 'Descargando' : 'Convirtiendo'} · {activeJob.pct}%</span>
                      {onCancelJob && (
                        <button type="button" onClick={onCancelJob} className="ml-2 p-1 rounded-full bg-relic-danger-subtle hover:bg-relic-surface-hover text-danger-soft hover:text-white cursor-pointer" title="Cancelar">
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                    <div className="w-full h-1.5 bg-canvas rounded-full overflow-hidden border border-white/10">
                      <div className="h-full bg-relic-accent transition-all duration-300" style={{ width: `${Math.max(4, Math.min(100, activeJob.pct))}%` }} />
                    </div>
                  </div>
                ) : isReady ? (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => onConvert({ stagingId: item.stagingId, quant: selectedQuant, fwht: selectedQuant === 'q4_0_4x4', removeStagingAfter: removeAfter, autoWarmup })}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-relic-accent hover:bg-relic-accent-hover disabled:opacity-50 text-relic-accent-fg text-xs font-medium transition-all duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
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
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-relic-accent hover:bg-relic-accent-hover disabled:opacity-50 text-relic-accent-fg text-xs font-medium transition-all duration-200 cursor-pointer"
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
                  className="p-2 rounded-full bg-surface-elevated hover:bg-relic-danger-subtle border border-white/10 hover:border-relic-danger/40 text-gray-400 hover:text-danger-soft transition-all duration-200 cursor-pointer"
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
