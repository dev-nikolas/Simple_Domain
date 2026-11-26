/**
 * Simple Domain — Hook Centralizado useModels
 * Coordina detección de modelos .relic, flujo en 2 pasos (descarga + conversión) y cambio estilo Gemini.
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import {
  InstalledRelicModel,
  ModelJobSnapshot,
  ModelsOverviewResponse,
  RecommendedModelItem,
  StagingModelItem,
} from '../types/models';
import {
  fetchModelsOverview,
  requestActivateModel,
  requestCancelModelJob,
  requestDeleteStaging,
  requestModelConversion,
  requestModelDownload,
  requestWarmupModel,
  subscribeToModelJob,
} from '../services/modelsApi';

export function useModels() {
  const [overview, setOverview] = useState<ModelsOverviewResponse | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isSwitching, setIsSwitching] = useState<boolean>(false);
  const [isWarmingUp, setIsWarmingUp] = useState<boolean>(false);
  const [activeJob, setActiveJob] = useState<ModelJobSnapshot | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const unsubRef = useRef<(() => void) | null>(null);

  const refreshModels = useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await fetchModelsOverview();
      setOverview(data);
      // Si hay una tarea en ejecución en el backend y no estamos suscritos, conectarse automáticamente
      if (data.activeJobs.length > 0 && !unsubRef.current) {
        const running = data.activeJobs[0];
        setActiveJob(running);
        unsubRef.current = subscribeToModelJob(
          running.id,
          (snap) => setActiveJob(snap),
          () => {
            unsubRef.current = null;
            fetchModelsOverview().then(setOverview).catch(() => undefined);
          }
        );
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'No se pudo consultar el inventario de modelos';
      console.warn('[useModels]', msg);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshModels();
    return () => {
      unsubRef.current?.();
      unsubRef.current = null;
    };
  }, [refreshModels]);

  const attachJobStream = useCallback(
    (job: ModelJobSnapshot) => {
      unsubRef.current?.();
      setActiveJob(job);
      unsubRef.current = subscribeToModelJob(
        job.id,
        (snap) => setActiveJob(snap),
        () => {
          unsubRef.current = null;
          refreshModels();
        }
      );
    },
    [refreshModels]
  );

  const startDownload = useCallback(
    async (source: string) => {
      setActionError(null);
      try {
        const job = await requestModelDownload(source);
        attachJobStream(job);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Error al iniciar la descarga';
        setActionError(msg);
      }
    },
    [attachJobStream]
  );

  const startConversion = useCallback(
    async (params: {
      stagingId?: string;
      targetPath?: string;
      quant: 'q4_0_4x4' | 'int8_row';
      fwht: boolean;
      removeStagingAfter?: boolean;
    }) => {
      setActionError(null);
      try {
        const job = await requestModelConversion(params);
        attachJobStream(job);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Error al iniciar la conversión a .relic';
        setActionError(msg);
      }
    },
    [attachJobStream]
  );

  const cancelActiveJob = useCallback(async () => {
    if (!activeJob) return;
    try {
      const snap = await requestCancelModelJob(activeJob.id);
      setActiveJob(snap);
      await refreshModels();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'No se pudo cancelar la tarea';
      setActionError(msg);
    }
  }, [activeJob, refreshModels]);

  const dismissJobModal = useCallback(() => {
    if (activeJob && activeJob.status === 'running') return;
    setActiveJob(null);
  }, [activeJob]);

  const selectModel = useCallback(
    async (modelId: string, draftModelId: string | null = null) => {
      setIsSwitching(true);
      setActionError(null);
      try {
        await requestActivateModel(modelId, draftModelId);
        await refreshModels();
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Error al cambiar de modelo';
        setActionError(msg);
      } finally {
        setIsSwitching(false);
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
        const msg = err instanceof Error ? err.message : 'No se pudo eliminar la carpeta temporal';
        setActionError(msg);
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
      const msg = err instanceof Error ? err.message : 'No se pudo calentar el modelo';
      setActionError(msg);
    } finally {
      setIsWarmingUp(false);
    }
  }, [refreshModels]);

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
    refreshModels,
    startDownload,
    startConversion,
    cancelActiveJob,
    dismissJobModal,
    selectModel,
    removeStaging,
    warmupActiveModel,
  };
}
