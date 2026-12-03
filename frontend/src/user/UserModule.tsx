/**
 * Simple Domain — Módulo Principal del Usuario Final (frontend/src/user/UserModule.tsx)
 * Namespace /user/* aislado, mismo diseño RELIC HUD y sesiones separadas por usuario.
 */

import React, { useEffect, useState } from 'react';
import { TopBar } from '../components/layout/TopBar';
import { DismissibleErrorBanner } from '../components/layout/DismissibleErrorBanner';
import { AppRoute } from '../hooks/useRouter';
import { ControlPlaneUser, controlPlaneService, getStoredToken } from '../services/controlPlaneService';
import { Conversation } from '../types/conversations';
import { useChat } from '../hooks/useChat';
import { useModels } from '../hooks/useModels';
import {
  mapSessionDetailToConversation,
  mapSessionsToConversations,
} from '../hooks/chatSessionHelpers';
import { UserSidebar } from './components/UserSidebar';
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
  const [dismissedError, setDismissedError] = useState<string | null>(null);
  const chat = useChat();
  const modelsManager = useModels({ enableAutoWarmup: isLocalMode });

  const rawError = chat.error || modelsManager.actionError || null;
  const activeError = rawError && rawError !== dismissedError ? rawError : null;
  const handleDismissError = () => {
    if (rawError) setDismissedError(rawError);
    chat.clearError();
    modelsManager.clearActionError();
  };

  useEffect(() => {
    if (isLocalMode || !getStoredToken()) {
      setEnabledModels([]);
      return;
    }
    let cancelled = false;
    controlPlaneService
      .getAvailableModels()
      .then((res) => {
        if (!cancelled) {
          setEnabledModels(Array.isArray(res.enabledModels) ? res.enabledModels : []);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setEnabledModels([]);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [isLocalMode, currentRoute]);

  const hasAvailableModel = isLocalMode
    ? Boolean(modelsManager.activeModel)
    : enabledModels.length > 0 && Boolean(modelsManager.activeModel) && modelsManager.engineOnline;
  const chatDisabledReason = !hasAvailableModel
    ? 'No hay modelos activos o habilitados por el administrador en este momento.'
    : null;

  useEffect(() => {
    if (conversationId) {
      if (conversationId !== chat.activeSessionId) {
        chat.setActiveSessionId(conversationId);
      }
    } else if ((currentRoute === '/user/chat' || currentRoute === '/home') && chat.activeSessionId !== null) {
      chat.setActiveSessionId(null);
    }
  }, [conversationId, currentRoute, chat.activeSessionId, chat.setActiveSessionId]);

  const handleSelectConversation = (conv: Conversation) => {
    chat.setActiveSessionId(conv.id);
    navigate(`/user/c/${conv.id}`);
  };

  const handleNewConversation = () => {
    chat.setActiveSessionId(null);
    navigate('/user/chat');
  };

  const handleSendMessage = async (text: string) => {
    if (!chat.activeSessionId) {
      const newSession = await chat.createNewSession();
      navigate(`/user/c/${newSession.id}`);
      await chat.sendMessage(text, newSession.id);
    } else {
      await chat.sendMessage(text, chat.activeSessionId);
    }
  };

  const handleDeleteConversation = (convId: string, title: string) => {
    if (!window.confirm(`¿Eliminar la conversación "${title}"?`)) return;
    chat.deleteSession(convId);
    if (chat.activeSessionId === convId) {
      handleNewConversation();
    }
  };

  const isChatRoute =
    currentRoute === '/user/chat' ||
    currentRoute === '/home' ||
    currentRoute.startsWith('/user/c/');

  const handleBackToActiveChat = () => {
    if (chat.activeSessionId) navigate(`/user/c/${chat.activeSessionId}`);
    else navigate('/user/chat');
  };

  const conversations = mapSessionsToConversations(chat.sessions);
  const activeConversation = mapSessionDetailToConversation(chat.activeSession);

  return (
    <div className="h-screen w-full bg-[#050508] text-gray-200 flex overflow-hidden font-mono relative">
      <UserSidebar
        isOpen={isSidebarOpen}
        onOpen={() => setIsSidebarOpen(true)}
        onClose={() => setIsSidebarOpen(false)}
        conversations={conversations}
        activeConversationId={chat.activeSessionId}
        onSelectConversation={handleSelectConversation}
        onNewConversation={handleNewConversation}
        onDeleteConversation={handleDeleteConversation}
        onOpenModels={() => navigate('/user/models')}
        installedModelsCount={modelsManager.installed.length}
        onOpenConnectors={() => navigate('/user/connectors')}
        onOpenSkills={() => navigate('/user/skills')}
        onOpenAnalytics={() => navigate('/user/analytics')}
        onOpenConfig={() => navigate('/user/config')}
        onOpenProfile={() => navigate('/user/profile')}
        onLogout={onLogout}
        userName={currentUser.name}
        userEmail={currentUser.email}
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
