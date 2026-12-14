/**
 * Simple Domain — Tarjeta de modelo recomendado/descubierto.
 */

import React from 'react';
import { CheckCircle2, Download, Play } from 'lucide-react';
import { RecommendedModelItem } from '../../../types/models';
import { ModelFamilyLogo } from '../../../components/models/ModelFamilyLogo';

export interface DiscoveredModel {
  id: string;
  slug: string;
  repoId: string;
  author?: string;
  displayName: string;
  taskLabel: string;
  description: string;
  recommendedQuant: 'q4_0_4x4' | 'int8_row';
  recommendedFwht: boolean;
  estimatedRelicSizeMB: number;
  sizeBytes?: number | null;
  sizeLabel?: string | null;
  weightKind?: string | null;
  sizeNote?: string | null;
  fitStatus: 'optimal' | 'tight' | 'incompatible_ram' | 'no_avx2';
  fitLabel: string;
  source: 'official' | 'huggingface';
}

interface RecommendedModelCardProps {
  rec: DiscoveredModel;
  existing?: RecommendedModelItem;
  isBusy: boolean;
  onDownload: (repoId: string) => void;
  onQuickConvert: (item: RecommendedModelItem, autoWarmup?: boolean) => void;
  onActivateModel?: (modelId: string) => void;
}

export const RecommendedModelCard: React.FC<RecommendedModelCardProps> = ({
  rec,
  existing,
  isBusy,
  onDownload,
  onQuickConvert,
  onActivateModel,
}) => {
  const isInstalled = existing?.installState === 'installed';
  const isReadyToConvert = existing?.installState === 'staging_ready';

  return (
    <article className="bg-surface border border-white/10 hover:border-accent/45 hover:bg-surface-raised rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-3.5 transition-all duration-200">
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <ModelFamilyLogo modelIdOrName={`${rec.repoId} ${rec.displayName}`} size={42} />
            <div className="min-w-0">
              <span className="text-[10px] font-medium uppercase tracking-wider text-accent-soft">{rec.taskLabel}</span>
              <h3 className="text-sm sm:text-base font-semibold text-white truncate">{rec.displayName}</h3>
              <p className="text-[11px] font-mono text-gray-400 truncate">{rec.repoId}</p>
              {rec.author && (
                <p className="text-[10px] text-gray-500 truncate">by <span className="text-gray-300">{rec.author}</span>{rec.source === 'huggingface' ? ' · Hugging Face' : ' · Catálogo oficial'}</p>
              )}
            </div>
          </div>
          <span
            className={`px-2.5 py-0.5 rounded-full text-[10px] font-medium border shrink-0 ${
              rec.fitStatus === 'optimal'
                ? 'bg-emerald-950/60 text-emerald-300 border-emerald-500/40'
                : rec.fitStatus === 'tight'
                ? 'bg-amber-950/60 text-amber-300 border-amber-500/40'
                : 'bg-red-950/60 text-red-300 border-red-500/40'
            }`}
          >
            {rec.fitLabel}
          </span>
        </div>
        <p className="text-xs text-gray-300 leading-relaxed font-sans">{rec.description}</p>
      </div>

      <div className="flex items-center justify-between gap-2 pt-3 border-t border-white/10">
        <span className="text-[11px] font-mono text-gray-400">
          {rec.sizeLabel ? `Tamaño: ${rec.sizeLabel}` : `Tamaño aprox.: ~${(rec.estimatedRelicSizeMB / 1024).toFixed(1)} GB`}
          {rec.sizeNote ? <span className="text-gray-500"> · {rec.sizeNote}</span> : null}
          {rec.weightKind ? <span className="text-gray-500"> · {rec.weightKind}</span> : null}
        </span>
        {isInstalled ? (
          <button
            type="button"
            onClick={() => existing && onActivateModel?.(`models/${existing.slug}/${existing.slug}.relic`)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs font-medium cursor-pointer"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Instalado</span>
          </button>
        ) : isReadyToConvert && existing ? (
          <button
            type="button"
            disabled={isBusy}
            onClick={() => onQuickConvert(existing, true)}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-accent-muted hover:bg-accent text-white text-xs font-medium transition-all duration-200 cursor-pointer disabled:opacity-50"
          >
            <Play className="w-3.5 h-3.5" />
            <span>Convertir y activar</span>
          </button>
        ) : (
          <button
            type="button"
            disabled={isBusy}
            onClick={() => onDownload(rec.repoId)}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-accent-muted hover:bg-accent text-white text-xs font-medium transition-all duration-200 cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Descargar</span>
          </button>
        )}
      </div>
    </article>
  );
};
