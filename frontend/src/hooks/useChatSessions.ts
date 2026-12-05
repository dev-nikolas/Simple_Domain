/**
 * Simple Domain — Hook useChatSessions
 * Principio de Responsabilidad Única (SRP): Gestión de estado reactivo de sesiones.
 */

import { useState, useEffect, useCallback, useTransition, useRef } from 'react';
import { sessionsApi, ChatSessionSummary, ChatSessionDetail } from '../services/sessionsApi';
import { Message } from '../types/relic';
import { saveSessionsBackup, loadSessionsBackup, saveActiveSessionMessages } from '../services/sessionStorage';
import {
  DEFAULT_PROMPT,
  createSessionRecord,
  deleteSessionRecord,
  renameSessionRecord,
  reconcileOfflineSessions,
} from '../services/sessionActions';
import {
  buildUpdatedSessionDetail,
  loadSessionDetailWithFallback,
  updateSessionsListWithCount,
} from './chatSessionHelpers';

export const DEFAULT_SYSTEM_PROMPT = DEFAULT_PROMPT;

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
        if (status !== undefined && status >= 500) {
          setSessionError(msg);
        }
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
      setSessions((prev) => {
        const next = prev.filter((s) => s.id !== id);
        saveSessionsBackup(next);
        return next;
      });
      setActiveSessionIdState(null);
      activeSessionRef.current = null;
      setActiveSession(null);
      setIsLoading(false);
      try {
        window.history.replaceState({}, '', '/new');
        window.dispatchEvent(new PopStateEvent('popstate'));
      } catch {}
      return;
    }

    if (outcome.kind === 'error') {
      activeSessionRef.current = outcome.detail;
      setActiveSession(outcome.detail);
      setSessionError(outcome.message);
      if (outcome.status !== undefined && outcome.status >= 500) {
        setIsGatewayOffline(true);
        isOfflineRef.current = true;
      }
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

  useEffect(() => {
    if (deferInitialLoad) return;
    void hydrateInitial();
  }, [deferInitialLoad, hydrateInitial]);

  const createNewSession = useCallback(async () => {
    const { detail, nextList, error } = await createSessionRecord(isOfflineRef.current, sessionsRef.current);
    if (error) setSessionError(error);
    activeSessionRef.current = detail;
    setSessions(nextList);
    setActiveSessionIdState(detail.id);
    setActiveSession(detail);
    return detail;
  }, []);

  const applySessionTitle = useCallback((id: string, newTitle: string) => {
    const trimmed = newTitle.trim();
    if (!trimmed) return;
    setSessions((prev) => {
      const next = prev.map((s) => (s.id === id ? { ...s, title: trimmed } : s));
      saveSessionsBackup(next);
      return next;
    });
    if (activeSessionRef.current?.id === id) {
      setActiveSession((prev) => {
        const next = prev ? { ...prev, title: trimmed } : null;
        activeSessionRef.current = next;
        return next;
      });
    }
  }, []);

  const renameSession = useCallback(async (id: string, newTitle: string) => {
    const trimmed = newTitle.trim();
    if (!trimmed) return;
    const { nextList, error } = await renameSessionRecord(id, trimmed, isOfflineRef.current, sessionsRef.current);
    if (error) setSessionError(error);
    setSessions(nextList);
    if (activeSessionRef.current?.id === id) {
      setActiveSession((prev) => {
        const next = prev ? { ...prev, title: trimmed } : null;
        activeSessionRef.current = next;
        return next;
      });
    }
  }, []);

  const deleteSession = useCallback(async (id: string): Promise<boolean> => {
    const { nextList, error } = await deleteSessionRecord(id, isOfflineRef.current, sessionsRef.current);
    if (error) {
      setSessionError(error);
      return false;
    }
    setSessions(nextList);
    if (activeSessionId === id) {
      if (nextList.length > 0) {
        setActiveSessionIdState(nextList[0].id);
        fetchSessionDetail(nextList[0].id, nextList);
      } else {
        setActiveSessionIdState(null);
        activeSessionRef.current = null;
        setActiveSession(null);
      }
    }
    return true;
  }, [activeSessionId, fetchSessionDetail]);

  const syncSessionListCount = useCallback((sessionId: string, newMessages: Message[]) => {
    setSessions((prev) => {
      const next = updateSessionsListWithCount(prev, sessionId, newMessages);
      saveSessionsBackup(next);
      return next;
    });
  }, []);

  const updateActiveSessionMessages = useCallback((newMessages: Message[], targetId?: string, opts?: { persist?: boolean; syncList?: boolean }) => {
    const sessionId = targetId || activeSessionRef.current?.id || activeSessionId;
    const shouldPersist = opts?.persist === true;
    const shouldSyncList = opts?.syncList === true;

    if (shouldPersist && sessionId) saveActiveSessionMessages(sessionId, newMessages);

    if (!targetId || activeSessionRef.current?.id === targetId) {
      setActiveSession((prev) => {
        const updated = buildUpdatedSessionDetail(prev, sessionId, newMessages);
        activeSessionRef.current = updated;
        return updated;
      });
    } else {
      // Background session update: keep storage only when explicitly requested.
      if (shouldPersist && sessionId) saveActiveSessionMessages(sessionId, newMessages);
    }

    if (sessionId && shouldSyncList) {
      syncSessionListCount(sessionId, newMessages);
    }
  }, [activeSessionId, syncSessionListCount]);

  const setActiveSessionId = useCallback((id: string | null) => {
    const prev = activeSessionRef.current;
    if (prev?.id && prev.id !== id) {
      saveActiveSessionMessages(prev.id, prev.messages);
      syncSessionListCount(prev.id, prev.messages);
    }
    startTransition(() => setActiveSessionIdState(id));
    if (id) {
      if (activeSessionRef.current?.id !== id) fetchSessionDetail(id);
    } else {
      activeSessionRef.current = null;
      setActiveSession(null);
    }
  }, [fetchSessionDetail, syncSessionListCount]);

  useEffect(() => {
    const flush = () => {
      const current = activeSessionRef.current;
      if (current?.id) {
        saveActiveSessionMessages(current.id, current.messages);
        syncSessionListCount(current.id, current.messages);
      }
    };
    window.addEventListener('pagehide', flush);
    window.addEventListener('beforeunload', flush);
    return () => {
      window.removeEventListener('pagehide', flush);
      window.removeEventListener('beforeunload', flush);
    };
  }, [syncSessionListCount]);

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
