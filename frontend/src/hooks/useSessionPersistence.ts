import { useCallback, useEffect, TransitionStartFunction } from 'react';
import { ChatSessionDetail, ChatSessionSummary } from '../services/sessionsApi';
import { Message } from '../types/relic';
import { saveActiveSessionMessages, saveSessionsBackup } from '../services/sessionStorage';
import { buildUpdatedSessionDetail, updateSessionsListWithCount } from './chatSessionHelpers';

interface Params {
  activeSessionId: string | null;
  activeSessionRef: React.MutableRefObject<ChatSessionDetail | null>;
  setSessions: React.Dispatch<React.SetStateAction<ChatSessionSummary[]>>;
  setActiveSession: React.Dispatch<React.SetStateAction<ChatSessionDetail | null>>;
  setActiveSessionIdState: React.Dispatch<React.SetStateAction<string | null>>;
  startTransition: TransitionStartFunction;
  fetchSessionDetail: (id: string, currentList?: ChatSessionSummary[]) => Promise<void>;
}

export function useSessionPersistence({
  activeSessionId, activeSessionRef, setSessions, setActiveSession, setActiveSessionIdState, startTransition, fetchSessionDetail,
}: Params) {
  const syncSessionListCount = useCallback((sessionId: string, newMessages: Message[]) => {
    setSessions((prev) => {
      const next = updateSessionsListWithCount(prev, sessionId, newMessages);
      saveSessionsBackup(next);
      return next;
    });
  }, [setSessions]);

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
      if (shouldPersist && sessionId) saveActiveSessionMessages(sessionId, newMessages);
    }
    if (sessionId && shouldSyncList) syncSessionListCount(sessionId, newMessages);
  }, [activeSessionId, activeSessionRef, setActiveSession, syncSessionListCount]);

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
  }, [activeSessionRef, fetchSessionDetail, setActiveSession, setActiveSessionIdState, startTransition, syncSessionListCount]);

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
  }, [activeSessionRef, syncSessionListCount]);

  return { syncSessionListCount, updateActiveSessionMessages, setActiveSessionId };
}
