import { useModels } from '../hooks/useModels';

type ModelsManager = ReturnType<typeof useModels>;

export function buildHomeViewModelProps(modelsManager: ModelsManager, opts: {
  isLocalMode?: boolean;
  isAdminMode: boolean;
  modelsRoute: string;
  navigate: (path: string, replace?: boolean) => void;
  chatDisabledReason?: string | null;
}) {
  const local = opts.isLocalMode ?? true;
  return {
    models: modelsManager.installed,
    activeModel: modelsManager.activeModel,
    activeDraftModelId: modelsManager.activeDraftModelId,
    engineOnline: modelsManager.engineOnline,
    engineWarmedUp: local ? modelsManager.engineWarmedUp : true,
    isWarmingUp: local ? modelsManager.isWarmingUp : false,
    onWarmupModel: local ? modelsManager.warmupActiveModel : undefined,
    isAdminMode: opts.isAdminMode,
    isSwitchingModel: modelsManager.isSwitching,
    onSelectModel: modelsManager.selectModel,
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
