import React, { useState, useEffect } from 'react';
import { AdminModule } from './admin/AdminModule';
import { PublicHomeRouter, PublicViewMode } from './home/PublicHomeRouter';
import { useRouter } from './hooks/useRouter';
import { getDefaultRouteForRole, isRouteAllowedForRole } from './config/routeConfig';
import { ControlPlaneUser, clearSession, controlPlaneService, getStoredToken, getStoredUser } from './services/controlPlaneService';

export const App: React.FC = () => {
  const [currentUser, setCurrentUser] = useState<ControlPlaneUser | null>(() => getStoredUser());
  const [isCheckingAuth, setIsCheckingAuth] = useState<boolean>(() => Boolean(getStoredToken()));
  const { currentRoute, conversationId, navigate } = useRouter();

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
        if (!cancelled) {
          setCurrentUser({
            ...user,
            role: 'admin',
            activeAccount: true,
            name: user.name && user.name !== 'Operador Local' ? user.name : 'Administrador',
          });
        }
      })
      .catch(() => {
        clearSession();
        if (!cancelled) setCurrentUser(null);
      })
      .finally(() => {
        if (!cancelled) setIsCheckingAuth(false);
      });
    return () => { cancelled = true; };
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
    if (currentRoute === '/home' || currentRoute === '/login' || currentRoute === '/register' || !isRouteAllowedForRole(currentRoute)) {
      navigate('/admin', true);
    }
  }, [isCheckingAuth, currentUser, currentRoute, navigate]);

  if (isCheckingAuth && !currentUser) {
    return <div className="h-screen w-full bg-[#050508] text-gray-400 flex items-center justify-center font-mono text-xs">Verificando sesión...</div>;
  }

  if (!currentUser) {
    const publicMode: PublicViewMode =
      currentRoute === '/login' ? 'login' : currentRoute === '/register' ? 'register' : currentRoute === '/plans' ? 'plans' : 'landing';

    return (
      <PublicHomeRouter
        mode={publicMode}
        onModeChange={(next) => navigate(next === 'landing' ? '/home' : `/${next}`)}
        onAuthSuccess={(user) => { setCurrentUser(user); navigate(getDefaultRouteForRole(user.role)); }}
      />
    );
  }

  return (
    <AdminModule
      currentUser={currentUser}
      onUpdateUser={setCurrentUser}
      onLogout={handleLogout}
      currentRoute={currentRoute}
      conversationId={conversationId}
      navigate={navigate}
    />
  );
};

export default App;
