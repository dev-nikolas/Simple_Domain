/**
 * Simple Domain — Recomendados Dinámicos por Hardware y Tarea (Hugging Face + Oficiales)
 */

import React, { useEffect, useState } from 'react';
import { CheckCircle2, Cpu, Download, Loader2, Play, Search, Sparkles } from 'lucide-react';
import { ModelJobSnapshot, RecommendedModelItem } from '../../../types/models';
import { ModelFamilyLogo } from '../../../components/models/ModelFamilyLogo';
import { buildApiUrl } from '../../../config/endpoints';
import { getStoredToken } from '../../../services/controlPlaneAuth';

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

interface DiscoveredModel {
  id: string;
  slug: string;
  repoId: string;
  displayName: string;
  taskLabel: string;
  description: string;
  recommendedQuant: 'q4_0_4x4' | 'int8_row';
  recommendedFwht: boolean;
  estimatedRelicSizeMB: number;
  fitStatus: 'optimal' | 'tight' | 'incompatible_ram' | 'no_avx2';
  fitLabel: string;
  source: 'official' | 'huggingface';
}

const TASKS = [
  { id: 'all', label: 'Todos' },
  { id: 'office', label: 'Oficina y Español' },
  { id: 'documents', label: 'PDF y Excel' },
  { id: 'legal', label: 'Leyes y Cumplimiento' },
  { id: 'coding', label: 'Programación' },
  { id: 'security', label: 'Seguridad Informática' },
];

export const RecommendedModelsGrid: React.FC<RecommendedModelsGridProps> = ({
  items,
  isBusy,
  onDownload,
  onQuickConvert,
  onActivateModel,
}) => {
  const [selectedTask, setSelectedTask] = useState('all');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [hwHeadline, setHwHeadline] = useState<string | null>(null);
  const [hwAdvice, setHwAdvice] = useState<string | null>(null);
  const [discovered, setDiscovered] = useState<DiscoveredModel[] | null>(null);

  const runDiscovery = async (task = selectedTask, q = query) => {
    setLoading(true);
    try {
      const token = getStoredToken();
      const res = await fetch(
        buildApiUrl(`/v1/models/discover?task=${encodeURIComponent(task)}&q=${encodeURIComponent(q)}`),
        {
          cache: 'no-store',
          headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        }
      );
      if (res.ok) {
        const data = await res.json();
        setHwHeadline(data.hardware?.headline || null);
        setHwAdvice(data.hardware?.advice || null);
        setDiscovered(Array.isArray(data.models) ? data.models : null);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void runDiscovery('all', '');
  }, []);

  const byRepo = new Map(items.map((it) => [it.repoId.toLowerCase(), it]));
  const displayList: DiscoveredModel[] =
    discovered ||
    items.map((rec) => ({
      id: rec.id,
      slug: rec.slug,
      repoId: rec.repoId,
      displayName: rec.displayName,
      taskLabel: rec.geminiTier,
      description: rec.description,
      recommendedQuant: rec.recommendedQuant,
      recommendedFwht: rec.recommendedFwht,
      estimatedRelicSizeMB: rec.estimatedRelicSizeMB,
      fitStatus: rec.fitStatus || 'optimal',
      fitLabel: rec.fitStatus === 'optimal' ? 'Recomendado para tu PC' : 'Compatible',
      source: 'official',
    }));

  return (
    <section aria-labelledby="recommended-heading" className="space-y-4">
      <div className="p-5 rounded-2xl bg-surface border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-all duration-200">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Cpu className="w-4 h-4 text-accent-soft" />
            <span>{hwHeadline || 'Analiza tu computador para recomendar los mejores modelos'}</span>
          </div>
          <p className="text-xs text-gray-400">
            {hwAdvice || 'Evaluamos tu procesador y memoria para mostrarte modelos compatibles listos para descargar.'}
          </p>
        </div>
        <button
          type="button"
          disabled={loading}
          onClick={() => runDiscovery(selectedTask, query)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-accent-muted hover:bg-accent text-white text-xs font-medium transition-all duration-200 cursor-pointer shrink-0 disabled:opacity-50"
        >
          {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
          <span>Analizar mi computador</span>
        </button>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex flex-wrap gap-1.5">
          {TASKS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setSelectedTask(t.id);
                void runDiscovery(t.id, query);
              }}
              className={`px-3.5 py-1.5 rounded-full text-xs font-medium cursor-pointer transition-all duration-200 ${
                selectedTask === t.id
                  ? 'bg-accent-muted text-white'
                  : 'bg-surface-elevated border border-white/10 text-gray-300 hover:bg-surface-hover hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void runDiscovery(selectedTask, query);
          }}
          className="relative sm:w-64"
        >
          <Search className="w-3.5 h-3.5 text-gray-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar en Hugging Face…"
            className="w-full pl-8 pr-3 py-2 rounded-xl bg-canvas border border-white/10 focus:border-accent text-xs text-gray-200 outline-none transition-colors"
          />
        </form>
      </div>

      <h2 id="recommended-heading" className="sr-only">Modelos Recomendados</h2>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {displayList.map((rec) => {
          const existing = byRepo.get(rec.repoId.toLowerCase());
          const isInstalled = existing?.installState === 'installed';
          const isReadyToConvert = existing?.installState === 'staging_ready';
          return (
            <article
              key={`${rec.source}-${rec.repoId}`}
              className="bg-surface border border-white/10 hover:border-accent/45 hover:bg-surface-raised rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-3.5 transition-all duration-200"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <ModelFamilyLogo modelIdOrName={`${rec.repoId} ${rec.displayName}`} size={42} />
                    <div className="min-w-0">
                      <span className="text-[10px] font-medium uppercase tracking-wider text-accent-soft">
                        {rec.taskLabel}
                      </span>
                      <h3 className="text-sm sm:text-base font-semibold text-white truncate">{rec.displayName}</h3>
                      <p className="text-[11px] font-mono text-gray-400 truncate">{rec.repoId}</p>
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
                  Tamaño aprox.: ~{(rec.estimatedRelicSizeMB / 1024).toFixed(1)} GB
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
        })}
      </div>
    </section>
  );
};

export default RecommendedModelsGrid;
