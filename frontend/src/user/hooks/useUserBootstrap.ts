import { useCallback, useEffect, useRef, useState } from 'react';
import { CloudAvailableModelItem, controlPlaneService, getStoredToken } from '../../services/controlPlaneService';
import { fetchBootstrap } from '../../services/bootstrapApi';
import { ChatSessionSummary } from '../../services/sessionsApi';
import { ModelsOverviewResponse } from '../../types/models';

interface Params {
  isLocalMode: boolean;
  hydrateChat: (prefetchedSessions?: ChatSessionSummary[] | null) => Promise<void>;
  hydrateModels: (prefetched?: ModelsOverviewResponse | null) => Promise<void>;
}

export interface UserBootstrapResult {
  enabledModels: string[];
  managedCloudModels: CloudAvailableModelItem[];
  personalCloudModels: CloudAvailableModelItem[];
  airgapped: boolean;
  refreshAvailableModels: () => Promise<void>;
}

export function useUserBootstrap({ isLocalMode, hydrateChat, hydrateModels }: Params): UserBootstrapResult {
  const [enabledModels, setEnabledModels] = useState<string[]>([]);
  const [managedCloudModels, setManagedCloudModels] = useState<CloudAvailableModelItem[]>([]);
  const [personalCloudModels, setPersonalCloudModels] = useState<CloudAvailableModelItem[]>([]);
  const [airgapped, setAirgapped] = useState(false);
  const bootstrapRanRef = useRef(false);

  const refreshAvailableModels = useCallback(async () => {
    if (isLocalMode || !getStoredToken()) {
      setEnabledModels([]);
      setManagedCloudModels([]);
      setPersonalCloudModels([]);
      return;
    }
    try {
      const res = await controlPlaneService.getAvailableModels();
      setEnabledModels(Array.isArray(res.enabledModels) ? res.enabledModels : []);
      setManagedCloudModels(Array.isArray(res.managedCloudModels) ? res.managedCloudModels : []);
      setPersonalCloudModels(Array.isArray(res.personalCloudModels) ? res.personalCloudModels : []);
      setAirgapped(Boolean(res.airgapped));
    } catch {
      setEnabledModels([]);
    }
  }, [isLocalMode]);

  useEffect(() => {
    if (bootstrapRanRef.current) return;
    bootstrapRanRef.current = true;
    let cancelled = false;
    (async () => {
      try {
        const snap = await fetchBootstrap();
        if (cancelled) return;
        void hydrateChat(Array.isArray(snap.sessions) ? snap.sessions : null);
        void hydrateModels(snap.modelsOverview ?? null);
      } catch {
        if (cancelled) return;
        void hydrateChat(null);
        void hydrateModels(null);
      }
      if (!cancelled) await refreshAvailableModels();
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    void refreshAvailableModels();
  }, [refreshAvailableModels]);

  return { enabledModels, managedCloudModels, personalCloudModels, airgapped, refreshAvailableModels };
}
