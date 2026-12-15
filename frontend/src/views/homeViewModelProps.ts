import { useModels } from '../hooks/useModels';
import type { CloudAvailableModelItem } from '../services/controlPlaneService';

type ModelsManager = ReturnType<typeof useModels>;

export function buildHomeViewModelProps(modelsManager: ModelsManager, opts: {
  isLocalMode?: boolean;
  isAdminMode: boolean;
  modelsRoute: string;
  navigate: (path: string, replace?: boolean) => void;
  chatDisabledReason?: string | null;
  selectedChatModelId?: string | null;
  onSelectChatModel?: (modelId: string, credentialId?: string | null) => void;
  cloudModels?: CloudAvailableModelItem[];
}) {
  const local = opts.isLocalMode ?? true;
  const extraCloud = (opts.cloudModels || []).map((c) => ({
    id: c.id,
    slug: c.id,
    displayName: c.label,
    origin: 'cloud' as const,
    provider: c.provider,
    path: c.id,
    sizeBytes: 0,
    quant: 'cloud',
    family: c.provider,
    installed: true,
    active: opts.selectedChatModelId === c.id,
  }));
  const combinedModels = [...modelsManager.installed, ...(extraCloud as unknown as typeof modelsManager.installed)];
  const selectedMatch = opts.selectedChatModelId
    ? combinedModels.find((m) => m.id === opts.selectedChatModelId) || modelsManager.activeModel
    : modelsManager.activeModel;

  return {
    models: combinedModels,
    activeModel: selectedMatch,
    activeDraftModelId: modelsManager.activeDraftModelId,
    engineOnline: modelsManager.engineOnline,
    engineWarmedUp: local ? modelsManager.engineWarmedUp : true,
    isWarmingUp: local ? modelsManager.isWarmingUp : false,
    onWarmupModel: local ? modelsManager.warmupActiveModel : undefined,
    isAdminMode: opts.isAdminMode,
    isSwitchingModel: modelsManager.isSwitching,
    onSelectModel: (id: string, draftId?: string | null) => {
      if (!opts.isAdminMode && opts.onSelectChatModel) {
        const cloudMatch = (opts.cloudModels || []).find((c) => c.id === id);
        opts.onSelectChatModel(id, cloudMatch?.credentialId || null);
        return;
      }
      void modelsManager.selectModel(id, draftId ?? null);
    },
    onOpenModelsHub: () => opts.navigate(opts.modelsRoute),
    onQuickDownloadRecommended: () => {
      opts.navigate(opts.modelsRoute);
      modelsManager.startDownload('Qwen/Qwen2.5-1.5B-Instruct');
    },
    onRetryEngine: modelsManager.refreshModels,
    chatDisabledReason: opts.chatDisabledReason,
  };
}

export function buildModelsHubSharedProps(modelsManager: ModelsManager) {
  return {
    installed: modelsManager.installed,
    staging: modelsManager.staging,
    recommended: modelsManager.recommended,
    activeModel: modelsManager.activeModel,
    activeModelId: modelsManager.activeModelId,
    activeDraftModelId: modelsManager.activeDraftModelId,
    engineOnline: modelsManager.engineOnline,
    engineWarmedUp: modelsManager.engineWarmedUp,
    freeDiskGB: modelsManager.freeDiskGB,
    isLoading: modelsManager.isLoading,
    isSwitching: modelsManager.isSwitching,
    isWarmingUp: modelsManager.isWarmingUp,
    activeJob: modelsManager.activeJob,
    actionError: modelsManager.actionError,
    onClearError: modelsManager.clearActionError,
    onRefresh: modelsManager.refreshModels,
    onWarmup: modelsManager.warmupActiveModel,
    onDownload: modelsManager.startDownload,
    onConvert: modelsManager.startConversion,
    onActivateModel: (id: string) => modelsManager.selectModel(id, null),
    onDeleteInstalledModel: modelsManager.removeInstalledModel,
    onDeleteStaging: modelsManager.removeStaging,
    onCancelJob: modelsManager.cancelActiveJob,
    onDismissJob: modelsManager.dismissJobModal,
  };
}
