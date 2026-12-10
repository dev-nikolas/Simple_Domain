import { useCallback } from 'react';
import { ChatSessionDetail, ChatSessionSummary } from '../services/sessionsApi';
import { saveSessionsBackup } from '../services/sessionStorage';
import { createSessionRecord, deleteSessionRecord, renameSessionRecord } from '../services/sessionActions';

interface Params {
  isOfflineRef: React.MutableRefObject<boolean>;
  sessionsRef: React.MutableRefObject<ChatSessionSummary[]>;
  activeSessionRef: React.MutableRefObject<ChatSessionDetail | null>;
  activeSessionId: string | null;
  setSessions: React.Dispatch<React.SetStateAction<ChatSessionSummary[]>>;
  setActiveSession: React.Dispatch<React.SetStateAction<ChatSessionDetail | null>>;
  setActiveSessionIdState: React.Dispatch<React.SetStateAction<string | null>>;
  setSessionError: React.Dispatch<React.SetStateAction<string | null>>;
  fetchSessionDetail: (id: string, currentList?: ChatSessionSummary[]) => Promise<void>;
}

export function useSessionMutations({
  isOfflineRef, sessionsRef, activeSessionRef, activeSessionId, setSessions, setActiveSession, setActiveSessionIdState, setSessionError, fetchSessionDetail,
}: Params) {
  const createNewSession = useCallback(async () => {
    const { detail, nextList, error } = await createSessionRecord(isOfflineRef.current, sessionsRef.current);
    if (error) setSessionError(error);
    activeSessionRef.current = detail;
    setSessions(nextList);
    setActiveSessionIdState(detail.id);
    setActiveSession(detail);
    return detail;
  }, [activeSessionRef, isOfflineRef, sessionsRef, setActiveSession, setActiveSessionIdState, setSessionError, setSessions]);

  const applySessionTitle = useCallback((id: string, newTitle: string) => {
    const trimmed = newTitle.trim();
    if (!trimmed) return;
    setSessions((prev) => { const next = prev.map((s) => (s.id === id ? { ...s, title: trimmed } : s)); saveSessionsBackup(next); return next; });
    if (activeSessionRef.current?.id === id) {
      setActiveSession((prev) => { const next = prev ? { ...prev, title: trimmed } : null; activeSessionRef.current = next; return next; });
    }
  }, [activeSessionRef, setActiveSession, setSessions]);

  const renameSession = useCallback(async (id: string, newTitle: string) => {
    const trimmed = newTitle.trim();
    if (!trimmed) return;
    const { nextList, error } = await renameSessionRecord(id, trimmed, isOfflineRef.current, sessionsRef.current);
    if (error) setSessionError(error);
    setSessions(nextList);
    if (activeSessionRef.current?.id === id) {
      setActiveSession((prev) => { const next = prev ? { ...prev, title: trimmed } : null; activeSessionRef.current = next; return next; });
    }
  }, [activeSessionRef, isOfflineRef, sessionsRef, setActiveSession, setSessionError, setSessions]);

  const deleteSession = useCallback(async (id: string): Promise<boolean> => {
    const { nextList, error } = await deleteSessionRecord(id, isOfflineRef.current, sessionsRef.current);
    if (error) { setSessionError(error); return false; }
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
  }, [activeSessionId, activeSessionRef, fetchSessionDetail, isOfflineRef, sessionsRef, setActiveSession, setActiveSessionIdState, setSessionError, setSessions]);

  return { createNewSession, applySessionTitle, renameSession, deleteSession };
}
