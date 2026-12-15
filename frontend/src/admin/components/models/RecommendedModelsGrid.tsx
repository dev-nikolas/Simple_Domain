/**
 * Simple Domain — Catálogo de modelos recomendados según hardware del servidor.
 */

import React, { useEffect, useState } from 'react';
import { AlertCircle, Cpu, KeyRound, RefreshCw } from 'lucide-react';
import { ModelJobSnapshot, RecommendedModelItem } from '../../../types/models';
import { buildApiUrl } from '../../../config/endpoints';
import { getStoredToken } from '../../../services/controlPlaneAuth';
import { Badge, Button, Card, Skeleton } from '../../../components/ui';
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
  const [loading, setLoading] = useState(false);
  const [hwHeadline, setHwHeadline] = useState<string | null>(null);
  const [hwAdvice, setHwAdvice] = useState<string | null>(null);
  const [discovered, setDiscovered] = useState<DiscoveredModel[] | null>(null);
  const [discoverError, setDiscoverError] = useState<string | null>(null);
  const [hfError, setHfError] = useState<string | null>(null);
  const [hfTokenConfigured, setHfTokenConfigured] = useState<boolean | null>(null);

  const fetchHfConfig = async () => {
    try {
      const token = getStoredToken();
      if (!token) return;
      const res = await fetch(buildApiUrl('/v1/models/hf-config'), {
        cache: 'no-store',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setHfTokenConfigured(Boolean(data.configured));
      }
    } catch {
      // Estado informativo opcional
    }
  };

  const runDiscovery = async (task = selectedTask) => {
    setLoading(true);
    setDiscoverError(null);
    setHfError(null);
    try {
      const token = getStoredToken();
      const res = await fetch(
        buildApiUrl(`/v1/models/discover?task=${encodeURIComponent(task)}&q=`),
        { cache: 'no-store', headers: token ? { Authorization: `Bearer ${token}` } : undefined },
      );
      if (res.ok) {
        const data = await res.json();
        setHwHeadline(data.hardware?.headline || null);
        setHwAdvice(data.hardware?.advice || null);
        setDiscovered(Array.isArray(data.models) ? data.models : null);
        setHfError(typeof data.hfError === 'string' && data.hfError ? data.hfError : null);
        if (typeof data.hfTokenConfigured === 'boolean') setHfTokenConfigured(data.hfTokenConfigured);
      } else {
        const msg = await res.text().catch(() => '');
        setDiscoverError(msg || `No se pudo consultar el catálogo (HTTP ${res.status}).`);
      }
    } catch (err: unknown) {
      setDiscoverError(err instanceof Error ? err.message : 'No se pudo consultar el servidor.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void runDiscovery('all');
    void fetchHfConfig();
  }, []);

  const byRepo = new Map(items.map((it) => [it.repoId.toLowerCase(), it]));
  const recommendedFallback: DiscoveredModel[] = items.map((rec) => ({
    id: rec.id,
    slug: rec.slug,
    repoId: rec.repoId,
    author: rec.repoId.includes('/') ? rec.repoId.split('/')[0] : undefined,
    displayName: rec.displayName,
    taskLabel: rec.geminiTier,
    description: rec.description,
    recommendedQuant: rec.recommendedQuant,
    recommendedFwht: rec.recommendedFwht,
    estimatedRelicSizeMB: rec.estimatedRelicSizeMB,
    sizeLabel: `~${(rec.estimatedRelicSizeMB / 1024).toFixed(1)} GB`,
    fitStatus: rec.fitStatus || 'optimal',
    fitLabel: rec.fitStatus === 'optimal' ? '' : 'Pesado para este servidor',
    source: 'official',
  }));

  const displayList: DiscoveredModel[] = discovered ?? recommendedFallback;

  return (
    <section aria-labelledby="recommended-heading" className="space-y-6">
      {/* Tarjeta unificada de hardware y compatibilidad del servidor */}
      <Card
        surface={2}
        padding="md"
        className="flex flex-col sm:flex-row sm:items-center justify-between gap-4"
      >
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Cpu className="w-4 h-4 text-relic-muted shrink-0" aria-hidden="true" />
            <h2 className="text-base font-semibold text-relic-text">
              {hwHeadline || 'Hardware del servidor'}
            </h2>
            <Badge
              tone={hfTokenConfigured ? 'ok' : 'neutral'}
              icon={<KeyRound className="w-3.5 h-3.5" aria-hidden="true" />}
            >
              {hfTokenConfigured ? 'Token HF activo' : 'Sin token HF'}
            </Badge>
          </div>
          <p className="text-sm text-relic-muted">
            {hwAdvice ||
              'Compatibilidad calculada en el servidor según su CPU, RAM y el presupuesto configurado en Configuración.'}
          </p>
        </div>

        <Button
          variant="secondary"
          size="sm"
          loading={loading}
          onClick={() => void runDiscovery(selectedTask)}
          className="shrink-0"
        >
          {!loading && <RefreshCw className="w-4 h-4 text-relic-muted" aria-hidden="true" />}
          <span>Analizar hardware del servidor</span>
        </Button>
      </Card>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar por categoría">
          {TASKS.map((t) => {
            const active = selectedTask === t.id;
            return (
              <button
                key={t.id}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setSelectedTask(t.id);
                  void runDiscovery(t.id);
                }}
                className={`min-h-[36px] px-3 py-1.5 rounded-control text-xs font-medium cursor-pointer transition-colors duration-base ease-standard focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relic-accent ${
                  active
                    ? 'bg-relic-surface-2 text-relic-text border border-relic-border-strong'
                    : 'bg-transparent text-relic-muted hover:text-relic-text hover:bg-relic-surface-1 border border-transparent'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        <span id="recommended-heading" className="text-xs font-mono text-relic-muted">
          {displayList.length} modelo(s)
        </span>
      </div>

      {(discoverError || hfError) && (
        <div
          role="alert"
          className="p-4 rounded-card bg-relic-danger-subtle border border-relic-danger/40 flex items-center gap-2 text-sm text-relic-danger"
        >
          <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{discoverError || hfError}</span>
        </div>
      )}

      {loading && !discovered ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4" aria-label="Cargando catálogo">
          {[0, 1, 2, 3].map((idx) => (
            <Card key={idx} surface={1} padding="md" className="space-y-3">
              <Skeleton className="h-5 w-48" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-9 w-28" />
            </Card>
          ))}
        </div>
      ) : displayList.length === 0 ? (
        <Card surface={1} padding="lg" bordered className="text-center text-sm text-relic-muted">
          No hay modelos disponibles para esta categoría en el catálogo.
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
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
      )}
    </section>
  );
};

export default RecommendedModelsGrid;
