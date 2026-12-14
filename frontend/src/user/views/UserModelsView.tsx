/**
 * Simple Domain — Catálogo de Modelos Disponibles para Usuario (/user/models)
 * Vista estrictamente de solo lectura: lista los modelos habilitados y recomendados por el administrador.
 */

import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Cpu, Info, RefreshCw } from 'lucide-react';
import { AvailableModelsResponse, controlPlaneService } from '../../services/controlPlaneService';
import { inferModelOrigin, ModelOriginBadge, ModelOriginFilterBar } from '../../components/models/ModelOriginBadge';
import { HardwareTierEstimatorCard } from '../../components/models/HardwareTierEstimatorCard';
import type { ModelOrigin } from '../../types/externalProviders';
import { EnabledModelsSection, RecommendedModelsSection } from './UserModelsSections';

interface UserModelsViewProps {
  onBackToChat: () => void;
}

export const UserModelsView: React.FC<UserModelsViewProps> = ({ onBackToChat }) => {
  const [data, setData] = useState<AvailableModelsResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [originFilter, setOriginFilter] = useState<'all' | ModelOrigin>('all');

  const loadModels = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await controlPlaneService.getAvailableModels();
      setData({
        enabledModels: Array.isArray(res.enabledModels) ? res.enabledModels : [],
        recommended: Array.isArray(res.recommended) ? res.recommended : [],
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron cargar los modelos disponibles.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadModels();
  }, [loadModels]);

  const enabledModels = (data?.enabledModels ?? []).filter(
    (id) => originFilter === 'all' || inferModelOrigin(id) === originFilter
  );
  const recommended = (data?.recommended ?? []).filter(
    (id) => originFilter === 'all' || inferModelOrigin(id) === originFilter
  );
  const recommendedSet = new Set(recommended);

  return (
    <main className="flex-1 overflow-y-auto bg-canvas text-gray-200 p-4 sm:p-8 font-sans">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
          <div className="flex items-center gap-3.5">
            <button
              type="button"
              onClick={onBackToChat}
              className="px-4 py-2 rounded-full bg-surface-elevated hover:bg-surface-hover border border-white/10 text-xs font-medium text-gray-200 hover:text-white flex items-center gap-2 transition-all duration-200 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-accent-soft" />
              <span>Volver al chat</span>
            </button>
            <div>
              <h1 className="text-xl sm:text-2xl font-semibold text-white tracking-tight flex items-center gap-2.5">
                <Cpu className="w-5 h-5 text-accent-soft" />
                <span>Modelos Disponibles</span>
              </h1>
              <p className="text-xs sm:text-sm text-gray-400 mt-0.5">Catálogo de solo lectura habilitado para tu cuenta.</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void loadModels()}
            disabled={isLoading}
            className="px-4 py-2 rounded-full bg-surface-elevated hover:bg-surface-hover border border-white/10 text-xs font-medium text-gray-200 hover:text-white flex items-center gap-2 transition-all duration-200 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-accent-soft' : ''}`} />
            <span>{isLoading ? 'Actualizando...' : 'Actualizar'}</span>
          </button>
        </div>

        <div className="rounded-2xl bg-surface border border-white/10 p-4 flex items-start gap-3 text-xs sm:text-sm text-gray-300">
          <div className="p-2.5 rounded-xl bg-sky-500/10 border border-sky-500/20 shrink-0">
            <Info className="w-4 h-4 text-sky-400" />
          </div>
          <span className="leading-relaxed">La gestión, descarga y configuración de modelos es administrada exclusivamente por el administrador de la plataforma.</span>
        </div>

        {error && (
          <div role="alert" className="rounded-2xl border border-accent/40 bg-accent-muted/15 p-4 text-xs sm:text-sm text-danger-soft flex flex-wrap items-center justify-between gap-3">
            <span>{error}</span>
            <button type="button" onClick={() => void loadModels()} disabled={isLoading} className="px-3 py-1.5 rounded-full bg-surface-elevated hover:bg-surface-hover border border-white/10 text-gray-200 text-xs font-medium transition-all duration-200 cursor-pointer disabled:opacity-50">
              {isLoading ? 'Reintentando...' : 'Reintentar'}
            </button>
          </div>
        )}

        <ModelOriginFilterBar selected={originFilter} onSelect={setOriginFilter} />

        {enabledModels.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {enabledModels.map((id) => (
              <div key={id} className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-surface border border-white/10 text-xs">
                <span className="font-mono text-white">{id}</span>
                <ModelOriginBadge origin={inferModelOrigin(id)} />
              </div>
            ))}
          </div>
        )}

        <RecommendedModelsSection recommended={recommended} />
        <EnabledModelsSection enabledModels={enabledModels} recommendedSet={recommendedSet} isLoading={isLoading} hasData={Boolean(data)} />
        <HardwareTierEstimatorCard />
      </div>
    </main>
  );
};

export default UserModelsView;
