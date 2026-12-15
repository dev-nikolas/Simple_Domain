import React, { useState } from 'react';
import { AppSidebar } from '../components/sidebar/AppSidebar';
import { TopBar } from '../components/layout/TopBar';
import { DismissibleErrorBanner } from '../components/layout/DismissibleErrorBanner';
import { AdminRouterSwitch } from './AdminRouterSwitch';
import { AppRoute } from '../hooks/useRouter';
import { ControlPlaneUser } from '../services/controlPlaneService';
import { useChat } from '../hooks/useChat';
import { useModels } from '../hooks/useModels';
import { useChatShellNavigation } from '../hooks/useChatShellNavigation';
import { useDismissibleError } from '../hooks/useDismissibleError';
import { formatRoleLabel, getInitials } from '../components/sidebar/sidebarUtils';

export interface AdminModuleProps {
  currentUser: ControlPlaneUser;
  onLogout: () => void;
  currentRoute: AppRoute;
  conversationId: string | null;
  navigate: (path: string, replace?: boolean) => void;
}

const buildAdminChatRoutes = (isAdmin: boolean) => ({
  chat: isAdmin ? '/admin/chat' : '/chat',
  conversation: (id: string) => (isAdmin ? `/admin/c/${id}` : `/c/${id}`),
  isChatRoute: (route: string) =>
    route === '/admin/chat' || route === '/chat' || route === '/home' || route.startsWith('/admin/c/') || route.startsWith('/c/'),
  isNewChatRoute: (route: string) => route === '/admin/chat' || route === '/home',
});

export const AdminModule: React.FC<AdminModuleProps> = ({ currentUser, onLogout, currentRoute, conversationId, navigate }) => {
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(false);
  const chat = useChat();
  const modelsManager = useModels();
  const { activeError, handleDismissError } = useDismissibleError({
    chatError: chat.error,
    modelsActionError: modelsManager.actionError,
    clearChatError: chat.clearError,
    clearModelsActionError: modelsManager.clearActionError,
  });
  const isAdmin = currentUser.role === 'admin';
  const isAnalyst = currentUser.role === 'analyst';
  const activeNavId = currentRoute.startsWith('/admin/models')
    ? 'models'
    : currentRoute.startsWith('/admin/connectors')
      ? 'connectors'
      : currentRoute.startsWith('/admin/skills')
        ? 'skills'
        : currentRoute.startsWith('/admin/users')
          ? 'users'
          : currentRoute.startsWith('/admin/config')
            ? 'config'
            : currentRoute.startsWith('/admin/servers')
              ? 'servers'
              : currentRoute.startsWith('/admin/audit')
                ? 'audit'
                : currentRoute.startsWith('/admin/analytics')
                  ? 'analytics'
                  : null;
  const {
    isChatRoute, conversations, activeConversation, handleSelectConversation,
    handleNewConversation, handleSendMessage, handleDeleteConversation,
  } = useChatShellNavigation({
    currentRoute, conversationId, navigate, chat,
    routes: buildAdminChatRoutes(isAdmin),
    deleteConfirmLabel: 'sesión',
  });
  const handleBackToActiveChat = () => {
    if (chat.activeSessionId) navigate(isAdmin ? `/admin/c/${chat.activeSessionId}` : `/c/${chat.activeSessionId}`);
    else navigate(isAdmin ? '/admin/chat' : '/chat');
  };

  const identity = {
    name: currentUser.name || (isAdmin ? 'Administrador' : 'Usuario'),
    email: currentUser.email,
    initials: getInitials(currentUser.name || (isAdmin ? 'Administrador' : 'Usuario'), currentUser.role),
    roleLabel: formatRoleLabel(currentUser.role),
    isAdmin,
    showAccountStatus: true,
    isAccountActive: true,
  };

  const navItems = [
    { id: 'users' as const, label: 'Usuarios', onClick: isAdmin ? () => navigate('/admin/users') : undefined, visible: isAdmin },
    { id: 'models' as const, label: 'Modelos de IA', onClick: () => navigate(isAdmin ? '/admin/models' : '/models') },
    { id: 'config' as const, label: 'Configuración', onClick: isAdmin ? () => navigate('/admin/config') : undefined, visible: isAdmin },
    { id: 'connectors' as const, label: 'Conectores', onClick: isAdmin ? () => navigate('/admin/connectors') : undefined, visible: isAdmin },
    { id: 'skills' as const, label: 'Skills', onClick: () => navigate('/admin/skills') },
    { id: 'servers' as const, label: 'Servidores y Salud', onClick: isAdmin ? () => navigate('/admin/servers') : undefined, visible: isAdmin },
    { id: 'audit' as const, label: 'Auditoría', onClick: isAdmin ? () => navigate('/admin/audit') : undefined, visible: isAdmin },
    { id: 'analytics' as const, label: 'Analítica', onClick: (isAdmin || isAnalyst) ? () => navigate(isAdmin ? '/admin/analytics' : '/analytics') : undefined, visible: isAdmin || isAnalyst },
  ];

  const menuActions = [
    { id: 'analytics' as const, label: 'Consumo de tokens', onClick: () => navigate(isAdmin ? '/admin/analytics' : '/analytics') },
    { id: 'config' as const, label: 'Configuración', onClick: isAdmin ? () => navigate('/admin/config') : undefined, visible: isAdmin },
    { id: 'admin' as const, label: 'Gestión de Usuarios', onClick: isAdmin ? () => navigate('/admin/users') : undefined, visible: isAdmin },
    { id: 'connectors' as const, label: 'Conectores', onClick: isAdmin ? () => navigate('/admin/connectors') : undefined, visible: isAdmin },
    { id: 'skills' as const, label: 'Skills', onClick: () => navigate('/admin/skills') },
    { id: 'logout' as const, label: 'Cerrar sesión', onClick: onLogout, tone: 'danger' as const },
  ];

  return (
    <div className="h-screen w-full bg-canvas text-gray-200 flex overflow-hidden font-sans relative">
      <AppSidebar
        isOpen={isSidebarOpen}
        onOpen={() => setIsSidebarOpen(true)}
        onClose={() => setIsSidebarOpen(false)}
        conversations={conversations}
        activeConversationId={chat.activeSessionId}
        onSelectConversation={handleSelectConversation}
        onNewConversation={() => navigate(isAdmin ? '/admin/chat' : '/chat')}
        onDeleteConversation={handleDeleteConversation}
        onRenameConversation={chat.renameSession}
        navItems={navItems}
        identity={identity}
        menuActions={menuActions}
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
          activeModelName={modelsManager.activeModel?.displayName || null}
          engineWarmedUp={modelsManager.engineWarmedUp}
          isWarmingUp={modelsManager.isWarmingUp}
          showWarmupStatus={true}
          activeJob={modelsManager.activeJob}
          showJobPill={!currentRoute.startsWith('/admin/models')}
          onOpenModels={() => navigate('/admin/models')}
        />
        {!isChatRoute && (
          <DismissibleErrorBanner message={activeError} onDismiss={handleDismissError} />
        )}
        <AdminRouterSwitch
          currentRoute={currentRoute}
          currentUser={currentUser}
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
          errorMessage={activeError}
          onDismissError={handleDismissError}
        />
      </div>
    </div>
  );
};
