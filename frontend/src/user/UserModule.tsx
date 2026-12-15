/**
 * Simple Domain — Módulo Principal del Usuario Final (frontend/src/user/UserModule.tsx)
 * Namespace /user/* aislado, mismo diseño RELIC HUD y sesiones separadas por usuario.
 */

import React, { useCallback, useMemo, useState } from 'react';
import { TopBar } from '../components/layout/TopBar';
import { DismissibleErrorBanner } from '../components/layout/DismissibleErrorBanner';
import { AppRoute } from '../hooks/useRouter';
import { ControlPlaneUser } from '../services/controlPlaneService';
import { useChat } from '../hooks/useChat';
import { useModels } from '../hooks/useModels';
import { useChatShellNavigation } from '../hooks/useChatShellNavigation';
import { useDismissibleError } from '../hooks/useDismissibleError';
import { AppSidebar } from '../components/sidebar/AppSidebar';
import { getInitials } from '../components/sidebar/sidebarUtils';
import { UserRouterSwitch } from './UserRouterSwitch';
import { useUserBootstrap } from './hooks/useUserBootstrap';

export interface UserModuleProps {
  currentUser: ControlPlaneUser;
  isLocalMode?: boolean;
  onUpdateUser?: (user: ControlPlaneUser) => void;
  onOpenCloudLogin?: () => void;
  onLogout: () => void;
  currentRoute: AppRoute;
  conversationId: string | null;
  navigate: (path: string, replace?: boolean) => void;
}

const USER_CHAT_ROUTES = {
  chat: '/user/chat',
  conversation: (id: string) => `/user/c/${id}`,
  isChatRoute: (route: string) =>
    route === '/user/chat' || route === '/home' || route.startsWith('/user/c/'),
  isNewChatRoute: (route: string) => route === '/user/chat' || route === '/home',
};

export const UserModule: React.FC<UserModuleProps> = ({
  currentUser,
  isLocalMode = false,
  onUpdateUser,
  onOpenCloudLogin,
  onLogout,
  currentRoute,
  conversationId,
  navigate,
}) => {
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(false);
  const chat = useChat({ sessions: { deferInitialLoad: true } });
  const modelsManager = useModels({ enableAutoWarmup: isLocalMode, deferInitialLoad: true });
  const { enabledModels, managedCloudModels, personalCloudModels, airgapped, refreshAvailableModels } = useUserBootstrap({
    isLocalMode,
    hydrateChat: chat.hydrateInitial,
    hydrateModels: modelsManager.hydrateInitial,
  });
  const [selectedChatModelId, setSelectedChatModelId] = useState<string | null>(() => {
    try {
      const raw = localStorage.getItem('relic_selected_chat_model');
      if (!raw) return null;
      return raw.startsWith('{') ? (JSON.parse(raw) as { modelId?: string }).modelId || null : raw;
    } catch { return null; }
  });
  const handleSelectChatModel = useCallback((modelId: string, credentialId: string | null = null) => {
    setSelectedChatModelId(modelId);
    try {
      localStorage.setItem('relic_selected_chat_model', JSON.stringify({ modelId, credentialId }));
    } catch { /* ignore storage error */ }
  }, []);
  const cloudCount = airgapped ? 0 : (managedCloudModels.length + personalCloudModels.length);
  const { activeError, handleDismissError } = useDismissibleError({
    chatError: chat.error, modelsActionError: modelsManager.actionError,
    clearChatError: chat.clearError, clearModelsActionError: modelsManager.clearActionError,
  });
  const {
    isChatRoute, conversations, activeConversation, handleSelectConversation,
    handleNewConversation, handleSendMessage, handleDeleteConversation, handleBackToActiveChat,
  } = useChatShellNavigation({
    currentRoute, conversationId, navigate, chat, routes: USER_CHAT_ROUTES, deleteConfirmLabel: 'conversación',
  });

  const hasAvailableModel = isLocalMode
    ? Boolean(modelsManager.activeModel) || cloudCount > 0
    : (enabledModels.length > 0 && Boolean(modelsManager.activeModel) && modelsManager.engineOnline) || cloudCount > 0;
  const chatDisabledReason = !hasAvailableModel
    ? 'No hay modelos activos en la VPS ni credenciales Cloud configuradas.'
    : null;
  const activeDisplayModelName = useMemo(() => {
    if (selectedChatModelId) return selectedChatModelId;
    return modelsManager.activeModel?.displayName || null;
  }, [modelsManager.activeModel?.displayName, selectedChatModelId]);

  const navItems = [
    { id: 'models' as const, label: 'Modelos', onClick: () => navigate('/user/models'), badge: modelsManager.installed.length },
    { id: 'skills' as const, label: 'Skills', onClick: () => navigate('/user/skills') },
    { id: 'analytics' as const, label: 'Analítica', onClick: () => navigate('/user/analytics') },
    { id: 'config' as const, label: 'Configuración', onClick: () => navigate('/user/config') },
    { id: 'profile' as const, label: 'Mi Perfil', onClick: () => navigate('/user/profile') },
  ];
  const menuActions = [
    { id: 'models' as const, label: 'Modelos de IA', onClick: () => navigate('/user/models') },
    { id: 'skills' as const, label: 'Skills', onClick: () => navigate('/user/skills') },
    { id: 'analytics' as const, label: 'Consumo de tokens', onClick: () => navigate('/user/analytics') },
    { id: 'logout' as const, label: 'Cerrar sesión', onClick: onLogout, tone: 'danger' as const },
  ];
  const activeNavId = currentRoute.startsWith('/user/models')
    ? 'models'
    : currentRoute.startsWith('/user/skills')
      ? 'skills'
      : currentRoute.startsWith('/user/analytics')
        ? 'analytics'
        : currentRoute.startsWith('/user/config')
          ? 'config'
          : currentRoute.startsWith('/user/profile')
            ? 'profile'
            : null;
  const identity = {
    name: currentUser.name || 'Usuario',
    email: currentUser.email,
    initials: getInitials(currentUser.name || 'Usuario', 'user'),
  };

  return (
    <div className="h-screen w-full bg-canvas-deep text-gray-200 flex overflow-hidden font-mono relative">
      <AppSidebar
        isOpen={isSidebarOpen}
        onOpen={() => setIsSidebarOpen(true)}
        onClose={() => setIsSidebarOpen(false)}
        conversations={conversations}
        activeConversationId={chat.activeSessionId}
        onSelectConversation={handleSelectConversation}
        onNewConversation={handleNewConversation}
        onDeleteConversation={handleDeleteConversation}
        navItems={navItems}
        identity={identity}
        menuActions={menuActions}
        newConversationLabel="Nuevo chat"
        navAriaLabel="Navegación de usuario"
        brandSubtitle="Espacio de trabajo"
        drawerAriaLabel="Menú de usuario"
        activeNavId={activeNavId}
      />

      <div className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden">
        <TopBar
          onToggleSidebar={() => setIsSidebarOpen((prev) => !prev)}
          onLogoClick={handleNewConversation}
          isGatewayOffline={chat.isGatewayOffline}
          onRetryConnection={chat.retryConnection}
          activeSessionTitle={chat.activeSession?.title}
          onBackToActiveChat={handleBackToActiveChat}
          showBackToChat={!isChatRoute}
          activeModelName={activeDisplayModelName}
          engineWarmedUp={true}
          isWarmingUp={false}
          showWarmupStatus={false}
          activeJob={modelsManager.activeJob}
          showJobPill={currentRoute !== '/user/models'}
          onOpenModels={() => navigate('/user/models')}
        />
        {!isChatRoute && (
          <DismissibleErrorBanner message={activeError} onDismiss={handleDismissError} />
        )}
        <UserRouterSwitch
          currentRoute={currentRoute}
          currentUser={currentUser}
          isLocalMode={isLocalMode}
          selectedChatModelId={selectedChatModelId}
          onSelectChatModel={handleSelectChatModel}
          cloudModels={[...managedCloudModels, ...personalCloudModels]}
          onRefreshAvailableModels={() => void refreshAvailableModels()}
          onUpdateUser={onUpdateUser}
          onOpenCloudLogin={onOpenCloudLogin}
          onLogout={onLogout}
          navigate={navigate}
          modelsManager={modelsManager}
          isGatewayOffline={chat.isGatewayOffline}
          activeConversation={activeConversation}
          messages={chat.messages}
          isGenerating={chat.isGenerating}
          streamState={chat.streamState}
          onSendMessage={handleSendMessage}
          onStopGeneration={chat.stopGeneration}
          onRegenerate={chat.regenerateLastMessage}
          chatDisabledReason={chatDisabledReason}
          errorMessage={activeError}
          onDismissError={handleDismissError}
        />
      </div>
    </div>
  );
};

export default UserModule;
