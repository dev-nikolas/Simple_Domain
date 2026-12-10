import React, { Suspense, lazy } from 'react';
import { ControlPlaneUser } from '../services/controlPlaneService';
import { Conversation } from '../types/conversations';
import { ChatStreamStateInfo, Message } from '../types/relic';
import { AppRoute } from '../hooks/useRouter';
import { useModels } from '../hooks/useModels';
import { buildHomeViewModelProps, buildModelsHubSharedProps } from '../views/homeViewModelProps';
import { ViewLoadingFallback } from '../components/layout/ViewLoadingFallback';

const HomeView = lazy(() => import('../views/HomeView').then((m) => ({ default: m.HomeView })));
const ConnectorsView = lazy(() => import('../views/ConnectorsView').then((m) => ({ default: m.ConnectorsView })));
const SkillsView = lazy(() => import('../views/SkillsView').then((m) => ({ default: m.SkillsView })));
const UserAnalyticsView = lazy(() => import('./views/UserAnalyticsView').then((m) => ({ default: m.UserAnalyticsView })));
const UserConfigView = lazy(() => import('./views/UserConfigView').then((m) => ({ default: m.UserConfigView })));
const UserModelsView = lazy(() => import('./views/UserModelsView').then((m) => ({ default: m.UserModelsView })));
const UserProfileView = lazy(() => import('./views/UserProfileView').then((m) => ({ default: m.UserProfileView })));
const ModelsHubView = lazy(() => import('../admin/views/ModelsHubView').then((m) => ({ default: m.ModelsHubView })));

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
  currentRoute, currentUser, isLocalMode = false, onUpdateUser, onOpenCloudLogin, onLogout,
  navigate, modelsManager, isGatewayOffline, activeConversation, messages, isGenerating, streamState,
  onSendMessage, onStopGeneration, onRegenerate, chatDisabledReason = null, errorMessage = null, onDismissError,
}) => {
  let content: React.ReactNode;
  if (currentRoute === '/user/analytics') {
    content = <UserAnalyticsView isLocalMode={isLocalMode} engineOnline={modelsManager.engineOnline} onBackToChat={() => navigate('/user/chat')} />;
  } else if (currentRoute === '/user/profile') {
    content = <UserProfileView currentUser={currentUser} isLocalMode={isLocalMode} onUpdateUser={onUpdateUser} onBackToChat={() => navigate('/user/chat')} onLogout={onLogout} />;
  } else if (currentRoute === '/user/config') {
    content = <UserConfigView currentUser={currentUser} isLocalMode={isLocalMode} onBackToChat={() => navigate('/user/chat')} onOpenCloudLogin={onOpenCloudLogin} onLogout={onLogout} />;
  } else if (currentRoute === '/user/models') {
    content = isLocalMode
      ? <ModelsHubView userRole="user" onBackToChat={() => navigate('/user/chat')} {...buildModelsHubSharedProps(modelsManager)} />
      : <UserModelsView onBackToChat={() => navigate('/user/chat')} />;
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
        {...buildHomeViewModelProps(modelsManager, { isLocalMode, isAdminMode: false, modelsRoute: '/user/models', navigate, chatDisabledReason })}
        errorMessage={errorMessage}
        onDismissError={onDismissError}
      />
    );
  }

  return <Suspense fallback={<ViewLoadingFallback />}>{content}</Suspense>;
};
