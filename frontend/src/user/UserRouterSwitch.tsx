import React, { Suspense, lazy } from 'react';
import { ControlPlaneUser, CloudAvailableModelItem } from '../services/controlPlaneService';
import { Conversation } from '../types/conversations';
import { ChatStreamStateInfo, Message } from '../types/relic';
import { AppRoute } from '../hooks/useRouter';
import { useModels } from '../hooks/useModels';
import { buildHomeViewModelProps } from '../views/homeViewModelProps';
import { ViewLoadingFallback } from '../components/layout/ViewLoadingFallback';
import { ErrorBoundary } from '../components/layout/ErrorBoundary';

const HomeView = lazy(() => import('../views/HomeView').then((m) => ({ default: m.HomeView })));
const ConnectorsView = lazy(() => import('../views/ConnectorsView').then((m) => ({ default: m.ConnectorsView })));
const SkillsView = lazy(() => import('../views/SkillsView').then((m) => ({ default: m.SkillsView })));
const UserAnalyticsView = lazy(() => import('./views/UserAnalyticsView').then((m) => ({ default: m.UserAnalyticsView })));
const UserConfigView = lazy(() => import('./views/UserConfigView').then((m) => ({ default: m.UserConfigView })));
const UserModelsView = lazy(() => import('./views/UserModelsView').then((m) => ({ default: m.UserModelsView })));
const UserProfileView = lazy(() => import('./views/UserProfileView').then((m) => ({ default: m.UserProfileView })));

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
  selectedChatModelId?: string | null;
  onSelectChatModel?: (modelId: string, credentialId?: string | null) => void;
  cloudModels?: CloudAvailableModelItem[];
  onRefreshAvailableModels?: () => void;
}

export const UserRouterSwitch: React.FC<UserRouterSwitchProps> = ({
  currentRoute, currentUser, isLocalMode = false, onUpdateUser, onOpenCloudLogin, onLogout,
  navigate, modelsManager, isGatewayOffline, activeConversation, messages, isGenerating, streamState,
  onSendMessage, onStopGeneration, onRegenerate, chatDisabledReason = null, errorMessage = null, onDismissError,
  selectedChatModelId = null, onSelectChatModel, cloudModels = [], onRefreshAvailableModels,
}) => {
  let content: React.ReactNode;
  if (currentRoute === '/user/analytics') {
    content = <UserAnalyticsView isLocalMode={isLocalMode} engineOnline={modelsManager.engineOnline} onBackToChat={() => navigate('/user/chat')} />;
  } else if (currentRoute === '/user/profile') {
    content = <UserProfileView currentUser={currentUser} isLocalMode={isLocalMode} onUpdateUser={onUpdateUser} onBackToChat={() => navigate('/user/chat')} onLogout={onLogout} />;
  } else if (currentRoute === '/user/config') {
    content = <UserConfigView currentUser={currentUser} isLocalMode={isLocalMode} onBackToChat={() => navigate('/user/chat')} onOpenCloudLogin={onOpenCloudLogin} onLogout={onLogout} />;
  } else if (currentRoute === '/user/models') {
    content = (
      <UserModelsView
        onBackToChat={() => navigate('/user/chat')}
        installedHostModels={modelsManager.installed}
        activeHostModelId={modelsManager.activeModelId}
        engineOnline={modelsManager.engineOnline}
        isLocalMode={isLocalMode}
        selectedChatModelId={selectedChatModelId}
        onSelectChatModel={onSelectChatModel}
        onRefreshHostModels={() => {
          void modelsManager.refreshModels();
          onRefreshAvailableModels?.();
        }}
      />
    );
  } else if (currentRoute === '/user/connectors') {
    content = <ConnectorsView userRole="user" />;
  } else if (currentRoute === '/user/skills') {
    content = <SkillsView />;
  } else {
    content = (
      <HomeView
        activeConversation={activeConversation}
        streamMessages={messages}
        isGenerating={isGenerating}
        streamState={streamState}
        onSendMessage={onSendMessage}
        onStopGeneration={onStopGeneration}
        onRegenerate={onRegenerate}
        isGatewayOffline={isGatewayOffline}
        {...buildHomeViewModelProps(modelsManager, { isLocalMode, isAdminMode: false, modelsRoute: '/user/models', navigate, chatDisabledReason, selectedChatModelId, onSelectChatModel, cloudModels })}
        errorMessage={errorMessage}
        onDismissError={onDismissError}
      />
    );
  }

  return (
    <ErrorBoundary key={currentRoute} fallbackTitle="No se pudo cargar esta vista">
      <Suspense fallback={<ViewLoadingFallback />}>{content}</Suspense>
    </ErrorBoundary>
  );
};
