import { useCallback, useEffect, useRef, useState } from 'react';
import { ControlPlaneUser, TOKEN_KEY, USER_KEY, clearSession, controlPlaneService, getStoredToken, getStoredUser } from '../services/controlPlaneService';
import { consumePendingConversationId } from './useRouter';
import { getDefaultRouteForRole, normalizeRole } from '../config/routeConfig';
import { resolveConversationRouteForRole } from '../utils/routerPaths';
import { detectBrowserTopology } from '../utils/connectionTopology';

const LOCAL_MODE_KEY = 'relic_local_mode';
export const LOCAL_USER: ControlPlaneUser = {
  id: 'local_device_user',
  email: 'local@dispositivo',
  name: 'Usuario Local',
  role: 'user',
  cloudAccess: false,
  tokenLimit: null,
  activeAccount: true,
};

export function useAppSessionController(navigate: (route: string, replace?: boolean) => void) {
  const [currentUser, setCurrentUser] = useState<ControlPlaneUser | null>(() => {
    try { return getStoredUser(); } catch { return null; }
  });
  const [isLocalMode, setIsLocalMode] = useState<boolean>(() => {
    try {
      const isLoopback = detectBrowserTopology().topology === 'local_loopback';
      return isLoopback && localStorage.getItem(LOCAL_MODE_KEY) === 'true' && !getStoredToken();
    } catch { return false; }
  });
  const [isCheckingAuth, setIsCheckingAuth] = useState<boolean>(() => {
    try { return Boolean(getStoredToken()) && !getStoredUser(); } catch { return false; }
  });
  const [serverUnavailable, setServerUnavailable] = useState<boolean>(false);
  const [isRetryingSession, setIsRetryingSession] = useState<boolean>(false);
  const verifySessionPromiseRef = useRef<Promise<void> | null>(null);
  const mountedRef = useRef(true);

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
          setServerUnavailable(true);
        }
      } finally {
        if (mountedRef.current) {
          setIsCheckingAuth(false);
          setIsRetryingSession(false);
        }
      }
    };
    const promise = run().finally(() => { verifySessionPromiseRef.current = null; });
    verifySessionPromiseRef.current = promise;
    return promise;
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    void verifySession();
    return () => { mountedRef.current = false; };
  }, [verifySession]);

  useEffect(() => {
    const syncFromStorage = () => {
      const token = getStoredToken();
      if (!token) {
        setCurrentUser(null);
        setServerUnavailable(false);
        return;
      }
      const user = getStoredUser();
      if (user) {
        setCurrentUser(user);
        setIsLocalMode(false);
      }
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key !== TOKEN_KEY && event.key !== USER_KEY && event.key !== null) return;
      syncFromStorage();
    };
    window.addEventListener('storage', onStorage);
    let channel: BroadcastChannel | null = null;
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        channel = new BroadcastChannel('relic_auth');
        channel.onmessage = () => syncFromStorage();
      }
    } catch {
      channel = null;
    }
    return () => {
      window.removeEventListener('storage', onStorage);
      channel?.close();
    };
  }, []);

  const handleLogout = useCallback(() => {
    clearSession();
    try { localStorage.removeItem(LOCAL_MODE_KEY); } catch {}
    setCurrentUser(null);
    setIsLocalMode(false);
    setServerUnavailable(false);
    navigate('/home');
  }, [navigate]);

  const openCloudLogin = useCallback(() => {
    try { localStorage.removeItem(LOCAL_MODE_KEY); } catch {}
    setIsLocalMode(false);
    navigate('/login');
  }, [navigate]);

  const handleAuthSuccess = useCallback((user: ControlPlaneUser) => {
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
  }, [navigate]);

  return {
    currentUser, setCurrentUser, isLocalMode, isCheckingAuth, serverUnavailable, isRetryingSession,
    verifySession, handleLogout, openCloudLogin, handleAuthSuccess,
  };
}
