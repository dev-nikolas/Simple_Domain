import React from 'react';
import { HomeView } from '../views/HomeView';
import { ConnectorsView } from '../views/ConnectorsView';
import { SkillsView } from '../views/SkillsView';
import { ModelsHubView } from './views/ModelsHubView';
import { AnalystDashboardView } from './views/AnalystDashboardView';
import { AdminUsersView } from './views/AdminUsersView';
import { AdminDashboardView } from './views/AdminDashboardView';
import { AdminServersView } from './views/AdminServersView';
import { ControlPlaneUser } from '../services/controlPlaneService';
import { Conversation } from '../types/conversations';
import { ChatStreamStateInfo, Message } from '../types/relic';
import { AppRoute } from '../hooks/useRouter';
import { useModels } from '../hooks/useModels';
import { useAdminModelsPolicy } from './hooks/useAdminModelsPolicy';
import { buildHomeViewModelProps, buildModelsHubSharedProps } from '../views/homeViewModelProps';

export interface AdminRouterSwitchProps {
  currentRoute: AppRoute;
  currentUser: ControlPlaneUser;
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
  currentRoute, currentUser, onLogout, navigate, modelsManager, isGatewayOffline,
  activeConversation, messages, isGenerating, streamState, onSendMessage, onStopGeneration, onRegenerate,
  errorMessage = null, onDismissError,
}) => {
  const policy = useAdminModelsPolicy(currentRoute);
  const publishedSet = new Set(policy.modelsPolicy?.enabledModels ?? []);
  const recommendedSet = new Set(policy.modelsPolicy?.globalRecommended ?? []);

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
  if (currentRoute === '/admin/users') return <AdminUsersView currentUser={currentUser} onBackToChat={() => navigate('/admin/chat')} />;
  if (currentRoute === '/admin/servers') return <AdminServersView onBackToChat={() => navigate('/admin/chat')} />;
  if (currentRoute === '/admin/analytics') return <AnalystDashboardView currentUser={currentUser} onLogout={onLogout} onBackToChat={() => navigate('/admin/chat')} />;
  if (currentRoute === '/admin/models') {
    return (
      <ModelsHubView
        userRole="admin"
        onBackToChat={() => navigate('/admin/chat')}
        {...buildModelsHubSharedProps(modelsManager)}
        modelsPolicy={policy.modelsPolicy}
        onTogglePublishModel={(id) => policy.handleToggleModelPolicy(id, 'enabled', !publishedSet.has(id))}
        onToggleRecommendModel={(id) => policy.handleToggleModelPolicy(id, 'recommended', !recommendedSet.has(id))}
        onToggleUserRecommendModel={(userId, modelId, enabled) => policy.handleToggleModelPolicy(modelId, 'userRecommended', enabled, userId)}
        togglingPublishModelId={policy.togglingPublishModelId}
        togglingRecommendModelId={policy.togglingRecommendModelId}
        togglingUserModelKey={policy.togglingUserModelKey}
      />
    );
  }
  if (currentRoute === '/admin/connectors') return <ConnectorsView userRole="admin" />;
  if (currentRoute === '/admin/skills') return <SkillsView />;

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
      {...buildHomeViewModelProps(modelsManager, { isAdminMode: true, modelsRoute: '/admin/models', navigate })}
      errorMessage={errorMessage}
      onDismissError={onDismissError}
    />
  );
};
