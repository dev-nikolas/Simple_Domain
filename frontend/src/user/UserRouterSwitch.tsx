/**
 * Simple Domain — Enrutador de Vistas para Usuario Final (/user/*)
 * Expone Chat, Modelos de IA, Habilidades, Memoria y Telemetría/Analítica (sin Admin ni Versiones).
 */

import React from 'react';
import { HomeView } from '../admin/views/HomeView';
import { ModelsHubView } from '../admin/views/ModelsHubView';
import { AbilitiesView } from '../admin/views/AbilitiesView';
import { MemoryView } from '../admin/views/MemoryView';
import { UserAnalyticsView } from './views/UserAnalyticsView';
import { UserConfigView } from './views/UserConfigView';
import { ControlPlaneUser } from '../services/controlPlaneService';
import { Conversation } from '../types/conversations';
import { Message } from '../types/relic';
import { AppRoute } from '../hooks/useRouter';
import { useModels } from '../hooks/useModels';

export interface UserRouterSwitchProps {
  currentRoute: AppRoute;
  currentUser: ControlPlaneUser;
  isLocalMode?: boolean;
  onOpenCloudLogin?: () => void;
  onLogout: () => void;
  navigate: (path: string, replace?: boolean) => void;
  modelsManager: ReturnType<typeof useModels>;
  isGatewayOffline: boolean;
  activeConversation: Conversation | null;
  messages: Message[];
  isGenerating: boolean;
  onSendMessage: (text: string) => void;
  onStopGeneration: () => void;
  onRegenerate: () => void;
}

export const UserRouterSwitch: React.FC<UserRouterSwitchProps> = ({
  currentRoute,
  currentUser,
  isLocalMode = false,
  onOpenCloudLogin,
  onLogout,
  navigate,
  modelsManager,
  isGatewayOffline,
  activeConversation,
  messages,
  isGenerating,
  onSendMessage,
  onStopGeneration,
  onRegenerate,
}) => {
  if (currentRoute === '/user/analytics') {
    return (
      <UserAnalyticsView
        isLocalMode={isLocalMode}
        engineOnline={modelsManager.engineOnline}
        engineWarmedUp={modelsManager.engineWarmedUp}
        isWarmingUp={modelsManager.isWarmingUp}
        onWarmup={modelsManager.warmupActiveModel}
        onBackToChat={() => navigate('/user/chat')}
      />
    );
  }

  if (currentRoute === '/user/config') {
    return (
      <UserConfigView
        currentUser={currentUser}
        isLocalMode={isLocalMode}
        onBackToChat={() => navigate('/user/chat')}
        onOpenCloudLogin={onOpenCloudLogin}
        onLogout={onLogout}
      />
    );
  }

  if (currentRoute === '/user/models') {
    return (
      <ModelsHubView
        userRole="user"
        onBackToChat={() => navigate('/user/chat')}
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
      />
    );
  }

  if (currentRoute === '/user/abilities') {
    return <AbilitiesView />;
  }

  if (currentRoute === '/user/memory') {
    return <MemoryView />;
  }

  return (
    <HomeView
      activeConversation={activeConversation}
      streamMessages={messages}
      isGenerating={isGenerating}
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
      isSwitchingModel={modelsManager.isSwitching}
      onSelectModel={modelsManager.selectModel}
      onOpenModelsHub={() => navigate('/user/models')}
      onQuickDownloadRecommended={() => {
        navigate('/user/models');
        modelsManager.startDownload('Qwen/Qwen2.5-1.5B-Instruct');
      }}
      onRetryEngine={modelsManager.refreshModels}
    />
  );
};

export default UserRouterSwitch;
