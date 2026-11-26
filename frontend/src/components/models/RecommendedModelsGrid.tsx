/**
 * Simple Domain — Grid de Modelos Recomendados de Qwen (Basado en Benchmarks Auditados)
 */

import React from 'react';
import { Award, CheckCircle2, Cpu, Download, RotateCcw } from 'lucide-react';
import { RecommendedModelItem } from '../../types/models';

interface RecommendedModelsGridProps {
  items: RecommendedModelItem[];
  isBusy: boolean;
  onDownload: (repoId: string) => void;
  onQuickConvert: (item: RecommendedModelItem) => void;
}

export const RecommendedModelsGrid: React.FC<RecommendedModelsGridProps> = ({
  items,
  isBusy,
  onDownload,
  onQuickConvert,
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
                  <span className="px-2 py-0.5 rounded bg-cyber-red/15 border border-cyber-red/40 text-cyber-red text-[10px] font-mono font-bold shrink-0">
                    {rec.badge}
                  </span>
                </div>

                <p className="text-xs text-gray-300 leading-relaxed font-sans">{rec.description}</p>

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

                {isInstalled ? (
                  <span className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#12141e] border border-[#2d334a] text-gray-200 text-xs font-mono font-bold w-full sm:w-auto">
                    <CheckCircle2 className="w-3.5 h-3.5 text-cyber-red" />
                    <span>Instalado en models/</span>
                  </span>
                ) : isReadyToConvert ? (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => onQuickConvert(rec)}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-cyber-red hover:bg-cyber-red-bright disabled:opacity-50 text-white text-xs font-mono font-bold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white active:scale-95 w-full sm:w-auto"
                  >
                    <Cpu className="w-3.5 h-3.5" />
                    <span>Paso 2: Convertir a .relic</span>
                  </button>
                ) : isPartial ? (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => onDownload(rec.repoId)}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-cyber-red/20 hover:bg-cyber-red border border-cyber-red disabled:opacity-50 text-white text-xs font-mono font-bold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white active:scale-95 w-full sm:w-auto"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reanudar Descarga (.part)</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => onDownload(rec.repoId)}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#161926] hover:bg-cyber-red border border-[#2d334a] hover:border-cyber-red disabled:opacity-50 text-gray-100 hover:text-white text-xs font-mono font-bold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyber-red active:scale-95 w-full sm:w-auto"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Paso 1: Descargar</span>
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
