/**
 * Simple Domain — Grid de Modelos Recomendados de Qwen (Basado en Benchmarks Auditados)
 */

import React from 'react';
import { Award, CheckCircle2, Circle, Cpu, Download, Play, RotateCcw, X } from 'lucide-react';
import { ModelJobSnapshot, RecommendedModelItem } from '../../../types/models';

interface RecommendedModelsGridProps {
  items: RecommendedModelItem[];
  isBusy: boolean;
  activeModelId?: string | null;
  activeJob?: ModelJobSnapshot | null;
  onCancelJob?: () => void;
  onDownload: (repoId: string) => void;
  onQuickConvert: (item: RecommendedModelItem, autoWarmup?: boolean) => void;
  onActivateModel?: (modelId: string) => void;
}

export const RecommendedModelsGrid: React.FC<RecommendedModelsGridProps> = ({
  items,
  isBusy,
  activeModelId = null,
  activeJob = null,
  onCancelJob,
  onDownload,
  onQuickConvert,
  onActivateModel,
}) => {
  return (
    <section aria-labelledby="recommended-heading" className="space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h2
            id="recommended-heading"
            className="font-tech text-base sm:text-lg font-bold text-white uppercase tracking-wider flex items-center gap-2"
          >
            <Award className="w-4 h-4 text-cyber-red" />
            <span>Modelos Base Verificados</span>
          </h2>
          <p className="text-xs text-gray-400">
            Arquitecturas nativas verificadas para inferencia local y cuantización de alta fidelidad.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {items.map((rec) => {
          const isInstalled = rec.installState === 'installed';
          const isReadyToConvert = rec.installState === 'staging_ready';
          const isPartial = rec.installState === 'staging_partial';
          const isThisJob =
            activeJob?.status === 'running' &&
            (activeJob.meta?.stagingId?.toLowerCase() === rec.slug.toLowerCase() ||
              activeJob.meta?.source?.toLowerCase() === rec.repoId.toLowerCase());

          return (
            <article
              key={rec.id}
              className="bg-[#0b0d14] border border-[#232738] hover:border-cyber-red/50 rounded-xl p-4 flex flex-col justify-between gap-3 transition-colors"
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[10px] font-mono uppercase tracking-wider text-cyber-red font-bold">
                      {rec.geminiTier}
                    </span>
                    <h3 className="text-sm sm:text-base font-bold text-white">{rec.displayName}</h3>
                    <p className="text-[11px] font-mono text-gray-400 select-text">{rec.repoId}</p>
                  </div>
                  <div className="flex flex-col items-end gap-1 shrink-0">
                    <span className="px-2 py-0.5 rounded bg-cyber-red/15 border border-cyber-red/40 text-cyber-red text-[10px] font-mono font-bold">
                      {rec.badge}
                    </span>
                    {rec.fitLabel && (
                      <span
                        title={rec.fitReason || ''}
                        className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold border ${
                          rec.fitStatus === 'optimal'
                            ? 'bg-emerald-950/60 text-emerald-300 border-emerald-500/40'
                            : rec.fitStatus === 'tight'
                            ? 'bg-amber-950/60 text-amber-300 border-amber-500/40'
                            : 'bg-red-950/60 text-red-300 border-red-500/40'
                        }`}
                      >
                        {rec.fitLabel}
                      </span>
                    )}
                  </div>
                </div>

                <p className="text-xs text-gray-300 leading-relaxed font-sans">{rec.description}</p>
                {rec.fitReason && (
                  <p className="text-[11px] font-mono text-gray-400">{rec.fitReason}</p>
                )}

                <div className="bg-[#111420] border border-[#1f2436] rounded-lg p-2.5 space-y-1 text-[11px] font-mono">
                  <div className="text-gray-100 font-semibold">{rec.benchmarkSummary}</div>
                  <div className="text-gray-400">{rec.latencyNote}</div>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-2 border-t border-[#1b1f30]">
                <div className="text-[11px] font-mono text-gray-400">
                  <span>.relic: ~{(rec.estimatedRelicSizeMB / 1024).toFixed(2)} GB</span>
                  <span className="mx-1.5">·</span>
                  <span className="text-gray-300 uppercase">{rec.recommendedQuant}</span>
                </div>

                {isThisJob && activeJob ? (
                  <div className="w-full sm:w-64 space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] font-mono text-gray-200">
                      <span className="truncate">
                        {activeJob.type === 'download' ? 'Descargando' : 'Convirtiendo'} · {activeJob.pct}%
                        {activeJob.speedMBps > 0 ? ` · ${activeJob.speedMBps.toFixed(1)} MB/s` : ''}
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
                ) : isInstalled ? (
                  activeModelId && (activeModelId.toLowerCase().includes(rec.slug.toLowerCase()) || activeModelId.toLowerCase().includes(rec.id.toLowerCase())) ? (
                    <span className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-950/60 border border-emerald-500/50 text-emerald-300 text-xs font-mono font-bold w-full sm:w-auto">
                      <Circle className="w-2.5 h-2.5 fill-emerald-400 text-emerald-400 animate-pulse" />
                      <span>ACTIVO EN CHAT</span>
                    </span>
                  ) : onActivateModel ? (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => onActivateModel(rec.slug)}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#161926] hover:bg-cyber-red border border-[#2d334a] hover:border-cyber-red disabled:opacity-50 text-gray-100 hover:text-white text-xs font-mono font-bold transition-colors cursor-pointer w-full sm:w-auto"
                      title="Activar este modelo para usarlo en el chat"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>Activar Modelo</span>
                    </button>
                  ) : (
                    <span className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#12141e] border border-[#2d334a] text-gray-200 text-xs font-mono font-bold w-full sm:w-auto">
                      <CheckCircle2 className="w-3.5 h-3.5 text-cyber-red" />
                      <span>Instalado</span>
                    </span>
                  )
                ) : isReadyToConvert ? (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => onQuickConvert(rec, true)}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-cyber-red hover:bg-cyber-red-bright disabled:opacity-50 text-white text-xs font-mono font-bold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white active:scale-95 w-full sm:w-auto"
                  >
                    <Cpu className="w-3.5 h-3.5" />
                    <span>Convertir (+ Warmup)</span>
                  </button>
                ) : isPartial ? (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => onDownload(rec.repoId)}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-cyber-red/20 hover:bg-cyber-red border border-cyber-red disabled:opacity-50 text-white text-xs font-mono font-bold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white active:scale-95 w-full sm:w-auto"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reanudar</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => onDownload(rec.repoId)}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#161926] hover:bg-cyber-red border border-[#2d334a] hover:border-cyber-red disabled:opacity-50 text-gray-100 hover:text-white text-xs font-mono font-bold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyber-red active:scale-95 w-full sm:w-auto"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Descargar</span>
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
};

export default RecommendedModelsGrid;
