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

const ENABLED_MODELS_TTL_MS = 60_000;
let enabledModelsCache: { at: number; value: string[] } | null = null;

function readEnabledModelsCache(): string[] | null {
  if (!getStoredToken()) return null;
  if (!enabledModelsCache) return null;
  if (Date.now() - enabledModelsCache.at > ENABLED_MODELS_TTL_MS) {
    enabledModelsCache = null;
    return null;
  }
  return enabledModelsCache.value;
}

function writeEnabledModelsCache(value: string[]) {
  if (!getStoredToken()) return;
  enabledModelsCache = { at: Date.now(), value };
}

export function useUserBootstrap({ isLocalMode, hydrateChat, hydrateModels }: Params) {
  const [enabledModels, setEnabledModels] = useState<string[]>(() =>
    isLocalMode ? [] : (readEnabledModelsCache() ?? [])
  );
  const bootstrapRanRef = useRef(false);

  useEffect(() => {
    if (bootstrapRanRef.current) return;
    bootstrapRanRef.current = true;
    let cancelled = false;
    const loadEnabledModelsFallback = async () => {
      if (isLocalMode || !getStoredToken()) { if (!cancelled) setEnabledModels([]); return; }
      const cached = readEnabledModelsCache();
      if (cached) { if (!cancelled) setEnabledModels(cached); return; }
      try {
        const res = await controlPlaneService.getAvailableModels();
        const next = Array.isArray(res.enabledModels) ? res.enabledModels : [];
        writeEnabledModelsCache(next);
        if (!cancelled) setEnabledModels(next);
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
        if (rawEnabled) { writeEnabledModelsCache(rawEnabled); setEnabledModels(rawEnabled); }
        else await loadEnabledModelsFallback();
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
    const cached = readEnabledModelsCache();
    if (cached) { setEnabledModels(cached); return; }
    let cancelled = false;
    controlPlaneService.getAvailableModels()
      .then((res) => {
        if (cancelled) return;
        const next = Array.isArray(res.enabledModels) ? res.enabledModels : [];
        writeEnabledModelsCache(next);
        setEnabledModels(next);
      })
      .catch(() => { if (!cancelled) setEnabledModels([]); });
    return () => { cancelled = true; };
  }, [isLocalMode]);

  return enabledModels;
}
