/**
 * Simple Domain — Estado y acciones del explorador de archivos de modelos.
 */

import { useCallback, useEffect, useState } from 'react';
import { buildApiUrl } from '../config/endpoints';
import { getStoredToken } from '../services/controlPlaneAuth';
import { AnalysisResult } from '../admin/components/models/ModelAnalysisCard';
import { BrowseItem } from '../admin/components/models/ModelFilesBrowserList';

export interface BrowseResult {
  currentPath: string;
  totalEntries: number;
  truncated: boolean;
  maxEntries: number;
  items: BrowseItem[];
}

export function useModelFilesBrowser() {
  const [currentPath, setCurrentPath] = useState<string>('');
  const [customRoot, setCustomRoot] = useState<string>('');
  const [isExplorerOpen, setIsExplorerOpen] = useState<boolean>(false);
  const [browseData, setBrowseData] = useState<BrowseResult | null>(null);
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);

  const loadDir = useCallback(async (relPath: string, rootOverride?: string) => {
    const activeRoot = rootOverride !== undefined ? rootOverride : customRoot;
    setIsLoading(true);
    setAnalysis(null);
    try {
      const qs = new URLSearchParams({ path: relPath });
      if (activeRoot) qs.set('root', activeRoot);
      const doFetch = async () => {
        const token = getStoredToken();
        return fetch(buildApiUrl(`/v1/models/browse?${qs.toString()}`), {
          headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        });
      };
      let res = await doFetch();
      if (res.status === 401 || res.status === 503) {
        await new Promise((r) => setTimeout(r, 500));
        res = await doFetch();
      }
      const data = await res.json();
      if (res.ok) {
        setBrowseData(data);
        setCurrentPath(data.currentPath || '');
      }
    } catch (err) {
      console.warn('[ModelFilesBrowser] Error listando:', err);
    } finally {
      setIsLoading(false);
    }
  }, [customRoot]);

  useEffect(() => { void loadDir(''); }, [loadDir]);

  const handleSelectRootPath = (selectedPath: string) => {
    setCustomRoot(selectedPath);
    void loadDir('', selectedPath);
  };

  const handleResetRoot = () => {
    setCustomRoot('');
    void loadDir('', '');
  };

  const analyzeTarget = async (targetRelPath: string) => {
    setIsLoading(true);
    try {
      const token = getStoredToken();
      const res = await fetch(buildApiUrl('/v1/models/analyze'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ targetPath: targetRelPath, ...(customRoot ? { rootDir: customRoot } : {}) }),
      });
      setAnalysis((await res.json()) as AnalysisResult);
    } catch (err) {
      setAnalysis({
        ok: false,
        error: {
          code: 'ERR_NETWORK',
          title: 'No se pudo conectar con el Gateway',
          explanation: 'Verifica que el servicio :3000 esté en línea.',
          recoveryAction: { type: 'open_browser', label: 'Reintentar' },
          technicalDetails: err instanceof Error ? err.message : String(err),
        },
      });
    } finally {
      setIsLoading(false);
    }
  };

  return {
    currentPath,
    customRoot,
    isExplorerOpen,
    setIsExplorerOpen,
    browseData,
    analysis,
    isLoading,
    loadDir,
    handleSelectRootPath,
    handleResetRoot,
    analyzeTarget,
  };
}
