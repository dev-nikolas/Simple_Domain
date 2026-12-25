import { useEffect } from 'react';
import { Conversation } from '../types/conversations';
import { ChatSessionDetail, ChatSessionSummary } from '../services/sessionsApi';
import { mapSessionDetailToConversation, mapSessionsToConversations } from './chatSessionHelpers';
import { confirmDialog } from '../components/ui/confirmDialog';

interface ChatShellRoutes {
  chat: string;
  conversation: (id: string) => string;
  isChatRoute: (route: string) => boolean;
  isNewChatRoute: (route: string) => boolean;
}

interface UseChatShellNavigationParams {
  currentRoute: string;
  conversationId: string | null;
  navigate: (path: string, replace?: boolean) => void;
  chat: {
    activeSessionId: string | null;
    setActiveSessionId: (id: string | null) => void | Promise<void>;
    sessions: ChatSessionSummary[];
    activeSession: ChatSessionDetail | null;
    createNewSession: () => Promise<ChatSessionDetail>;
    sendMessage: (content: string, overrideSessionId?: string) => Promise<void>;
    deleteSession: (id: string) => Promise<boolean>;
  };
  routes: ChatShellRoutes;
  deleteConfirmLabel?: string;
}

export function useChatShellNavigation({
  currentRoute,
  conversationId,
  navigate,
  chat,
  routes,
  deleteConfirmLabel = 'sesión',
}: UseChatShellNavigationParams) {
  const isNewChatRoute = routes.isNewChatRoute(currentRoute);
  const activeSessionId = chat.activeSessionId;
  const setActiveSessionId = chat.setActiveSessionId;

  useEffect(() => {
    if (conversationId) {
      if (conversationId !== activeSessionId) {
        setActiveSessionId(conversationId);
      }
    } else if (isNewChatRoute && activeSessionId !== null) {
      setActiveSessionId(null);
    }
  }, [conversationId, isNewChatRoute, activeSessionId, setActiveSessionId]);

  const handleSelectConversation = (conv: Conversation) => {
    chat.setActiveSessionId(conv.id);
    navigate(routes.conversation(conv.id));
  };

  const handleNewConversation = () => {
    chat.setActiveSessionId(null);
    navigate(routes.chat);
  };

  const handleSendMessage = async (text: string) => {
    if (!chat.activeSessionId) {
      const newSession = await chat.createNewSession();
      navigate(routes.conversation(newSession.id));
      await chat.sendMessage(text, newSession.id);
    } else {
      await chat.sendMessage(text, chat.activeSessionId);
    }
  };

  const handleDeleteConversation = async (convId: string, title: string) => {
    const confirmed = await confirmDialog({
      title: 'Eliminar conversación',
      message: `¿Eliminar la ${deleteConfirmLabel} "${title}"?`,
      confirmLabel: 'Eliminar',
      tone: 'danger',
    });
    if (!confirmed) return;
    const deleted = await chat.deleteSession(convId);
    if (deleted && chat.activeSessionId === convId) {
      handleNewConversation();
    }
  };

  const handleBackToActiveChat = () => {
    if (chat.activeSessionId) navigate(routes.conversation(chat.activeSessionId));
    else navigate(routes.chat);
  };

  return {
    isChatRoute: routes.isChatRoute(currentRoute),
    conversations: mapSessionsToConversations(chat.sessions),
    activeConversation: mapSessionDetailToConversation(chat.activeSession),
    handleSelectConversation,
    handleNewConversation,
    handleSendMessage,
    handleDeleteConversation,
    handleBackToActiveChat,
  };
}
