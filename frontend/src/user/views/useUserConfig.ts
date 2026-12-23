import { useEffect, useState } from 'react';
import { ControlPlaneUser, controlPlaneService, getStoredToken } from '../../services/controlPlaneService';

export interface UserConfigViewProps {
  currentUser: ControlPlaneUser;
  isLocalMode: boolean;
  onBackToChat: () => void;
  onOpenCloudLogin?: () => void;
  onLogout: () => void;
}

export const CARD_CLS = 'rounded-card bg-relic-surface-1 border border-relic-border hover:border-relic-border-strong transition-all duration-200 p-5 sm:p-6';
export const INPUT_CLS = 'w-full rounded-control bg-relic-bg border border-relic-border focus:border-relic-accent outline-none text-sm text-relic-text placeholder:text-relic-muted/60 transition-colors';

export function useUserConfig({ currentUser, isLocalMode }: Pick<UserConfigViewProps, 'currentUser' | 'isLocalMode'>) {
  const [sub, setSub] = useState<Awaited<ReturnType<typeof controlPlaneService.getMySubscription>> | null>(null);
  const [enableRelicAgent, setEnableRelicAgent] = useState<boolean>(true);
  const [systemPrompt, setSystemPrompt] = useState<string>('');
  const [maxTokens, setMaxTokens] = useState<number>(2048);
  const [isLoadingConfig, setIsLoadingConfig] = useState<boolean>(false);
  const [isSavingConfig, setIsSavingConfig] = useState<boolean>(false);
  const [configError, setConfigError] = useState<string | null>(null);
  const [configSaved, setConfigSaved] = useState<boolean>(false);
  const [isSandboxOpen, setIsSandboxOpen] = useState<boolean>(false);
  const hasToken = Boolean(getStoredToken());
  const sandboxPath = `/app/workspaces/${currentUser.id}`;

  useEffect(() => {
    if (isLocalMode || !hasToken) return;
    controlPlaneService.getMySubscription().then(setSub).catch(() => setSub(null));
    setIsLoadingConfig(true);
    setConfigError(null);
    controlPlaneService
      .getUserConfig()
      .then((cfg) => {
        setEnableRelicAgent(Boolean(cfg.enableRelicAgent));
        setSystemPrompt(cfg.systemPrompt ?? '');
        setMaxTokens(typeof cfg.maxTokens === 'number' ? cfg.maxTokens : 2048);
      })
      .catch((err) => setConfigError(err instanceof Error ? err.message : 'No se pudo cargar tu configuración.'))
      .finally(() => setIsLoadingConfig(false));
  }, [isLocalMode, hasToken]);

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLocalMode || !hasToken) return;
    const clampedMaxTokens = Math.min(32768, Math.max(64, Number(maxTokens) || 2048));
    setMaxTokens(clampedMaxTokens);
    setIsSavingConfig(true);
    setConfigError(null);
    setConfigSaved(false);
    try {
      const updated = await controlPlaneService.updateUserConfig({ enableRelicAgent, systemPrompt, maxTokens: clampedMaxTokens });
      setEnableRelicAgent(Boolean(updated.enableRelicAgent));
      setSystemPrompt(updated.systemPrompt ?? systemPrompt);
      setMaxTokens(typeof updated.maxTokens === 'number' ? updated.maxTokens : clampedMaxTokens);
      setConfigSaved(true);
    } catch (err) {
      setConfigError(err instanceof Error ? err.message : 'No se pudo guardar tu configuración.');
    } finally {
      setIsSavingConfig(false);
    }
  };

  return {
    sub, enableRelicAgent, setEnableRelicAgent, systemPrompt, setSystemPrompt, maxTokens, setMaxTokens,
    isLoadingConfig, isSavingConfig, configError, configSaved, setConfigSaved,
    isSandboxOpen, setIsSandboxOpen, hasToken, sandboxPath, handleSaveConfig,
  };
}
