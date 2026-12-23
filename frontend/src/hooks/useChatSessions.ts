import { useState, useEffect, useCallback, useTransition, useRef } from 'react';
import { sessionsApi, ChatSessionSummary, ChatSessionDetail } from '../services/sessionsApi';
import { saveSessionsBackup, loadSessionsBackup } from '../services/sessionStorage';
import { reconcileOfflineSessions } from '../services/sessionActions';
import { loadSessionDetailWithFallback } from './chatSessionHelpers';
import { useSessionPersistence } from './useSessionPersistence';
import { useSessionMutations } from './useSessionMutations';
import { getStoredUser } from '../services/controlPlaneService';
import { normalizeRole } from '../config/routeConfig';

export interface UseChatSessionsOptions {
  /** When true, skip the automatic initial fetch; caller must invoke hydrateInitial(). */
  deferInitialLoad?: boolean;
}

export function useChatSessions(options: UseChatSessionsOptions = {}) {
  const deferInitialLoad = options.deferInitialLoad === true;
  const [sessions, setSessions] = useState<ChatSessionSummary[]>([]);
  const [activeSession, setActiveSession] = useState<ChatSessionDetail | null>(null);
  const [activeSessionId, setActiveSessionIdState] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isGatewayOffline, setIsGatewayOffline] = useState<boolean>(false);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const isOfflineRef = useRef(false);
  const hasInitializedRef = useRef(false);
  const fetchSeqRef = useRef(0);
  const sessionsRef = useRef<ChatSessionSummary[]>(sessions);
  sessionsRef.current = sessions;
  const activeSessionRef = useRef<ChatSessionDetail | null>(activeSession);
  activeSessionRef.current = activeSession;

  const fetchSessions = useCallback(async () => {
    try {
      const serverList = await sessionsApi.list();
      const reconciled = await reconcileOfflineSessions(serverList);
      setSessions(reconciled);
      saveSessionsBackup(reconciled);
      setIsGatewayOffline(false);
      isOfflineRef.current = false;
      setSessionError(null);
      return reconciled;
    } catch (err: unknown) {
      console.warn('[useChatSessions] Error listando sesiones:', err);
      const status = (err as { status?: number })?.status;
      const msg = err instanceof Error ? err.message : 'Error consultando sesiones';
      if (status === 401 || status === 403 || status === 429) {
        setSessionError(msg);
      } else {
        setIsGatewayOffline(true);
        isOfflineRef.current = true;
        if (status !== undefined && status >= 500) setSessionError(msg);
      }
      const backup = loadSessionsBackup();
      setSessions(backup);
      return backup;
    }
  }, []);

  const fetchSessionDetail = useCallback(async (id: string, currentList?: ChatSessionSummary[]) => {
    const seq = ++fetchSeqRef.current;
    setIsLoading(true);
    const outcome = await loadSessionDetailWithFallback(id, currentList || sessionsRef.current, isOfflineRef.current);
    if (seq !== fetchSeqRef.current) return;
    if (outcome.kind === 'not_found') {
      setSessions((prev) => { const next = prev.filter((s) => s.id !== id); saveSessionsBackup(next); return next; });
      setActiveSessionIdState(null);
      activeSessionRef.current = null;
      setActiveSession(null);
      setIsLoading(false);
      const role = normalizeRole(getStoredUser()?.role);
      const fallbackRoute = role === 'admin' || window.location.pathname.startsWith('/admin') ? '/admin/chat' : '/user/chat';
      try { window.history.replaceState({}, '', fallbackRoute); window.dispatchEvent(new PopStateEvent('popstate')); } catch {}
      return;
    }
    if (outcome.kind === 'error') {
      activeSessionRef.current = outcome.detail;
      setActiveSession(outcome.detail);
      setSessionError(outcome.message);
      if (outcome.status !== undefined && outcome.status >= 500) { setIsGatewayOffline(true); isOfflineRef.current = true; }
      setIsLoading(false);
      return;
    }
    activeSessionRef.current = outcome.detail;
    setActiveSession(outcome.detail);
    setSessionError(null);
    setIsGatewayOffline(outcome.offline);
    isOfflineRef.current = outcome.offline;
    setIsLoading(false);
  }, []);

  const hydrateInitial = useCallback(async (prefetchedSessions?: ChatSessionSummary[] | null) => {
    if (hasInitializedRef.current) return;
    hasInitializedRef.current = true;
    let list: ChatSessionSummary[];
    if (prefetchedSessions && Array.isArray(prefetchedSessions)) {
      const reconciled = await reconcileOfflineSessions(prefetchedSessions);
      list = reconciled;
      setSessions(reconciled);
      saveSessionsBackup(reconciled);
      setIsGatewayOffline(false);
      isOfflineRef.current = false;
      setSessionError(null);
    } else {
      list = await fetchSessions();
    }
    const match = window.location.pathname.match(/^\/c\/([^/]+)$/);
    if (match) {
      setActiveSessionIdState(match[1]);
      await fetchSessionDetail(match[1], list);
    } else {
      setActiveSessionIdState(null);
      activeSessionRef.current = null;
      setActiveSession(null);
    }
    setIsLoading(false);
  }, [fetchSessions, fetchSessionDetail]);

  useEffect(() => { if (deferInitialLoad) return; void hydrateInitial(); }, [deferInitialLoad, hydrateInitial]);

  const { updateActiveSessionMessages, setActiveSessionId } = useSessionPersistence({
    activeSessionId, activeSessionRef, setSessions, setActiveSession, setActiveSessionIdState, startTransition, fetchSessionDetail,
  });

  const { createNewSession, applySessionTitle, renameSession, deleteSession } = useSessionMutations({
    isOfflineRef, sessionsRef, activeSessionRef, activeSessionId, setSessions, setActiveSession, setActiveSessionIdState, setSessionError, fetchSessionDetail,
  });

  return {
    sessions,
    allSessions: sessions,
    hydrateInitial,
    activeSessionId,
    setActiveSessionId,
    activeSession,
    activeMessages: activeSession?.messages || [],
    getActiveMessages: useCallback(() => activeSessionRef.current?.messages || [], []),
    isLoading,
    isGatewayOffline,
    error: sessionError || (isGatewayOffline ? 'Gateway desconectado' : null),
    clearError: () => setSessionError(null),
    retryConnection: () => { sessionsApi.resetCircuitBreaker(); return fetchSessions(); },
    createNewSession,
    applySessionTitle,
    renameSession,
    deleteSession,
    updateActiveSessionMessages,
  };
}
