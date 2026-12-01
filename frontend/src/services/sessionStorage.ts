/**
 * Simple Domain — Almacenamiento y Caché Local de Sesiones (aislado por usuario)
 */

import { ChatSessionSummary } from './sessionsApi';
import { getStoredUser } from './controlPlaneService';

function getUserScope(): string {
  return getStoredUser()?.id || 'anonymous';
}

function getSessionsKey(): string {
  return `relic_chat_sessions_backup_${getUserScope()}`;
}

export function saveSessionsBackup(sessions: ChatSessionSummary[]): void {
  try {
    localStorage.setItem(getSessionsKey(), JSON.stringify(sessions));
  } catch {}
}

export function loadSessionsBackup(): ChatSessionSummary[] {
  try {
    const raw = localStorage.getItem(getSessionsKey());
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveActiveSessionMessages(sessionId: string, messages: any[]): void {
  try {
    localStorage.setItem(`relic_session_${getUserScope()}_${sessionId}`, JSON.stringify(messages));
    localStorage.setItem(`relic_active_session_id_${getUserScope()}`, sessionId);
  } catch {}
}

export function loadActiveSessionMessages(sessionId: string): any[] {
  try {
    const raw = localStorage.getItem(`relic_session_${getUserScope()}_${sessionId}`);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function removeSessionStorage(sessionId: string): void {
  try {
    localStorage.removeItem(`relic_session_${getUserScope()}_${sessionId}`);
  } catch {}
}
