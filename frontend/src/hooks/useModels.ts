/**
 * Simple Domain — Hook Centralizado useModels
 * Coordina detección de modelos .relic, flujo en 2 pasos (descarga + conversión) y cambio estilo Gemini.
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import { confirmDialog } from '../components/ui/confirmDialog';
import {
  InstalledRelicModel,
  ModelsOverviewResponse,
  RecommendedModelItem,
  StagingModelItem,
} from '../types/models';
import {
  fetchModelsOverview,
  requestActivateModel,
  requestDeleteInstalledModel,
  requestDeleteStaging,
  requestWarmupModel,
} from '../services/modelsApi';
import { useModelJobs } from './useModelJobs';
import { useModelAutoWarmup } from './useModelAutoWarmup';

export interface UseModelsOptions {
  enableAutoWarmup?: boolean;
  /** When true, skip the automatic initial overview fetch; caller must invoke hydrateInitial(). */
  deferInitialLoad?: boolean;
}

export function useModels(options: UseModelsOptions = {}) {
  const enableAutoWarmup = options.enableAutoWarmup ?? true;
  const deferInitialLoad = options.deferInitialLoad === true;
  const hasInitializedRef = useRef(false);
  const [overview, setOverview] = useState<ModelsOverviewResponse | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isSwitching, setIsSwitching] = useState<boolean>(false);
  const [isWarmingUp, setIsWarmingUp] = useState<boolean>(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const loadOverviewOnly = useCallback(() => {
    fetchModelsOverview().then(setOverview).catch(() => undefined);
  }, []);

  const { activeJob, attachIfIdle, startDownload, startConversion, cancelActiveJob, dismissJobModal } =
    useModelJobs(loadOverviewOnly, setActionError);

  const refreshModels = useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await fetchModelsOverview();
      setOverview(data);
      attachIfIdle(data.activeJobs);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'No se pudo consultar el inventario de modelos';
      console.warn('[useModels]', msg);
    } finally {
      setIsLoading(false);
    }
  }, [attachIfIdle]);

  const hydrateInitial = useCallback(async (prefetchedOverview?: ModelsOverviewResponse | null) => {
    if (hasInitializedRef.current) return;
    hasInitializedRef.current = true;
    if (prefetchedOverview) {
      setOverview(prefetchedOverview);
      attachIfIdle(prefetchedOverview.activeJobs || []);
      setIsLoading(false);
      return;
    }
    await refreshModels();
  }, [attachIfIdle, refreshModels]);

  useEffect(() => {
    if (deferInitialLoad || hasInitializedRef.current) return;
    hasInitializedRef.current = true;
    void refreshModels();
  }, [deferInitialLoad, refreshModels]);

  const selectModel = useCallback(
    async (modelId: string, draftModelId: string | null = null) => {
      setIsSwitching(true);
      setActionError(null);
      try {
        await requestActivateModel(modelId, draftModelId, false);
        await refreshModels();
      } catch (err: unknown) {
        const e: any = err;
        if (e?.isBudget && e?.httpStatus === 409) {
          const ok = await confirmDialog({
            title: 'Capacidad recomendada excedida',
            message: `${e.message}\n\n¿Quieres activar este modelo de todas formas?`,
            confirmLabel: 'Activar',
          });
          if (ok) {
            try {
              await requestActivateModel(modelId, draftModelId, true);
              await refreshModels();
              return;
            } catch (err2: unknown) {
              setActionError(err2 instanceof Error ? err2.message : 'Error al cambiar de modelo');
              return;
            }
          }
        }
        setActionError(err instanceof Error ? err.message : 'Error al cambiar de modelo');
      } finally {
        setIsSwitching(false);
      }
    },
    [refreshModels]
  );

  const removeInstalledModel = useCallback(
    async (modelId: string) => {
      setActionError(null);
      try {
        await requestDeleteInstalledModel(modelId);
        await refreshModels();
      } catch (err: unknown) {
        setActionError(err instanceof Error ? err.message : 'No se pudo eliminar el modelo');
      }
    },
    [refreshModels]
  );

  const removeStaging = useCallback(
    async (stagingId: string) => {
      setActionError(null);
      try {
        await requestDeleteStaging(stagingId);
        await refreshModels();
      } catch (err: unknown) {
        setActionError(err instanceof Error ? err.message : 'No se pudo eliminar la carpeta temporal');
      }
    },
    [refreshModels]
  );

  const warmupActiveModel = useCallback(async () => {
    setIsWarmingUp(true);
    setActionError(null);
    try {
      await requestWarmupModel();
      await refreshModels();
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'No se pudo calentar el modelo');
    } finally {
      setIsWarmingUp(false);
    }
  }, [refreshModels]);

  useModelAutoWarmup({
    enabled: enableAutoWarmup,
    engineOnline: overview?.engineOnline ?? false,
    engineWarmedUp: overview?.engineWarmedUp ?? false,
    activeModelId: overview?.activeModelId ?? null,
    isWarmingUp,
    warmupActiveModel,
  });

  const installed: InstalledRelicModel[] = overview?.installed || [];
  const staging: StagingModelItem[] = overview?.staging || [];
  const recommended: RecommendedModelItem[] = overview?.recommended || [];
  const activeModelId = overview?.activeModelId || installed[0]?.id || null;
  const activeDraftModelId = overview?.activeDraftModelId || null;
  const activeModel = installed.find((m) => m.id === activeModelId) || installed[0] || null;

  return {
    installed,
    staging,
    recommended,
    activeModel,
    activeModelId,
    activeDraftModelId,
    engineOnline: overview?.engineOnline ?? false,
    engineWarmedUp: overview?.engineWarmedUp ?? false,
    speculativeActive: overview?.speculativeActive ?? false,
    freeDiskGB: overview?.freeDiskGB ?? null,
    isLoading,
    isSwitching,
    isWarmingUp,
    activeJob,
    actionError,
    clearActionError: () => setActionError(null),
    hydrateInitial,
    refreshModels,
    startDownload,
    startConversion,
    cancelActiveJob,
    dismissJobModal,
    selectModel,
    removeInstalledModel,
    removeStaging,
    warmupActiveModel,
  };
}
