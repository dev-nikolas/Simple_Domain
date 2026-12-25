import React, { Suspense, lazy, useEffect } from 'react';
import { useRouter } from './hooks/useRouter';
import { useIsMobile } from './hooks/useIsMobile';
import { isRouteAllowedForRole, mapEquivalentRouteForRole, normalizeRole } from './config/routeConfig';
import { useAppSessionController, LOCAL_USER } from './hooks/useAppSessionController';
import { UiModeProvider } from './context/UiModeContext';
import { ConfirmDialogHost } from './components/ui/ConfirmDialogHost';

const AdminModule = lazy(() => import('./admin/AdminModule').then((m) => ({ default: m.AdminModule })));
const UserModule = lazy(() => import('./user/UserModule').then((m) => ({ default: m.UserModule })));
const PublicHomeRouter = lazy(() => import('./home/PublicHomeRouter').then((m) => ({ default: m.PublicHomeRouter })));
const ForcePasswordChangeModal = lazy(() => import('./home/ForcePasswordChangeModal').then((m) => ({ default: m.ForcePasswordChangeModal })));
const MobileShell = lazy(() => import('./components/layout/MobileShell').then((m) => ({ default: m.MobileShell })));

const BootFallback = () => (
  <div className="h-screen w-full bg-canvas-deep text-ink-muted flex items-center justify-center font-mono text-xs">
    Cargando…
  </div>
);

export const App: React.FC = () => {
  const { currentRoute, conversationId, navigate } = useRouter();
  const isMobile = useIsMobile();
  const {
    currentUser, setCurrentUser, isLocalMode, isCheckingAuth, serverUnavailable, isRetryingSession,
    verifySession, handleLogout, openCloudLogin, handleAuthSuccess,
  } = useAppSessionController(navigate);

  useEffect(() => {
    if (isCheckingAuth) return;
    if (isLocalMode) {
      if (!isRouteAllowedForRole(currentRoute, 'user')) navigate('/user/chat', true);
      return;
    }
    if (!currentUser) {
      if (currentRoute !== '/home' && currentRoute !== '/login' && currentRoute !== '/register' && currentRoute !== '/setup') navigate('/home', true);
      return;
    }
    const role = normalizeRole(currentUser.role);
    if (currentRoute === '/home' || currentRoute === '/login' || currentRoute === '/register' || currentRoute === '/setup' || !isRouteAllowedForRole(currentRoute, role)) {
      navigate(mapEquivalentRouteForRole(currentRoute, role), true);
    }
  }, [isCheckingAuth, isLocalMode, currentUser, currentRoute, navigate]);

  let content: React.ReactNode;
  if (isCheckingAuth) {
    content = <div className="h-screen w-full bg-canvas-deep text-gray-400 flex items-center justify-center font-mono text-xs">Verificando sesión…</div>;
  } else if (isLocalMode) {
    content = <UserModule currentUser={LOCAL_USER} isLocalMode={true} onLogout={handleLogout} onOpenCloudLogin={openCloudLogin} currentRoute={currentRoute} conversationId={conversationId} navigate={navigate} />;
  } else if (!currentUser) {
    const publicMode =
      currentRoute === '/setup'
        ? 'setup'
        : currentRoute === '/login' || currentRoute === '/register'
          ? 'login'
          : 'landing';
    content = (
      <div className="relative">
        <PublicHomeRouter mode={publicMode} onModeChange={(next) => navigate(next === 'landing' ? '/home' : `/${next}`)} onAuthSuccess={handleAuthSuccess} />
      </div>
    );
  } else {
    const serverBanner = serverUnavailable ? (
      <div className="w-full bg-amber-950/80 border-b border-amber-500/40 px-4 py-1.5 text-xs font-mono text-amber-200 flex items-center justify-between z-50">
        <span>Servidor no disponible — tu sesión se mantiene activa localmente.</span>
        <button type="button" onClick={() => void verifySession({ manual: true })} disabled={isRetryingSession} className="px-2.5 py-0.5 border border-amber-400/50 hover:bg-amber-900/50 text-amber-100 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed">
          {isRetryingSession ? 'Reintentando…' : 'Reintentar'}
        </button>
      </div>
    ) : null;

    if (currentUser.mustChangePassword) {
      content = <div className="h-screen flex flex-col bg-canvas-deep">{serverBanner}<ForcePasswordChangeModal userEmail={currentUser.email} onPasswordChanged={(updated) => setCurrentUser(updated)} onLogout={handleLogout} /></div>;
    } else if (normalizeRole(currentUser.role) !== 'admin') {
      content = <div className="h-screen flex flex-col">{serverBanner}<div className="flex-1 min-h-0"><UserModule currentUser={currentUser} isLocalMode={false} onUpdateUser={setCurrentUser} onLogout={handleLogout} currentRoute={currentRoute} conversationId={conversationId} navigate={navigate} /></div></div>;
    } else {
      content = <div className="h-screen flex flex-col">{serverBanner}<div className="flex-1 min-h-0"><AdminModule currentUser={currentUser} onLogout={handleLogout} currentRoute={currentRoute} conversationId={conversationId} navigate={navigate} /></div></div>;
    }
  }

  const appContent = <div className="w-full max-w-full overflow-x-hidden min-w-0">{content}</div>;
  return (
    <UiModeProvider>
      <Suspense fallback={<BootFallback />}>
        <MobileShell isMobile={isMobile}>{appContent}</MobileShell>
      </Suspense>
      <ConfirmDialogHost />
    </UiModeProvider>
  );
};

export default App;
