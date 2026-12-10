import React from 'react';
import { Star } from 'lucide-react';
import { ModelFamilyLogo } from '../../components/models/ModelFamilyLogo';

export const RecommendedModelsSection: React.FC<{ recommended: string[] }> = ({ recommended }) => {
  if (recommended.length === 0) return null;
  return (
    <section className="rounded-2xl bg-surface border border-white/10 p-5 sm:p-6 space-y-4">
      <h2 className="text-sm font-semibold text-amber-300 flex items-center gap-2">
        <Star className="w-4 h-4" />
        <span>Modelos Recomendados</span>
      </h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {recommended.map((modelId) => (
          <div key={`rec-${modelId}`} className="rounded-2xl bg-surface-elevated/70 border border-white/10 hover:border-white/20 transition-all duration-200 p-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <ModelFamilyLogo modelIdOrName={modelId} size={42} />
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-mono font-medium text-white truncate" title={modelId}>{modelId}</div>
                <div className="text-[11px] text-gray-400">Listo para conversar</div>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-full text-[11px] font-medium bg-amber-500/15 border border-amber-500/30 text-amber-200 shrink-0">Recomendado</span>
          </div>
        ))}
      </div>
    </section>
  );
};

export const EnabledModelsSection: React.FC<{
  enabledModels: string[];
  recommendedSet: Set<string>;
  isLoading: boolean;
  hasData: boolean;
}> = ({ enabledModels, recommendedSet, isLoading, hasData }) => (
  <section className="rounded-2xl bg-surface border border-white/10 p-5 sm:p-6 space-y-4">
    <div className="flex items-center justify-between">
      <h2 className="text-sm font-semibold text-white">
        Modelos Habilitados <span className="font-mono text-xs text-gray-400 font-normal">({enabledModels.length})</span>
      </h2>
    </div>
    {isLoading && !hasData ? (
      <p className="text-xs sm:text-sm text-gray-400 py-4">Cargando modelos disponibles…</p>
    ) : enabledModels.length === 0 ? (
      <div className="py-4 space-y-1">
        <p className="text-sm font-medium text-gray-200">No hay modelos habilitados actualmente</p>
        <p className="text-xs sm:text-sm text-gray-400">Contacta al administrador para solicitar acceso a un modelo.</p>
      </div>
    ) : (
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {enabledModels.map((modelId) => (
          <div key={modelId} className="rounded-2xl bg-surface-elevated/70 border border-white/10 hover:border-white/20 transition-all duration-200 p-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <ModelFamilyLogo modelIdOrName={modelId} size={42} />
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-mono font-medium text-gray-100 truncate" title={modelId}>{modelId}</div>
                <div className="text-[11px] text-gray-400">Modelo habilitado</div>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {recommendedSet.has(modelId) && <span className="px-2.5 py-1 rounded-full text-[11px] font-medium bg-amber-500/15 border border-amber-500/30 text-amber-200">Recomendado</span>}
              <span className="px-2.5 py-1 rounded-full text-[11px] font-medium bg-emerald-500/15 border border-emerald-500/30 text-emerald-300">Habilitado</span>
            </div>
          </div>
        ))}
      </div>
    )}
  </section>
);
