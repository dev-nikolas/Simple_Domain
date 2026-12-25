import { useState, useCallback, useRef, useEffect } from 'react';
import { ModelJobSnapshot } from '../types/models';
import {
  requestCancelModelJob,
  requestModelConversion,
  requestModelDownload,
  subscribeToModelJob,
} from '../services/modelsApi';
import { confirmDialog } from '../components/ui/confirmDialog';

export function useModelJobs(
  onJobDone: () => void,
  setActionError: (msg: string | null) => void
) {
  const [activeJob, setActiveJob] = useState<ModelJobSnapshot | null>(null);
  const unsubRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      unsubRef.current?.();
      unsubRef.current = null;
    };
  }, []);

  const attachJobStream = useCallback(
    (job: ModelJobSnapshot) => {
      unsubRef.current?.();
      setActiveJob(job);
      unsubRef.current = subscribeToModelJob(
        job.id,
        (snap) => setActiveJob(snap),
        () => {
          unsubRef.current = null;
          onJobDone();
        }
      );
    },
    [onJobDone]
  );

  const attachIfIdle = useCallback(
    (jobs: ModelJobSnapshot[]) => {
      if (jobs.length > 0 && !unsubRef.current) {
        attachJobStream(jobs[0]);
      }
    },
    [attachJobStream]
  );

  const startDownload = useCallback(
    async (source: string, hfToken?: string) => {
      setActionError(null);
      try {
        const job = await requestModelDownload(source, hfToken, false);
        attachJobStream(job);
      } catch (err: unknown) {
        const e: any = err;
        if (e?.isBudget && e?.httpStatus === 409) {
          const ok = await confirmDialog({
            title: 'Capacidad recomendada excedida',
            message: `${e.message}\n\n¿Quieres continuar de todas formas?`,
            confirmLabel: 'Continuar',
          });
          if (ok) {
            try {
              const job = await requestModelDownload(source, hfToken, true);
              attachJobStream(job);
              return;
            } catch (err2: unknown) {
              const msg2 = err2 instanceof Error ? err2.message : 'Error al iniciar la descarga';
              setActionError(msg2);
              return;
            }
          }
        }
        const msg = err instanceof Error ? err.message : 'Error al iniciar la descarga';
        setActionError(msg);
      }
    },
    [attachJobStream, setActionError]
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
    [attachJobStream, setActionError]
  );

  const cancelActiveJob = useCallback(async () => {
    if (!activeJob) return;
    try {
      const snap = await requestCancelModelJob(activeJob.id);
      setActiveJob(snap);
      onJobDone();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'No se pudo cancelar la tarea';
      setActionError(msg);
    }
  }, [activeJob, onJobDone, setActionError]);

  const dismissJobModal = useCallback(() => {
    if (activeJob && activeJob.status === 'running') return;
    setActiveJob(null);
  }, [activeJob]);

  return {
    activeJob,
    attachIfIdle,
    startDownload,
    startConversion,
    cancelActiveJob,
    dismissJobModal,
  };
}
