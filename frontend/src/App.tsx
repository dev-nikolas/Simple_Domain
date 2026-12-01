import React, { useState, useEffect, useCallback } from 'react';
import { AdminModule } from './admin/AdminModule';
import { UserModule } from './user/UserModule';
import { PublicHomeRouter, PublicViewMode } from './home/PublicHomeRouter';
import { useRouter } from './hooks/useRouter';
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
  const [currentUser, setCurrentUser] = useState<ControlPlaneUser | null>(() => getStoredUser());
  const [isLocalMode, setIsLocalMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem(LOCAL_MODE_KEY) === 'true' && !getStoredToken();
    } catch {
      return false;
    }
  });
  const [isCheckingAuth, setIsCheckingAuth] = useState<boolean>(() => Boolean(getStoredToken()));
  const [serverUnavailable, setServerUnavailable] = useState<boolean>(false);
  const { currentRoute, conversationId, navigate } = useRouter();

  const verifySession = useCallback(async () => {
    const token = getStoredToken();
    if (!token) {
      setIsCheckingAuth(false);
      return;
    }
    setIsCheckingAuth(true);
    setServerUnavailable(false);
    try {
      const user = await controlPlaneService.getMe();
      const role = normalizeRole(user.role);
      setCurrentUser({
        ...user,
        role,
        activeAccount: true,
        name: user.name && user.name.trim() ? user.name : (role === 'admin' ? 'Administrador' : 'Usuario'),
      });
      setIsLocalMode(false);
    } catch (err: unknown) {
      const status = (err as { status?: number })?.status;
      if (status === 401) {
        clearSession();
        setCurrentUser(null);
      } else {
        // Error de red o 5xx: mantener sesión local y avisar sin expulsar
        setServerUnavailable(true);
      }
    } finally {
      setIsCheckingAuth(false);
    }
  }, []);

  useEffect(() => {
    void verifySession();
  }, [verifySession]);

  const handleEnterLocalMode = () => {
    try { localStorage.setItem(LOCAL_MODE_KEY, 'true'); } catch {}
    setIsLocalMode(true);
    setCurrentUser(null);
    navigate('/user/chat');
  };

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

  if (isCheckingAuth) {
    return (
      <div className="h-screen w-full bg-[#050508] text-gray-400 flex items-center justify-center font-mono text-xs">
        Verificando sesión…
      </div>
    );
  }

  if (isLocalMode) {
    return (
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
  }

  if (!currentUser) {
    const publicMode: PublicViewMode =
      currentRoute === '/login' ? 'login' : currentRoute === '/register' ? 'register' : currentRoute === '/plans' ? 'plans' : 'landing';

    return (
      <div className="relative">
        <PublicHomeRouter
          mode={publicMode}
          onModeChange={(next) => navigate(next === 'landing' ? '/home' : `/${next}`)}
          onAuthSuccess={(user) => {
            try { localStorage.removeItem(LOCAL_MODE_KEY); } catch {}
            setIsLocalMode(false);
            setCurrentUser(user);
            navigate(getDefaultRouteForRole(user.role));
          }}
        />
        <div className="fixed bottom-4 right-4 z-50">
          <button
            type="button"
            onClick={handleEnterLocalMode}
            className="px-3.5 py-2 bg-[#0b0d14]/95 hover:bg-[#141826] border border-emerald-500/50 text-emerald-300 text-xs font-mono font-bold shadow-xl cursor-pointer transition-colors"
          >
            Usar en modo local (sin servidor)
          </button>
        </div>
      </div>
    );
  }

  const serverBanner = serverUnavailable ? (
    <div className="w-full bg-amber-950/80 border-b border-amber-500/40 px-4 py-1.5 text-xs font-mono text-amber-200 flex items-center justify-between z-50">
      <span>Servidor no disponible — tu sesión se mantiene activa localmente.</span>
      <button
        type="button"
        onClick={() => void verifySession()}
        className="px-2.5 py-0.5 border border-amber-400/50 hover:bg-amber-900/50 text-amber-100 cursor-pointer"
      >
        Reintentar
      </button>
    </div>
  ) : null;

  if (normalizeRole(currentUser.role) !== 'admin') {
    return (
      <div className="h-screen flex flex-col">
        {serverBanner}
        <div className="flex-1 min-h-0">
          <UserModule
            currentUser={currentUser}
            isLocalMode={false}
            onLogout={handleLogout}
            currentRoute={currentRoute}
            conversationId={conversationId}
            navigate={navigate}
          />
        </div>
      </div>
    );
  }

  return (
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
};

export default App;
