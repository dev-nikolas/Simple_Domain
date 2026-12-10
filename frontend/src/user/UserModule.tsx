/**
 * Simple Domain — Módulo Principal del Usuario Final (frontend/src/user/UserModule.tsx)
 * Namespace /user/* aislado, mismo diseño RELIC HUD y sesiones separadas por usuario.
 */

import React, { useEffect, useRef, useState } from 'react';
import { TopBar } from '../components/layout/TopBar';
import { DismissibleErrorBanner } from '../components/layout/DismissibleErrorBanner';
import { AppRoute } from '../hooks/useRouter';
import { ControlPlaneUser, controlPlaneService, getStoredToken } from '../services/controlPlaneService';
import { fetchBootstrap } from '../services/bootstrapApi';
import { useChat } from '../hooks/useChat';
import { useModels } from '../hooks/useModels';
import { useChatShellNavigation } from '../hooks/useChatShellNavigation';
import { useDismissibleError } from '../hooks/useDismissibleError';
import { AppSidebar } from '../components/sidebar/AppSidebar';
import { getInitials } from '../components/sidebar/sidebarUtils';
import { UserRouterSwitch } from './UserRouterSwitch';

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
  const [enabledModels, setEnabledModels] = useState<string[]>([]);
  const chat = useChat({ sessions: { deferInitialLoad: true } });
  const modelsManager = useModels({ enableAutoWarmup: isLocalMode, deferInitialLoad: true });
  const { activeError, handleDismissError } = useDismissibleError({
    chatError: chat.error,
    modelsActionError: modelsManager.actionError,
    clearChatError: chat.clearError,
    clearModelsActionError: modelsManager.clearActionError,
  });
  const {
    isChatRoute,
    conversations,
    activeConversation,
    handleSelectConversation,
    handleNewConversation,
    handleSendMessage,
    handleDeleteConversation,
    handleBackToActiveChat,
  } = useChatShellNavigation({
    currentRoute,
    conversationId,
    navigate,
    chat,
    routes: USER_CHAT_ROUTES,
    deleteConfirmLabel: 'conversación',
  });

  const bootstrapRanRef = useRef(false);
  useEffect(() => {
    if (bootstrapRanRef.current) return;
    bootstrapRanRef.current = true;
    let cancelled = false;

    const loadEnabledModelsFallback = async () => {
      if (isLocalMode || !getStoredToken()) {
        if (!cancelled) setEnabledModels([]);
        return;
      }
      try {
        const res = await controlPlaneService.getAvailableModels();
        if (cancelled) return;
        setEnabledModels(Array.isArray(res.enabledModels) ? res.enabledModels : []);
      } catch {
        if (!cancelled) setEnabledModels([]);
      }
    };

    (async () => {
      try {
        const snap = await fetchBootstrap();
        if (cancelled) return;
        void chat.hydrateInitial(Array.isArray(snap.sessions) ? snap.sessions : null);
        void modelsManager.hydrateInitial(snap.modelsOverview ?? null);

        const raw = snap.raw as Record<string, unknown> | null;
        const rawEnabled =
          (raw && Array.isArray(raw.enabledModels) ? (raw.enabledModels as string[]) : null) ||
          (raw && raw.modelsOverview && typeof raw.modelsOverview === 'object' && Array.isArray((raw.modelsOverview as Record<string, unknown>).enabledModels)
            ? ((raw.modelsOverview as Record<string, unknown>).enabledModels as string[])
            : null);
        if (rawEnabled) {
          setEnabledModels(rawEnabled);
        } else {
          await loadEnabledModelsFallback();
        }
      } catch {
        if (cancelled) return;
        void chat.hydrateInitial(null);
        void modelsManager.hydrateInitial(null);
        await loadEnabledModelsFallback();
      }
    })();

    return () => {
      cancelled = true;
    };
    // Mount-once: bootstrap solo al entrar a la sesión. No refetch por cambio de ruta.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Refresh explícito de enabledModels solo por cambio de modo local (no por ruta).
  const prevLocalModeRef = useRef(isLocalMode);
  useEffect(() => {
    if (prevLocalModeRef.current === isLocalMode) return;
    prevLocalModeRef.current = isLocalMode;
    if (isLocalMode || !getStoredToken()) {
      setEnabledModels([]);
      return;
    }
    let cancelled = false;
    controlPlaneService
      .getAvailableModels()
      .then((res) => {
        if (cancelled) return;
        setEnabledModels(Array.isArray(res.enabledModels) ? res.enabledModels : []);
      })
      .catch(() => {
        if (!cancelled) setEnabledModels([]);
      });
    return () => {
      cancelled = true;
    };
  }, [isLocalMode]);

  const hasAvailableModel = isLocalMode
    ? Boolean(modelsManager.activeModel)
    : enabledModels.length > 0 && Boolean(modelsManager.activeModel) && modelsManager.engineOnline;
  const chatDisabledReason = !hasAvailableModel
    ? 'No hay modelos activos o habilitados por el administrador en este momento.'
    : null;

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
          activeModelName={modelsManager.activeModel?.displayName || null}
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
