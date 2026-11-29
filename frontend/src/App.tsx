/**
 * Simple Domain — App (Espacio Conversacional Esencial - Cyberpunk HUD System)
 * Principio de Responsabilidad Única (SRP): Orquestador raíz de vistas, offcanvas y drawer.
 */

import React, { useState, useEffect } from 'react';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { useRouter } from './hooks/useRouter';
import { HomeView } from './views/HomeView';
import { AbilitiesView } from './views/AbilitiesView';
import { PlansView } from './views/PlansView';
import { ModelsHubView } from './views/ModelsHubView';
import { LandingView } from './views/LandingView';
import { AuthView } from './views/AuthView';
import { AnalystDashboardView } from './views/AnalystDashboardView';
import { AdminUsersView } from './views/AdminUsersView';
import {
  ControlPlaneUser,
  clearSession,
  controlPlaneService,
  getStoredToken,
  getStoredUser,
} from './services/controlPlaneService';
import { Conversation } from './types/conversations';
import { useChat } from './hooks/useChat';
import { useModels } from './hooks/useModels';

export const App: React.FC = () => {
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(false);
  const [currentUser, setCurrentUser] = useState<ControlPlaneUser | null>(() => getStoredUser());
  const [isCheckingAuth, setIsCheckingAuth] = useState<boolean>(() => Boolean(getStoredToken()));

  const {
    sessions,
    activeSessionId,
    setActiveSessionId,
    activeSession,
    messages,
    isGenerating,
    searchQuery,
    setSearchQuery,
    sendMessage,
    regenerateLastMessage,
    stopGeneration,
    createNewSession,
    renameSession,
    deleteSession,
    isGatewayOffline,
    retryConnection,
  } = useChat();

  const { currentRoute, conversationId, navigate } = useRouter();
  const modelsManager = useModels();

  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      setIsCheckingAuth(false);
      return;
    }
    let cancelled = false;
    controlPlaneService
      .getMe()
      .then((user) => {
        if (!cancelled) setCurrentUser(user);
      })
      .catch(() => {
        clearSession();
        if (!cancelled) setCurrentUser(null);
      })
      .finally(() => {
        if (!cancelled) setIsCheckingAuth(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleLogout = () => {
    clearSession();
    setCurrentUser(null);
    navigate('/home');
  };

  useEffect(() => {
    if (isCheckingAuth) return;
    if (!currentUser) {
      if (currentRoute !== '/home' && currentRoute !== '/login' && currentRoute !== '/register' && currentRoute !== '/plans') {
        navigate('/home', true);
      }
      return;
    }
    if (currentRoute === '/home' || currentRoute === '/login' || currentRoute === '/register') {
      navigate(currentUser.role === 'analyst' ? '/analytics' : '/chat', true);
    }
  }, [isCheckingAuth, currentUser, currentRoute, navigate]);

  useEffect(() => {
    if (conversationId) {
      if (conversationId !== activeSessionId) {
        setActiveSessionId(conversationId);
      }
    } else if (currentRoute === '/chat' || currentRoute === '/home') {
      if (activeSessionId !== null) {
        setActiveSessionId(null);
      }
    }
  }, [conversationId, currentRoute, activeSessionId, setActiveSessionId]);

  const conversations: Conversation[] = sessions.map((s) => ({
    id: s.id,
    title: s.title,
    created_at: new Date(s.updatedAt).toISOString(),
    updated_at: new Date(s.updatedAt).toISOString(),
    messages: [],
    archive_ids: [],
    message_count: s.messageCount,
  }));

  const activeConversation: Conversation | null = activeSession
    ? {
        id: activeSession.id,
        title: activeSession.title,
        created_at: new Date(activeSession.updatedAt).toISOString(),
        updated_at: new Date(activeSession.updatedAt).toISOString(),
        messages: activeSession.messages.map((m, idx) => ({
          id: `${activeSession.id}-${idx}`,
          conversation_id: activeSession.id,
          role: (m.role === 'tool' ? 'assistant' : m.role) as 'user' | 'assistant' | 'system',
          content: m.content,
          toolEvents: m.toolEvents,
          created_at: new Date(activeSession.updatedAt).toISOString(),
        })),
        archive_ids: [],
      }
    : null;

  const handleSelectConversation = (conv: Conversation) => {
    setActiveSessionId(conv.id);
    navigate(`/c/${conv.id}`);
  };

  const handleNewConversation = () => {
    setActiveSessionId(null);
    navigate('/chat');
  };

  const isEffectiveActive = currentUser
    ? currentUser.role === 'admin' || Boolean(currentUser.activeAccount)
    : false;

  const handleSendMessage = async (text: string) => {
    if (currentUser && !isEffectiveActive) {
      return;
    }
    if (!activeSessionId) {
      const newSession = await createNewSession();
      navigate(`/c/${newSession.id}`);
      await sendMessage(text, newSession.id);
    } else {
      await sendMessage(text, activeSessionId);
    }
  };

  const handleDeleteConversation = (convId: string, title: string) => {
    if (!window.confirm(`¿Eliminar la sesión "${title}"?`)) return;
    deleteSession(convId);
    if (activeSessionId === convId) {
      handleNewConversation();
    }
  };

  if (isCheckingAuth && !currentUser) {
    return (
      <div className="h-screen w-full bg-[#050508] text-gray-400 flex items-center justify-center font-mono text-xs">
        Verificando sesión...
      </div>
    );
  }

  if (!currentUser) {
    if (currentRoute === '/login' || currentRoute === '/register') {
      return (
        <AuthView
          initialMode={currentRoute === '/register' ? 'register' : 'login'}
          onBackToLanding={() => navigate('/home')}
          onAuthSuccess={(user) => {
            setCurrentUser(user);
            navigate(user.role === 'analyst' ? '/analytics' : '/chat');
          }}
        />
      );
    }
    if (currentRoute === '/plans') {
      return (
        <PlansView
          currentUser={null}
          onBack={() => navigate('/home')}
          onRequireAuth={() => navigate('/login')}
        />
      );
    }
    return (
      <LandingView
        onLoginClick={() => navigate('/login')}
        onRegisterClick={() => navigate('/register')}
        onPlansClick={() => navigate('/plans')}
      />
    );
  }

  if (currentUser.role === 'analyst') {
    return <AnalystDashboardView currentUser={currentUser} onLogout={handleLogout} />;
  }

  if (currentUser.role === 'admin' && currentRoute === '/analytics') {
    return (
      <AnalystDashboardView
        currentUser={currentUser}
        onLogout={handleLogout}
        onBackToChat={() => navigate('/chat')}
      />
    );
  }

  return (
    <div className="h-screen w-full bg-[#050508] text-gray-200 flex overflow-hidden font-mono relative">
      <Sidebar
        isOpen={isSidebarOpen}
        onOpen={() => setIsSidebarOpen(true)}
        onClose={() => setIsSidebarOpen(false)}
        conversations={conversations}
        activeConversationId={activeSessionId}
        onSelectConversation={handleSelectConversation}
        onNewConversation={handleNewConversation}
        onOpenModels={() => navigate('/models')}
        installedModelsCount={modelsManager.installed.length}
        onOpenAbilities={() => navigate('/abilities')}
        onOpenMemory={() => navigate('/memory')}
        onOpenPlans={() => navigate('/plans')}
        onOpenAdmin={() => navigate('/admin/users')}
        onOpenAnalytics={() => navigate('/analytics')}
        onLogout={handleLogout}
        currentUser={currentUser}
        isAccountActive={isEffectiveActive}
        onDeleteConversation={handleDeleteConversation}
        onRenameConversation={renameSession}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
      />

      <div className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden">
        <TopBar
          onToggleSidebar={() => setIsSidebarOpen((prev) => !prev)}
          onLogoClick={handleNewConversation}
          isGatewayOffline={isGatewayOffline}
          onRetryConnection={retryConnection}
          activeSessionTitle={activeSession?.title}
          activeModelName={modelsManager.activeModel?.displayName || null}
          activeJob={modelsManager.activeJob}
          showJobPill={currentRoute !== '/models'}
          onOpenModels={() => navigate('/models')}
        />

        {!isEffectiveActive && (
          <div className="px-4 py-2 bg-red-950/80 border-b border-cyber-red/60 text-xs text-red-200 text-center font-mono flex items-center justify-center gap-3">
            <span className="uppercase tracking-wider text-[11px] font-bold text-cyber-red">/// ACCESO RESTRINGIDO</span>
            <span>Cuenta inactiva — activa un plan Cloud o usa RELIC Local Desktop</span>
            <button
              type="button"
              onClick={() => navigate('/plans')}
              className="px-2.5 py-0.5 bg-cyber-red/20 hover:bg-cyber-red/35 border border-cyber-red text-white text-[11px] font-tech uppercase tracking-wider cursor-pointer transition-colors"
            >
              [PLANES Y SUSCRIPCIÓN]
            </button>
          </div>
        )}

        {currentRoute === '/admin/users' && currentUser.role === 'admin' ? (
          <AdminUsersView
            currentUser={currentUser}
            onBackToChat={() => navigate('/chat')}
          />
        ) : currentRoute === '/models' ? (
          <ModelsHubView
            userRole={currentUser.role}
            onBackToChat={() => navigate('/chat')}
            installed={modelsManager.installed}
            staging={modelsManager.staging}
            recommended={modelsManager.recommended}
            activeModel={modelsManager.activeModel}
            activeModelId={modelsManager.activeModelId}
            activeDraftModelId={modelsManager.activeDraftModelId}
            engineOnline={modelsManager.engineOnline}
            engineWarmedUp={modelsManager.engineWarmedUp}
            freeDiskGB={modelsManager.freeDiskGB}
            isLoading={modelsManager.isLoading}
            isSwitching={modelsManager.isSwitching}
            isWarmingUp={modelsManager.isWarmingUp}
            activeJob={modelsManager.activeJob}
            actionError={modelsManager.actionError}
            onClearError={modelsManager.clearActionError}
            onRefresh={modelsManager.refreshModels}
            onWarmup={modelsManager.warmupActiveModel}
            onDownload={modelsManager.startDownload}
            onConvert={modelsManager.startConversion}
            onActivateModel={(id) => modelsManager.selectModel(id, null)}
            onDeleteStaging={modelsManager.removeStaging}
            onCancelJob={modelsManager.cancelActiveJob}
            onDismissJob={modelsManager.dismissJobModal}
          />
        ) : currentRoute === '/abilities' || currentRoute === '/memory' ? (
          <AbilitiesView />
        ) : currentRoute === '/plans' ? (
          <PlansView
            currentUser={currentUser}
            onPlanUpgraded={(updatedUser) => setCurrentUser(updatedUser)}
            onBack={() => navigate('/chat')}
          />
        ) : (
          <HomeView
            activeConversation={activeConversation}
            streamMessages={messages}
            isGenerating={isGenerating}
            onSendMessage={handleSendMessage}
            onStopGeneration={stopGeneration}
            onRegenerate={regenerateLastMessage}
            isGatewayOffline={isGatewayOffline}
            models={modelsManager.installed}
            activeModel={modelsManager.activeModel}
            activeDraftModelId={modelsManager.activeDraftModelId}
            engineOnline={modelsManager.engineOnline}
            isSwitchingModel={modelsManager.isSwitching}
            onSelectModel={modelsManager.selectModel}
            onOpenModelsHub={() => navigate('/models')}
            onQuickDownloadRecommended={() => {
              navigate('/models');
              modelsManager.startDownload('Qwen/Qwen2.5-1.5B-Instruct');
            }}
            onRetryEngine={modelsManager.refreshModels}
          />
        )}
      </div>
    </div>
  );
};

export default App;
