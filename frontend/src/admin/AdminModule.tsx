import React, { useState, useEffect } from 'react';
import { Sidebar } from '../components/sidebar/Sidebar';
import { TopBar } from '../components/layout/TopBar';
import { DismissibleErrorBanner } from '../components/layout/DismissibleErrorBanner';
import { AdminRouterSwitch } from './AdminRouterSwitch';
import { AppRoute } from '../hooks/useRouter';
import { ControlPlaneUser } from '../services/controlPlaneService';
import { Conversation } from '../types/conversations';
import { useChat } from '../hooks/useChat';
import { useModels } from '../hooks/useModels';
import {
  mapSessionDetailToConversation,
  mapSessionsToConversations,
} from '../hooks/chatSessionHelpers';

export interface AdminModuleProps {
  currentUser: ControlPlaneUser;
  onUpdateUser?: (user: ControlPlaneUser) => void;
  onLogout: () => void;
  currentRoute: AppRoute;
  conversationId: string | null;
  navigate: (path: string, replace?: boolean) => void;
}

export const AdminModule: React.FC<AdminModuleProps> = ({
  currentUser,
  onUpdateUser,
  onLogout,
  currentRoute,
  conversationId,
  navigate,
}) => {
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(false);
  const [dismissedError, setDismissedError] = useState<string | null>(null);
  const chat = useChat();
  const modelsManager = useModels();

  const rawError = chat.error || modelsManager.actionError || null;
  const activeError = rawError && rawError !== dismissedError ? rawError : null;
  const handleDismissError = () => {
    if (rawError) setDismissedError(rawError);
    chat.clearError();
    modelsManager.clearActionError();
  };

  useEffect(() => {
    if (conversationId) {
      if (conversationId !== chat.activeSessionId) {
        chat.setActiveSessionId(conversationId);
      }
    } else if ((currentRoute === '/admin/chat' || currentRoute === '/home') && chat.activeSessionId !== null) {
      chat.setActiveSessionId(null);
    }
  }, [conversationId, currentRoute, chat.activeSessionId, chat.setActiveSessionId]);

  const handleSelectConversation = (conv: Conversation) => {
    chat.setActiveSessionId(conv.id);
    navigate(`/admin/c/${conv.id}`);
  };

  const handleNewConversation = () => {
    chat.setActiveSessionId(null);
    navigate('/admin/chat');
  };

  const handleSendMessage = async (text: string) => {
    if (!chat.activeSessionId) {
      const newSession = await chat.createNewSession();
      navigate(`/admin/c/${newSession.id}`);
      await chat.sendMessage(text, newSession.id);
    } else {
      await chat.sendMessage(text, chat.activeSessionId);
    }
  };

  const handleDeleteConversation = (convId: string, title: string) => {
    if (!window.confirm(`¿Eliminar la sesión "${title}"?`)) return;
    chat.deleteSession(convId);
    if (chat.activeSessionId === convId) {
      handleNewConversation();
    }
  };

  const isAdmin = currentUser.role === 'admin';
  const isChatRoute =
    currentRoute === '/admin/chat' ||
    currentRoute === '/chat' ||
    currentRoute === '/home' ||
    currentRoute.startsWith('/admin/c/') ||
    currentRoute.startsWith('/c/');
  const handleBackToActiveChat = () => {
    if (chat.activeSessionId) {
      navigate(isAdmin ? `/admin/c/${chat.activeSessionId}` : `/c/${chat.activeSessionId}`);
    } else {
      navigate(isAdmin ? '/admin/chat' : '/chat');
    }
  };
  const conversations = mapSessionsToConversations(chat.sessions);
  const activeConversation = mapSessionDetailToConversation(chat.activeSession);

  return (
    <div className="h-screen w-full bg-[#050508] text-gray-200 flex overflow-hidden font-mono relative">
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
        onOpenAbilities={() => navigate(isAdmin ? '/admin/abilities' : '/abilities')}
        onOpenMemory={() => navigate(isAdmin ? '/admin/memory' : '/memory')}
        onOpenPlans={() => navigate('/plans')}
        onOpenVersions={() => navigate('/admin/versions')}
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
          onUpdateUser={onUpdateUser || (() => undefined)}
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
