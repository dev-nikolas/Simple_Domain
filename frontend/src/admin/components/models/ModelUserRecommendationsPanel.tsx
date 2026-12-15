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

  const loadUsers = React.useCallback(async () => {
    setIsLoadingUsers(true);
    setUsersError(null);
    try {
      const list = await controlPlaneService.getAdminUsers();
      setUsers(list);
      setSelectedUserId((prev) => (prev && list.some((u) => u.id === prev) ? prev : list[0]?.id ?? ''));
    } catch (err) {
      setUsersError(err instanceof Error ? err.message : 'No se pudieron cargar los usuarios');
    } finally {
      setIsLoadingUsers(false);
    }
  }, []);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const effectiveUserId = selectedUserId || users[0]?.id || '';
  const userAssigned = effectiveUserId ? recommendedByUser[effectiveUserId] ?? [] : [];
  const enabledSet = new Set(enabledModels);
  const staleAssigned = userAssigned.filter((id) => !enabledSet.has(id));

  const getDisplayName = (modelId: string) =>
    installedModels.find((m) => m.id === modelId)?.displayName ?? modelId;

  return (
    <section
      aria-labelledby="user-recommendations-heading"
      className="rounded-2xl bg-surface border border-white/10 p-5 space-y-3.5 font-sans transition-all duration-200"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-amber-500/10 border border-amber-500/30 shrink-0">
            <UserCheck className="w-4 h-4 text-amber-400" />
          </div>
          <div>
            <h3
              id="user-recommendations-heading"
              className="font-semibold text-sm text-white tracking-tight"
            >
              Recomendaciones por usuario
            </h3>
            <p className="text-xs text-gray-400">
              Asigna modelos publicados como recomendados específicos para cada usuario.
            </p>
          </div>
        </div>

        <select
          aria-label="Seleccionar usuario"
          value={effectiveUserId}
          onChange={(e) => setSelectedUserId(e.target.value)}
          disabled={isLoadingUsers || users.length === 0}
          className="bg-canvas border border-white/10 rounded-xl px-3 py-2 text-xs text-gray-200 outline-none focus:border-relic-accent disabled:opacity-50"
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
        <div role="alert" className="p-3 rounded-2xl bg-relic-danger-subtle border border-relic-danger/40 text-xs text-danger-soft flex flex-wrap items-center justify-between gap-3">
          <span>{usersError}</span>
          <button
            type="button"
            onClick={() => void loadUsers()}
            disabled={isLoadingUsers}
            className="px-3 py-1.5 rounded-full bg-surface-elevated hover:bg-surface-hover border border-white/10 text-gray-200 font-medium transition-all duration-200 cursor-pointer disabled:opacity-50"
          >
            {isLoadingUsers ? 'Reintentando...' : 'Reintentar'}
          </button>
        </div>
      )}

      {effectiveUserId && (
        <>
          {enabledModels.length === 0 ? (
            <div className="p-3.5 rounded-xl bg-canvas border border-dashed border-white/15 text-xs text-gray-400">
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
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border text-xs font-medium transition-all duration-200 cursor-pointer disabled:opacity-50 ${
                      isAssigned
                        ? 'bg-amber-500/15 border-amber-500/40 text-amber-200 hover:bg-amber-500/25'
                        : 'bg-surface-elevated border-white/10 text-gray-300 hover:bg-surface-hover hover:text-white'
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
              <span className="text-xs text-gray-500">Asignados no publicados:</span>
              {staleAssigned.map((modelId) => {
                const isToggling = togglingKey === `userRecommended:${effectiveUserId}:${modelId}`;
                return (
                  <button
                    key={modelId}
                    type="button"
                    disabled={isToggling}
                    onClick={() => onToggleUserRecommend(effectiveUserId, modelId, false)}
                    title="Quitar recomendación"
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-surface-elevated border border-white/10 text-xs text-gray-400 hover:text-danger-soft hover:border-relic-danger/40 cursor-pointer disabled:opacity-50 transition-colors"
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
