import React, { useState, useEffect, useCallback } from 'react';
import { AdminModule } from './admin/AdminModule';
import { UserModule } from './user/UserModule';
import { PublicHomeRouter, PublicViewMode } from './home/PublicHomeRouter';
import { ForcePasswordChangeModal } from './home/ForcePasswordChangeModal';
import { consumePendingConversationId, useRouter } from './hooks/useRouter';
import { resolveConversationRouteForRole } from './utils/routerPaths';
import { useIsMobile } from './hooks/useIsMobile';
import { MobileShell } from './components/layout/MobileShell';
import { getDefaultRouteForRole, isRouteAllowedForRole, normalizeRole } from './config/routeConfig';
import { ControlPlaneUser, clearSession, controlPlaneService, getStoredToken, getStoredUser } from './services/controlPlaneService';

const LOCAL_MODE_KEY = 'relic_local_mode';
const LOCAL_USER: ControlPlaneUser = {
  id: 'local_device_user',
  email: 'local@dispositivo',
  name: 'Usuario Local',
  role: 'user',
  plan: 'none',
  activeAccount: true,
};

export const App: React.FC = () => {
  const [currentUser, setCurrentUser] = useState<ControlPlaneUser | null>(() => {
    try { return getStoredUser(); } catch { return null; }
  });
  const [isLocalMode, setIsLocalMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem(LOCAL_MODE_KEY) === 'true' && !getStoredToken();
    } catch {
      return false;
    }
  });
  const [isCheckingAuth, setIsCheckingAuth] = useState<boolean>(() => {
    try {
      const token = getStoredToken();
      const storedUser = getStoredUser();
      return Boolean(token) && !storedUser;
    } catch {
      return false;
    }
  });
  const [serverUnavailable, setServerUnavailable] = useState<boolean>(false);
  const [isRetryingSession, setIsRetryingSession] = useState<boolean>(false);
  const { currentRoute, conversationId, navigate } = useRouter();
  const verifySessionPromiseRef = React.useRef<Promise<void> | null>(null);
  const mountedRef = React.useRef(true);
  const isMobile = useIsMobile();

  const verifySession = useCallback(async (opts?: { manual?: boolean }) => {
    if (verifySessionPromiseRef.current) return verifySessionPromiseRef.current;

    const run = async () => {
      const token = getStoredToken();
      if (!token) {
        if (mountedRef.current) setIsCheckingAuth(false);
        return;
      }

      const hasLocalSession = Boolean(getStoredUser());
      if (!hasLocalSession && mountedRef.current) setIsCheckingAuth(true);
      if (mountedRef.current) {
        setServerUnavailable(false);
        if (opts?.manual) setIsRetryingSession(true);
      }

      try {
        const user = await controlPlaneService.getMe();
        const role = normalizeRole(user.role);
        if (!mountedRef.current) return;
        setCurrentUser({
          ...user,
          role,
          activeAccount: true,
          name: user.name && user.name.trim() ? user.name : (role === 'admin' ? 'Administrador' : 'Usuario'),
        });
        setIsLocalMode(false);
      } catch (err: unknown) {
        if (!mountedRef.current) return;
        const status = (err as { status?: number })?.status;
        if (status === 401) {
          clearSession();
          setCurrentUser(null);
        } else {
          // Error de red o 5xx/503: mantener sesión local y avisar sin expulsar
          setServerUnavailable(true);
        }
      } finally {
        if (mountedRef.current) {
          setIsCheckingAuth(false);
          setIsRetryingSession(false);
        }
      }
    };

    const promise = run().finally(() => {
      verifySessionPromiseRef.current = null;
    });
    verifySessionPromiseRef.current = promise;
    return promise;
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    void verifySession();
    return () => {
      mountedRef.current = false;
    };
  }, [verifySession]);

  const handleLogout = () => {
    clearSession();
    try { localStorage.removeItem(LOCAL_MODE_KEY); } catch {}
    setCurrentUser(null);
    setIsLocalMode(false);
    setServerUnavailable(false);
    navigate('/home');
  };

  useEffect(() => {
    if (isCheckingAuth) return;
    if (isLocalMode) {
      if (!isRouteAllowedForRole(currentRoute, 'user')) {
        navigate('/user/chat', true);
      }
      return;
    }
    if (!currentUser) {
      if (currentRoute !== '/home' && currentRoute !== '/login' && currentRoute !== '/register' && currentRoute !== '/plans') {
        navigate('/home', true);
      }
      return;
    }
    const role = normalizeRole(currentUser.role);
    if (currentRoute === '/home' || currentRoute === '/login' || currentRoute === '/register' || !isRouteAllowedForRole(currentRoute, role)) {
      navigate(getDefaultRouteForRole(role), true);
    }
  }, [isCheckingAuth, isLocalMode, currentUser, currentRoute, navigate]);

  let content: React.ReactNode;

  if (isCheckingAuth) {
    content = (
      <div className="h-screen w-full bg-[#050508] text-gray-400 flex items-center justify-center font-mono text-xs">
        Verificando sesión…
      </div>
    );
  } else if (isLocalMode) {
    content = (
      <UserModule
        currentUser={LOCAL_USER}
        isLocalMode={true}
        onLogout={handleLogout}
        onOpenCloudLogin={() => {
          try { localStorage.removeItem(LOCAL_MODE_KEY); } catch {}
          setIsLocalMode(false);
          navigate('/login');
        }}
        currentRoute={currentRoute}
        conversationId={conversationId}
        navigate={navigate}
      />
    );
  } else if (!currentUser) {
    const publicMode: PublicViewMode =
      currentRoute === '/login' ? 'login' : currentRoute === '/register' ? 'register' : currentRoute === '/plans' ? 'plans' : 'landing';

    content = (
      <div className="relative">
        <PublicHomeRouter
          mode={publicMode}
          onModeChange={(next) => navigate(next === 'landing' ? '/home' : `/${next}`)}
          onAuthSuccess={(user) => {
            try { localStorage.removeItem(LOCAL_MODE_KEY); } catch {}
            setIsLocalMode(false);
            setCurrentUser(user);
            const pendingConversationId = consumePendingConversationId();
            const role = normalizeRole(user.role);
            if (pendingConversationId) {
              navigate(resolveConversationRouteForRole(pendingConversationId, role === 'admin' ? 'admin' : 'user'));
              return;
            }
            navigate(getDefaultRouteForRole(role));
          }}
        />
      </div>
    );
  } else {
    const serverBanner = serverUnavailable ? (
      <div className="w-full bg-amber-950/80 border-b border-amber-500/40 px-4 py-1.5 text-xs font-mono text-amber-200 flex items-center justify-between z-50">
        <span>Servidor no disponible — tu sesión se mantiene activa localmente.</span>
        <button
          type="button"
          onClick={() => void verifySession({ manual: true })}
          disabled={isRetryingSession}
          className="px-2.5 py-0.5 border border-amber-400/50 hover:bg-amber-900/50 text-amber-100 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
        >
          {isRetryingSession ? 'Reintentando…' : 'Reintentar'}
        </button>
      </div>
    ) : null;

    if (currentUser.mustChangePassword) {
      content = (
        <div className="h-screen flex flex-col bg-[#050508]">
          {serverBanner}
          <ForcePasswordChangeModal
            userEmail={currentUser.email}
            onPasswordChanged={(updated) => setCurrentUser(updated)}
            onLogout={handleLogout}
          />
        </div>
      );
    } else if (normalizeRole(currentUser.role) !== 'admin') {
      content = (
        <div className="h-screen flex flex-col">
          {serverBanner}
          <div className="flex-1 min-h-0">
            <UserModule
              currentUser={currentUser}
              isLocalMode={false}
              onUpdateUser={setCurrentUser}
              onLogout={handleLogout}
              currentRoute={currentRoute}
              conversationId={conversationId}
              navigate={navigate}
            />
          </div>
        </div>
      );
    } else {
      content = (
        <div className="h-screen flex flex-col">
          {serverBanner}
          <div className="flex-1 min-h-0">
            <AdminModule
              currentUser={currentUser}
              onUpdateUser={setCurrentUser}
              onLogout={handleLogout}
              currentRoute={currentRoute}
              conversationId={conversationId}
              navigate={navigate}
            />
          </div>
        </div>
      );
    }
  }

  // M1: wrapper estable (mismo tipo) para no desmontar el chat al cruzar 768px.
  // MobileShell adapta layout internamente según isMobile.
  const appContent = <div className="w-full max-w-full overflow-x-hidden min-w-0">{content}</div>;
  return <MobileShell isMobile={isMobile}>{appContent}</MobileShell>;
};

export default App;
