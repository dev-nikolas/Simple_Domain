import React, { useState } from 'react';
import { Sidebar } from '../components/sidebar/Sidebar';
import { TopBar } from '../components/layout/TopBar';
import { DismissibleErrorBanner } from '../components/layout/DismissibleErrorBanner';
import { AdminRouterSwitch } from './AdminRouterSwitch';
import { AppRoute } from '../hooks/useRouter';
import { ControlPlaneUser } from '../services/controlPlaneService';
import { useChat } from '../hooks/useChat';
import { useModels } from '../hooks/useModels';
import { useChatShellNavigation } from '../hooks/useChatShellNavigation';
import { useDismissibleError } from '../hooks/useDismissibleError';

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
    route === '/admin/chat' ||
    route === '/chat' ||
    route === '/home' ||
    route.startsWith('/admin/c/') ||
    route.startsWith('/c/'),
  isNewChatRoute: (route: string) => route === '/admin/chat' || route === '/home',
});

export const AdminModule: React.FC<AdminModuleProps> = ({
  currentUser,
  onLogout,
  currentRoute,
  conversationId,
  navigate,
}) => {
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
  const {
    isChatRoute,
    conversations,
    activeConversation,
    handleSelectConversation,
    handleNewConversation,
    handleSendMessage,
    handleDeleteConversation,
  } = useChatShellNavigation({
    currentRoute,
    conversationId,
    navigate,
    chat,
    routes: buildAdminChatRoutes(isAdmin),
    deleteConfirmLabel: 'sesión',
  });
  const handleBackToActiveChat = () => {
    if (chat.activeSessionId) {
      navigate(isAdmin ? `/admin/c/${chat.activeSessionId}` : `/c/${chat.activeSessionId}`);
    } else {
      navigate(isAdmin ? '/admin/chat' : '/chat');
    }
  };
  return (
    <div className="h-screen w-full bg-canvas text-gray-200 flex overflow-hidden font-sans relative">
      <Sidebar
        isOpen={isSidebarOpen}
        onOpen={() => setIsSidebarOpen(true)}
        onClose={() => setIsSidebarOpen(false)}
        conversations={conversations}
        activeConversationId={chat.activeSessionId}
        onSelectConversation={handleSelectConversation}
        onNewConversation={() => navigate(isAdmin ? '/admin/chat' : '/chat')}
        onOpenModels={() => navigate(isAdmin ? '/admin/models' : '/models')}
        installedModelsCount={modelsManager.installed.length}
        onOpenConnectors={() => navigate('/admin/connectors')}
        onOpenSkills={() => navigate('/admin/skills')}
        onOpenAdmin={() => navigate('/admin')}
        onOpenServers={() => navigate('/admin/servers')}
        onOpenAnalytics={() => navigate(isAdmin ? '/admin/analytics' : '/analytics')}
        onLogout={onLogout}
        currentUser={currentUser}
        isAccountActive={true}
        onDeleteConversation={handleDeleteConversation}
        onRenameConversation={chat.renameSession}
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
          showJobPill={currentRoute !== '/admin/models'}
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
