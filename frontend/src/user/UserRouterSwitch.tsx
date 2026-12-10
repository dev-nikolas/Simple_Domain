/**
 * Simple Domain — Enrutador de Vistas para Usuario Final (/user/*)
 * Expone Chat, Modelos de IA, Conectores, Skills y Telemetría/Analítica (sin Admin ni Versiones).
 */

import React from 'react';
import { HomeView } from '../views/HomeView';
import { ConnectorsView } from '../views/ConnectorsView';
import { SkillsView } from '../views/SkillsView';
import { UserAnalyticsView } from './views/UserAnalyticsView';
import { UserConfigView } from './views/UserConfigView';
import { UserModelsView } from './views/UserModelsView';
import { UserProfileView } from './views/UserProfileView';
import { ModelsHubView } from '../admin/views/ModelsHubView';
import { ControlPlaneUser } from '../services/controlPlaneService';
import { Conversation } from '../types/conversations';
import { ChatStreamStateInfo, Message } from '../types/relic';
import { AppRoute } from '../hooks/useRouter';
import { useModels } from '../hooks/useModels';

export interface UserRouterSwitchProps {
  currentRoute: AppRoute;
  currentUser: ControlPlaneUser;
  isLocalMode?: boolean;
  onUpdateUser?: (user: ControlPlaneUser) => void;
  onOpenCloudLogin?: () => void;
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
  chatDisabledReason?: string | null;
  errorMessage?: string | null;
  onDismissError?: () => void;
}

export const UserRouterSwitch: React.FC<UserRouterSwitchProps> = ({
  currentRoute,
  currentUser,
  isLocalMode = false,
  onUpdateUser,
  onOpenCloudLogin,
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
  chatDisabledReason = null,
  errorMessage = null,
  onDismissError,
}) => {
  if (currentRoute === '/user/analytics') {
    return (
      <UserAnalyticsView
        isLocalMode={isLocalMode}
        engineOnline={modelsManager.engineOnline}
        onBackToChat={() => navigate('/user/chat')}
      />
    );
  }

  if (currentRoute === '/user/profile') {
    return (
      <UserProfileView
        currentUser={currentUser}
        isLocalMode={isLocalMode}
        onUpdateUser={onUpdateUser}
        onBackToChat={() => navigate('/user/chat')}
        onLogout={onLogout}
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
    if (isLocalMode) {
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
    return <UserModelsView onBackToChat={() => navigate('/user/chat')} />;
  }

  if (currentRoute === '/user/connectors') {
    return <ConnectorsView userRole="user" />;
  }

  if (currentRoute === '/user/skills') {
    return <SkillsView />;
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
      engineWarmedUp={isLocalMode ? modelsManager.engineWarmedUp : true}
      isWarmingUp={isLocalMode ? modelsManager.isWarmingUp : false}
      onWarmupModel={isLocalMode ? modelsManager.warmupActiveModel : undefined}
      isAdminMode={false}
      isSwitchingModel={modelsManager.isSwitching}
      onSelectModel={modelsManager.selectModel}
      onOpenModelsHub={() => navigate('/user/models')}
      onQuickDownloadRecommended={() => {
        navigate('/user/models');
        modelsManager.startDownload('Qwen/Qwen2.5-1.5B-Instruct');
      }}
      onRetryEngine={modelsManager.refreshModels}
      chatDisabledReason={chatDisabledReason}
      errorMessage={errorMessage}
      onDismissError={onDismissError}
    />
  );
};

export default UserRouterSwitch;
