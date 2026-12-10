import { useEffect, useRef, useState } from 'react';
import { controlPlaneService, getStoredToken } from '../../services/controlPlaneService';
import { fetchBootstrap } from '../../services/bootstrapApi';
import { ChatSessionSummary } from '../../services/sessionsApi';
import { ModelsOverviewResponse } from '../../types/models';

interface Params {
  isLocalMode: boolean;
  hydrateChat: (prefetchedSessions?: ChatSessionSummary[] | null) => Promise<void>;
  hydrateModels: (prefetched?: ModelsOverviewResponse | null) => Promise<void>;
}

export function useUserBootstrap({ isLocalMode, hydrateChat, hydrateModels }: Params) {
  const [enabledModels, setEnabledModels] = useState<string[]>([]);
  const bootstrapRanRef = useRef(false);

  useEffect(() => {
    if (bootstrapRanRef.current) return;
    bootstrapRanRef.current = true;
    let cancelled = false;
    const loadEnabledModelsFallback = async () => {
      if (isLocalMode || !getStoredToken()) { if (!cancelled) setEnabledModels([]); return; }
      try {
        const res = await controlPlaneService.getAvailableModels();
        if (!cancelled) setEnabledModels(Array.isArray(res.enabledModels) ? res.enabledModels : []);
      } catch { if (!cancelled) setEnabledModels([]); }
    };
    (async () => {
      try {
        const snap = await fetchBootstrap();
        if (cancelled) return;
        void hydrateChat(Array.isArray(snap.sessions) ? snap.sessions : null);
        void hydrateModels(snap.modelsOverview ?? null);
        const raw = snap.raw as Record<string, unknown> | null;
        const rawEnabled = (raw && Array.isArray(raw.enabledModels) ? (raw.enabledModels as string[]) : null)
          || (raw && raw.modelsOverview && typeof raw.modelsOverview === 'object' && Array.isArray((raw.modelsOverview as Record<string, unknown>).enabledModels)
            ? ((raw.modelsOverview as Record<string, unknown>).enabledModels as string[]) : null);
        if (rawEnabled) setEnabledModels(rawEnabled); else await loadEnabledModelsFallback();
      } catch {
        if (cancelled) return;
        void hydrateChat(null); void hydrateModels(null); await loadEnabledModelsFallback();
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const prevLocalModeRef = useRef(isLocalMode);
  useEffect(() => {
    if (prevLocalModeRef.current === isLocalMode) return;
    prevLocalModeRef.current = isLocalMode;
    if (isLocalMode || !getStoredToken()) { setEnabledModels([]); return; }
    let cancelled = false;
    controlPlaneService.getAvailableModels()
      .then((res) => { if (!cancelled) setEnabledModels(Array.isArray(res.enabledModels) ? res.enabledModels : []); })
      .catch(() => { if (!cancelled) setEnabledModels([]); });
    return () => { cancelled = true; };
  }, [isLocalMode]);

  return enabledModels;
}
