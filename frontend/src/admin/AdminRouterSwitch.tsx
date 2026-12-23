import React, { Suspense, lazy } from 'react';
import { ControlPlaneUser } from '../services/controlPlaneService';
import { Conversation } from '../types/conversations';
import { ChatStreamStateInfo, Message } from '../types/relic';
import { AppRoute } from '../hooks/useRouter';
import { useModels } from '../hooks/useModels';
import { useAdminModelsPolicy } from './hooks/useAdminModelsPolicy';
import { buildHomeViewModelProps, buildModelsHubSharedProps } from '../views/homeViewModelProps';
import { ViewLoadingFallback } from '../components/layout/ViewLoadingFallback';
import { ErrorBoundary } from '../components/layout/ErrorBoundary';

const HomeView = lazy(() => import('../views/HomeView').then((m) => ({ default: m.HomeView })));
const ConnectorsView = lazy(() => import('../views/ConnectorsView').then((m) => ({ default: m.ConnectorsView })));
const SkillsView = lazy(() => import('../views/SkillsView').then((m) => ({ default: m.SkillsView })));
const ModelsHubView = lazy(() => import('./views/ModelsHubView').then((m) => ({ default: m.ModelsHubView })));
const AnalystDashboardView = lazy(() => import('./views/AnalystDashboardView').then((m) => ({ default: m.AnalystDashboardView })));
const AdminUsersView = lazy(() => import('./views/AdminUsersView').then((m) => ({ default: m.AdminUsersView })));
const AdminAuditView = lazy(() => import('./views/AdminAuditView').then((m) => ({ default: m.AdminAuditView })));
const AdminServersView = lazy(() => import('./views/AdminServersView').then((m) => ({ default: m.AdminServersView })));
const AdminConfigView = lazy(() => import('./views/AdminConfigView').then((m) => ({ default: m.AdminConfigView })));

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

  let content: React.ReactNode;
  if (currentRoute === '/admin' || currentRoute === '/admin/users') {
    content = <AdminUsersView currentUser={currentUser} onBackToChat={() => navigate('/admin/chat')} />;
  } else if (currentRoute === '/admin/config') {
    content = <AdminConfigView onBackToChat={() => navigate('/admin/chat')} />;
  } else if (currentRoute === '/admin/audit') {
    content = <AdminAuditView onBackToChat={() => navigate('/admin/chat')} />;
  } else if (currentRoute === '/admin/servers') {
    content = <AdminServersView onBackToChat={() => navigate('/admin/chat')} />;
  } else if (currentRoute === '/admin/analytics') {
    content = <AnalystDashboardView currentUser={currentUser} onLogout={onLogout} onBackToChat={() => navigate('/admin/chat')} />;
  } else if (currentRoute.startsWith('/admin/models')) {
    content = (
      <ModelsHubView
        userRole="admin"
        currentRoute={currentRoute}
        onNavigateRoute={(route) => navigate(route)}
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
  } else if (currentRoute === '/admin/connectors') {
    content = <ConnectorsView userRole="admin" />;
  } else if (currentRoute === '/admin/skills') {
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
        {...buildHomeViewModelProps(modelsManager, { isAdminMode: true, modelsRoute: '/admin/models', navigate })}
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
