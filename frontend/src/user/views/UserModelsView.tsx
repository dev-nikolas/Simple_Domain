/**
 * Simple Domain — Catálogo de Modelos Disponibles para Usuario (/user/models)
 * Vista estrictamente de solo lectura: lista los modelos habilitados y recomendados por el administrador.
 */

import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Cpu, Info, RefreshCw, Star } from 'lucide-react';
import { AvailableModelsResponse, controlPlaneService } from '../../services/controlPlaneService';
import { ModelFamilyLogo } from '../../components/models/ModelFamilyLogo';

interface UserModelsViewProps {
  onBackToChat: () => void;
}

export const UserModelsView: React.FC<UserModelsViewProps> = ({ onBackToChat }) => {
  const [data, setData] = useState<AvailableModelsResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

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

  const enabledModels = data?.enabledModels ?? [];
  const recommended = data?.recommended ?? [];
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
              <p className="text-xs sm:text-sm text-gray-400 mt-0.5">
                Catálogo de solo lectura habilitado para tu cuenta.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={loadModels}
            disabled={isLoading}
            className="px-4 py-2 rounded-full bg-surface-elevated hover:bg-surface-hover border border-white/10 text-xs font-medium text-gray-200 hover:text-white flex items-center gap-2 transition-all duration-200 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-accent-soft' : ''}`} />
            <span>Actualizar</span>
          </button>
        </div>

        <div className="rounded-2xl bg-surface border border-white/10 p-4 flex items-start gap-3 text-xs sm:text-sm text-gray-300">
          <div className="p-2 rounded-xl bg-sky-500/10 border border-sky-500/20 shrink-0">
            <Info className="w-4 h-4 text-sky-400" />
          </div>
          <span className="leading-relaxed">
            La gestión, descarga y configuración de modelos es administrada exclusivamente por el administrador de la plataforma.
          </span>
        </div>

        {error && (
          <div className="rounded-2xl border border-red-500/30 bg-red-950/30 p-4 text-xs sm:text-sm text-red-200">
            {error}
          </div>
        )}

        {recommended.length > 0 && (
          <section className="rounded-2xl bg-surface border border-white/10 p-5 sm:p-6 space-y-4">
            <h2 className="text-sm font-semibold text-amber-300 flex items-center gap-2">
              <Star className="w-4 h-4" />
              <span>Modelos Recomendados</span>
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {recommended.map((modelId) => (
                <div
                  key={`rec-${modelId}`}
                  className="rounded-2xl bg-surface-elevated/70 border border-white/10 hover:border-white/20 transition-all duration-200 p-4 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <ModelFamilyLogo modelIdOrName={modelId} size={42} />
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-mono font-medium text-white truncate" title={modelId}>
                        {modelId}
                      </div>
                      <div className="text-[11px] text-gray-400">Listo para conversar</div>
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-full text-[11px] font-medium bg-amber-500/15 border border-amber-500/30 text-amber-200 shrink-0">
                    Recomendado
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}

        <section className="rounded-2xl bg-surface border border-white/10 p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white">
              Modelos Habilitados{' '}
              <span className="font-mono text-xs text-gray-400 font-normal">({enabledModels.length})</span>
            </h2>
          </div>

          {isLoading && !data ? (
            <p className="text-xs sm:text-sm text-gray-400 py-4">Cargando modelos disponibles…</p>
          ) : enabledModels.length === 0 ? (
            <p className="text-xs sm:text-sm text-gray-400 py-4">
              No hay modelos habilitados actualmente. Contacta al administrador.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {enabledModels.map((modelId) => (
                <div
                  key={modelId}
                  className="rounded-2xl bg-surface-elevated/70 border border-white/10 hover:border-white/20 transition-all duration-200 p-4 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <ModelFamilyLogo modelIdOrName={modelId} size={42} />
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-mono font-medium text-gray-100 truncate" title={modelId}>
                        {modelId}
                      </div>
                      <div className="text-[11px] text-gray-400">Modelo habilitado</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {recommendedSet.has(modelId) && (
                      <span className="px-2.5 py-1 rounded-full text-[11px] font-medium bg-amber-500/15 border border-amber-500/30 text-amber-200">
                        Recomendado
                      </span>
                    )}
                    <span className="px-2.5 py-1 rounded-full text-[11px] font-medium bg-emerald-500/15 border border-emerald-500/30 text-emerald-300">
                      Habilitado
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
};

export default UserModelsView;
