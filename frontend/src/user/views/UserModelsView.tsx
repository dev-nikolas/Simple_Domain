/**
 * Simple Domain — Catálogo de Modelos Disponibles para Usuario (/user/models)
 * Vista estrictamente de solo lectura: lista los modelos habilitados y recomendados por el administrador.
 */

import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Cpu, Info, RefreshCw, Star } from 'lucide-react';
import { AvailableModelsResponse, controlPlaneService } from '../../services/controlPlaneService';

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
    <main className="flex-1 overflow-y-auto bg-[#050508] text-gray-200 p-4 sm:p-8 font-mono">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#232736] pb-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBackToChat}
              className="px-3 py-1.5 bg-[#0b0d14] hover:bg-[#141826] border border-[#232736] hover:border-cyber-red text-xs text-gray-200 flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-cyber-red" />
              <span>VOLVER AL CHAT</span>
            </button>
            <div>
              <h1 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
                <Cpu className="w-4 h-4 text-cyber-red" />
                <span>Modelos Disponibles</span>
              </h1>
              <p className="text-xs text-gray-400 font-sans">
                Catálogo de solo lectura habilitado para tu cuenta.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={loadModels}
            disabled={isLoading}
            className="px-3 py-1.5 bg-[#0b0d14] hover:bg-[#141826] border border-[#232736] text-xs text-gray-200 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-cyber-red' : ''}`} />
            <span>Actualizar</span>
          </button>
        </div>

        <div className="border border-sky-500/30 bg-sky-950/20 p-3.5 flex items-start gap-2.5 text-xs text-sky-200 font-sans">
          <Info className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
          <span>
            La gestión, descarga y configuración de modelos es administrada exclusivamente por el administrador de la plataforma.
          </span>
        </div>

        {error && (
          <div className="border border-red-500/40 bg-red-950/30 p-3.5 text-xs text-red-200">
            {error}
          </div>
        )}

        {recommended.length > 0 && (
          <section className="border border-[#232736] bg-[#0b0d14] p-4 space-y-3">
            <h2 className="text-xs uppercase tracking-wider text-amber-300 font-bold flex items-center gap-1.5">
              <Star className="w-3.5 h-3.5" />
              <span>Modelos Recomendados</span>
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {recommended.map((modelId) => (
                <div
                  key={`rec-${modelId}`}
                  className="border border-amber-500/30 bg-[#10131f] px-3.5 py-2.5 flex items-center justify-between gap-2"
                >
                  <span className="text-xs text-white font-semibold truncate">{modelId}</span>
                  <span className="px-2 py-0.5 text-[10px] bg-amber-500/20 border border-amber-500/40 text-amber-200 uppercase shrink-0">
                    Recomendado
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}

        <section className="border border-[#232736] bg-[#0b0d14] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs uppercase tracking-wider text-gray-300 font-bold">
              Modelos Habilitados ({enabledModels.length})
            </h2>
          </div>

          {isLoading && !data ? (
            <p className="text-xs text-gray-400">Cargando modelos disponibles…</p>
          ) : enabledModels.length === 0 ? (
            <p className="text-xs text-gray-500 font-sans">
              No hay modelos habilitados actualmente. Contacta al administrador.
            </p>
          ) : (
            <div className="space-y-2">
              {enabledModels.map((modelId) => (
                <div
                  key={modelId}
                  className="border border-[#1e2232] bg-[#10131f] px-3.5 py-2.5 flex items-center justify-between gap-2"
                >
                  <span className="text-xs text-gray-100 truncate">{modelId}</span>
                  <div className="flex items-center gap-2 shrink-0">
                    {recommendedSet.has(modelId) && (
                      <span className="px-2 py-0.5 text-[10px] bg-amber-500/20 border border-amber-500/40 text-amber-200 uppercase">
                        Recomendado
                      </span>
                    )}
                    <span className="px-2 py-0.5 text-[10px] bg-emerald-950/40 border border-emerald-500/30 text-emerald-300 uppercase">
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
