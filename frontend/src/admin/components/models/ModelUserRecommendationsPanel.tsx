import React, { useEffect, useState } from 'react';
import { Check, Star, UserCheck, X } from 'lucide-react';
import { ControlPlaneUser, controlPlaneService } from '../../../services/controlPlaneService';
import { InstalledRelicModel } from '../../../types/models';

interface ModelUserRecommendationsPanelProps {
  installedModels: InstalledRelicModel[];
  enabledModels: string[];
  recommendedByUser: Record<string, string[]>;
  onToggleUserRecommend: (userId: string, modelId: string, enabled: boolean) => void;
  togglingKey?: string | null;
}

/**
 * Compact panel inside /admin/models to assign or remove enabled models
 * as per-user recommendations without leaving the Models Hub.
 */
export const ModelUserRecommendationsPanel: React.FC<ModelUserRecommendationsPanelProps> = ({
  installedModels,
  enabledModels,
  recommendedByUser,
  onToggleUserRecommend,
  togglingKey = null,
}) => {
  const [users, setUsers] = useState<ControlPlaneUser[]>([]);
  const [selectedUserId, setSelectedUserId] = useState<string>('');
  const [isLoadingUsers, setIsLoadingUsers] = useState(true);
  const [usersError, setUsersError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setIsLoadingUsers(true);
    setUsersError(null);
    controlPlaneService
      .getAdminUsers()
      .then((list) => {
        if (cancelled) return;
        setUsers(list);
        setSelectedUserId((prev) => (prev && list.some((u) => u.id === prev) ? prev : list[0]?.id ?? ''));
      })
      .catch((err) => {
        if (!cancelled) {
          setUsersError(err instanceof Error ? err.message : 'No se pudieron cargar los usuarios');
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoadingUsers(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const effectiveUserId = selectedUserId || users[0]?.id || '';
  const userAssigned = effectiveUserId ? recommendedByUser[effectiveUserId] ?? [] : [];
  const enabledSet = new Set(enabledModels);
  const staleAssigned = userAssigned.filter((id) => !enabledSet.has(id));

  const getDisplayName = (modelId: string) =>
    installedModels.find((m) => m.id === modelId)?.displayName ?? modelId;

  return (
    <section
      aria-labelledby="user-recommendations-heading"
      className="rounded-xl bg-[#0b0d14] border border-[#232736] p-4 space-y-3"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <UserCheck className="w-4 h-4 text-amber-400 shrink-0" />
          <div>
            <h3
              id="user-recommendations-heading"
              className="font-tech font-bold text-sm text-white uppercase tracking-wider"
            >
              Recomendaciones por usuario
            </h3>
            <p className="text-[11px] text-gray-400 font-sans">
              Asigna modelos publicados como recomendados específicos para cada usuario.
            </p>
          </div>
        </div>

        <select
          aria-label="Seleccionar usuario"
          value={effectiveUserId}
          onChange={(e) => setSelectedUserId(e.target.value)}
          disabled={isLoadingUsers || users.length === 0}
          className="bg-[#050508] border border-[#232736] rounded-lg px-3 py-1.5 text-xs text-gray-200 outline-none focus:border-amber-500/50 disabled:opacity-50"
        >
          {isLoadingUsers ? (
            <option value="">Cargando usuarios...</option>
          ) : users.length === 0 ? (
            <option value="">Sin usuarios disponibles</option>
          ) : (
            users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name} ({u.email})
              </option>
            ))
          )}
        </select>
      </div>

      {usersError && (
        <div className="p-2.5 rounded-lg bg-red-950/40 border border-red-500/40 text-xs text-red-300">
          {usersError}
        </div>
      )}

      {effectiveUserId && (
        <>
          {enabledModels.length === 0 ? (
            <div className="p-3 rounded-lg bg-[#050508] border border-dashed border-[#232736] text-xs text-gray-400 font-sans">
              Publica al menos un modelo (&ldquo;Visible para usuarios&rdquo;) para asignarlo como recomendado por usuario.
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              {enabledModels.map((modelId) => {
                const isAssigned = userAssigned.includes(modelId);
                const isToggling = togglingKey === `userRecommended:${effectiveUserId}:${modelId}`;
                return (
                  <button
                    key={modelId}
                    type="button"
                    disabled={isToggling}
                    onClick={() => onToggleUserRecommend(effectiveUserId, modelId, !isAssigned)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-sans transition-colors cursor-pointer disabled:opacity-50 ${
                      isAssigned
                        ? 'bg-amber-950/40 border-amber-500/50 text-amber-200 hover:bg-amber-950/70'
                        : 'bg-[#050508] border-[#232736] text-gray-300 hover:border-gray-500 hover:text-white'
                    }`}
                  >
                    {isAssigned ? (
                      <Check className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    ) : (
                      <Star className="w-3.5 h-3.5 text-gray-500 shrink-0" />
                    )}
                    <span className="truncate max-w-[220px]">{getDisplayName(modelId)}</span>
                  </button>
                );
              })}
            </div>
          )}

          {staleAssigned.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="text-[11px] text-gray-500 font-sans">Asignados no publicados:</span>
              {staleAssigned.map((modelId) => {
                const isToggling = togglingKey === `userRecommended:${effectiveUserId}:${modelId}`;
                return (
                  <button
                    key={modelId}
                    type="button"
                    disabled={isToggling}
                    onClick={() => onToggleUserRecommend(effectiveUserId, modelId, false)}
                    title="Quitar recomendación"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#050508] border border-[#232736] text-[11px] text-gray-400 hover:text-red-300 hover:border-red-500/40 cursor-pointer disabled:opacity-50"
                  >
                    <span className="truncate max-w-[180px]">{getDisplayName(modelId)}</span>
                    <X className="w-3 h-3 shrink-0" />
                  </button>
                );
              })}
            </div>
          )}
        </>
      )}
    </section>
  );
};

export default ModelUserRecommendationsPanel;
