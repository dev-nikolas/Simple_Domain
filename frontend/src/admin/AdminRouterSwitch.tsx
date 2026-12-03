import React, { useEffect, useState } from 'react';
import { HomeView } from '../views/HomeView';
import { ConnectorsView } from '../views/ConnectorsView';
import { SkillsView } from '../views/SkillsView';
import { PlansView } from '../views/PlansView';
import { ModelsHubView } from './views/ModelsHubView';
import { AnalystDashboardView } from './views/AnalystDashboardView';
import { AdminUsersView } from './views/AdminUsersView';
import { AdminDashboardView } from './views/AdminDashboardView';
import { AdminServersView } from './views/AdminServersView';
import {
  ControlPlaneUser,
  ModelPolicyToggleScope,
  ModelsPolicy,
  controlPlaneService,
} from '../services/controlPlaneService';
import { Conversation } from '../types/conversations';
import { ChatStreamStateInfo, Message } from '../types/relic';
import { AppRoute } from '../hooks/useRouter';
import { useModels } from '../hooks/useModels';

export interface AdminRouterSwitchProps {
  currentRoute: AppRoute;
  currentUser: ControlPlaneUser;
  onUpdateUser: (user: ControlPlaneUser) => void;
  onLogout: () => void;
  navigate: (path: string, replace?: boolean) => void;
  modelsManager: ReturnType<typeof useModels>;
  isGatewayOffline: boolean;
  activeConversation: Conversation | null;
  messages: Message[];
  isGenerating: boolean;
  streamState?: ChatStreamStateInfo;
  onSendMessage: (text: string) => void;
  onStopGeneration: () => void;
  onRegenerate: () => void;
  errorMessage?: string | null;
  onDismissError?: () => void;
}

export const AdminRouterSwitch: React.FC<AdminRouterSwitchProps> = ({
  currentRoute,
  currentUser,
  onUpdateUser,
  onLogout,
  navigate,
  modelsManager,
  isGatewayOffline,
  activeConversation,
  messages,
  isGenerating,
  streamState,
  onSendMessage,
  onStopGeneration,
  onRegenerate,
  errorMessage = null,
  onDismissError,
}) => {
  const [modelsPolicy, setModelsPolicy] = useState<ModelsPolicy | null>(null);
  const [togglingPolicyKey, setTogglingPolicyKey] = useState<string | null>(null);

  useEffect(() => {
    if (currentRoute !== '/admin/models') return;
    let cancelled = false;
    controlPlaneService
      .getModelsPolicy()
      .then((policy) => {
        if (!cancelled) setModelsPolicy(policy);
      })
      .catch(() => {
        // Ignorar si control-plane no está disponible
      });
    return () => {
      cancelled = true;
    };
  }, [currentRoute]);

  const handleToggleModelPolicy = async (
    modelId: string,
    scope: ModelPolicyToggleScope,
    enabled: boolean,
    userId?: string
  ) => {
    const key = `${scope}:${userId ?? ''}:${modelId}`;
    setTogglingPolicyKey(key);
    try {
      const saved = await controlPlaneService.toggleModelPolicy({
        modelId,
        scope,
        enabled,
        ...(userId ? { userId } : {}),
      });
      setModelsPolicy(saved);
    } finally {
      setTogglingPolicyKey(null);
    }
  };

  const togglingPublishModelId = togglingPolicyKey?.startsWith('enabled::')
    ? togglingPolicyKey.slice('enabled::'.length)
    : null;
  const togglingRecommendModelId = togglingPolicyKey?.startsWith('recommended::')
    ? togglingPolicyKey.slice('recommended::'.length)
    : null;
  const togglingUserModelKey = togglingPolicyKey?.startsWith('userRecommended:')
    ? togglingPolicyKey
    : null;

  if (currentRoute === '/admin') {
    return (
      <AdminDashboardView
        currentUser={currentUser}
        engineOnline={modelsManager.engineOnline}
        isGatewayOffline={isGatewayOffline}
        installedModelsCount={modelsManager.installed.length}
        activeModelName={modelsManager.activeModel?.displayName || null}
        onNavigate={(route) => navigate(route)}
      />
    );
  }
  if (currentRoute === '/admin/users') {
    return (
      <AdminUsersView
        currentUser={currentUser}
        onBackToChat={() => navigate('/admin/chat')}
      />
    );
  }
  if (currentRoute === '/admin/servers') {
    return <AdminServersView onBackToChat={() => navigate('/admin/chat')} />;
  }
  if (currentRoute === '/admin/analytics') {
    return (
      <AnalystDashboardView
        currentUser={currentUser}
        onLogout={onLogout}
        onBackToChat={() => navigate('/admin/chat')}
      />
    );
  }
  if (currentRoute === '/admin/versions') {
    return (
      <PlansView
        currentUser={currentUser}
        onPlanUpgraded={onUpdateUser}
        onBack={() => navigate('/admin')}
      />
    );
  }
  if (currentRoute === '/admin/models') {
    return (
      <ModelsHubView
        userRole="admin"
        onBackToChat={() => navigate('/admin/chat')}
        installed={modelsManager.installed}
        staging={modelsManager.staging}
        recommended={modelsManager.recommended}
        activeModel={modelsManager.activeModel}
        activeModelId={modelsManager.activeModelId}
        activeDraftModelId={modelsManager.activeDraftModelId}
        engineOnline={modelsManager.engineOnline}
        engineWarmedUp={modelsManager.engineWarmedUp}
        freeDiskGB={modelsManager.freeDiskGB}
        isLoading={modelsManager.isLoading}
        isSwitching={modelsManager.isSwitching}
        isWarmingUp={modelsManager.isWarmingUp}
        activeJob={modelsManager.activeJob}
        actionError={modelsManager.actionError}
        onClearError={modelsManager.clearActionError}
        onRefresh={modelsManager.refreshModels}
        onWarmup={modelsManager.warmupActiveModel}
        onDownload={modelsManager.startDownload}
        onConvert={modelsManager.startConversion}
        onActivateModel={(id) => modelsManager.selectModel(id, null)}
        onDeleteInstalledModel={modelsManager.removeInstalledModel}
        onDeleteStaging={modelsManager.removeStaging}
        onCancelJob={modelsManager.cancelActiveJob}
        onDismissJob={modelsManager.dismissJobModal}
        modelsPolicy={modelsPolicy}
        onTogglePublishModel={(id) =>
          void handleToggleModelPolicy(
            id,
            'enabled',
            !(modelsPolicy?.enabledModels ?? []).includes(id)
          )
        }
        onToggleRecommendModel={(id) =>
          void handleToggleModelPolicy(
            id,
            'recommended',
            !(modelsPolicy?.globalRecommended ?? []).includes(id)
          )
        }
        onToggleUserRecommendModel={(userId, modelId, enabled) =>
          void handleToggleModelPolicy(modelId, 'userRecommended', enabled, userId)
        }
        togglingPublishModelId={togglingPublishModelId}
        togglingRecommendModelId={togglingRecommendModelId}
        togglingUserModelKey={togglingUserModelKey}
      />
    );
  }
  if (currentRoute === '/admin/connectors') {
    return <ConnectorsView userRole={currentUser.role} />;
  }
  if (currentRoute === '/admin/skills') {
    return <SkillsView />;
  }
  if (currentRoute === '/plans') {
    return (
      <PlansView
        currentUser={currentUser}
        onPlanUpgraded={onUpdateUser}
        onBack={() => navigate('/chat')}
      />
    );
  }
  return (
    <HomeView
      activeConversation={activeConversation}
      streamMessages={messages}
      isGenerating={isGenerating}
      streamState={streamState}
      onSendMessage={onSendMessage}
      onStopGeneration={onStopGeneration}
      onRegenerate={onRegenerate}
      isGatewayOffline={isGatewayOffline}
      models={modelsManager.installed}
      activeModel={modelsManager.activeModel}
      activeDraftModelId={modelsManager.activeDraftModelId}
      engineOnline={modelsManager.engineOnline}
      engineWarmedUp={modelsManager.engineWarmedUp}
      isWarmingUp={modelsManager.isWarmingUp}
      onWarmupModel={modelsManager.warmupActiveModel}
      isAdminMode={true}
      isSwitchingModel={modelsManager.isSwitching}
      onSelectModel={modelsManager.selectModel}
      onOpenModelsHub={() => navigate('/admin/models')}
      onQuickDownloadRecommended={() => {
        navigate('/admin/models');
        modelsManager.startDownload('Qwen/Qwen2.5-1.5B-Instruct');
      }}
      onRetryEngine={modelsManager.refreshModels}
      errorMessage={errorMessage}
      onDismissError={onDismissError}
    />
  );
};
