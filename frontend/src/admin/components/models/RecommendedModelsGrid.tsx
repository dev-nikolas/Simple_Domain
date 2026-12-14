/**
 * Simple Domain — Recomendados Dinámicos por Hardware y Tarea (Hugging Face + Oficiales)
 */

import React, { useEffect, useState } from 'react';
import { Cpu, Loader2, Search, Sparkles } from 'lucide-react';
import { ModelJobSnapshot, RecommendedModelItem } from '../../../types/models';
import { buildApiUrl } from '../../../config/endpoints';
import { getStoredToken } from '../../../services/controlPlaneAuth';
import { DiscoveredModel, RecommendedModelCard } from './RecommendedModelCard';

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
  const [discoverError, setDiscoverError] = useState<string | null>(null);

  const runDiscovery = async (task = selectedTask, q = query) => {
    setLoading(true);
    setDiscoverError(null);
    try {
      const token = getStoredToken();
      const res = await fetch(
        buildApiUrl(`/v1/models/discover?task=${encodeURIComponent(task)}&q=${encodeURIComponent(q)}`),
        { cache: 'no-store', headers: token ? { Authorization: `Bearer ${token}` } : undefined }
      );
      if (res.ok) {
        const data = await res.json();
        setHwHeadline(data.hardware?.headline || null);
        setHwAdvice(data.hardware?.advice || null);
        setDiscovered(Array.isArray(data.models) ? data.models : null);
      } else {
        const msg = await res.text().catch(() => '');
        setDiscoverError(msg || `No se pudo consultar modelos (HTTP ${res.status}).`);
      }
    } catch (err: unknown) {
      setDiscoverError(err instanceof Error ? err.message : 'No se pudo consultar Hugging Face.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void runDiscovery('all', ''); }, []);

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
              onClick={() => { setSelectedTask(t.id); void runDiscovery(t.id, query); }}
              className={`px-3.5 py-1.5 rounded-full text-xs font-medium cursor-pointer transition-all duration-200 ${
                selectedTask === t.id ? 'bg-accent-muted text-white' : 'bg-surface-elevated border border-white/10 text-gray-300 hover:bg-surface-hover hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <form onSubmit={(e) => { e.preventDefault(); void runDiscovery(selectedTask, query); }} className="relative sm:w-72 flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-gray-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar en Hugging Face…"
              className="w-full pl-8 pr-3 py-2 rounded-xl bg-canvas border border-white/10 focus:border-accent text-xs text-gray-200 outline-none transition-colors"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            title="Buscar en Hugging Face"
            aria-label="Buscar en Hugging Face"
            className="p-2 rounded-xl bg-surface-elevated hover:bg-surface-hover border border-white/10 text-gray-200 hover:text-white transition-all duration-200 cursor-pointer disabled:opacity-50 shrink-0"
          >
            {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
          </button>
        </form>
      </div>

      {discoverError && (
        <div className="p-3 rounded-2xl bg-accent-muted/15 border border-accent/40 text-xs text-danger-soft">
          {discoverError}
        </div>
      )}

      <h2 id="recommended-heading" className="sr-only">Modelos Recomendados</h2>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {displayList.map((rec) => (
          <RecommendedModelCard
            key={`${rec.source}-${rec.repoId}`}
            rec={rec}
            existing={byRepo.get(rec.repoId.toLowerCase())}
            isBusy={isBusy}
            onDownload={onDownload}
            onQuickConvert={onQuickConvert}
            onActivateModel={onActivateModel}
          />
        ))}
      </div>
    </section>
  );
};

export default RecommendedModelsGrid;
