/**
 * Simple Domain — Enrutador de Vistas para Usuario Final (/user/*)
 * Expone Chat, Modelos de IA, Habilidades, Memoria y Telemetría/Analítica (sin Admin ni Versiones).
 */

import React from 'react';
import { HomeView } from '../views/HomeView';
import { AbilitiesView } from '../views/AbilitiesView';
import { MemoryView } from '../views/MemoryView';
import { UserAnalyticsView } from './views/UserAnalyticsView';
import { UserConfigView } from './views/UserConfigView';
import { UserModelsView } from './views/UserModelsView';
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
  chatDisabledReason?: string | null;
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
  chatDisabledReason = null,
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
    return <UserModelsView onBackToChat={() => navigate('/user/chat')} />;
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
      chatDisabledReason={chatDisabledReason}
    />
  );
};

export default UserRouterSwitch;
