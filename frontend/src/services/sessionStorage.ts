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

function getLruKey(): string {
  return `relic_session_lru_${getUserScope()}`;
}

function readLruList(): string[] {
  try {
    const raw = localStorage.getItem(getLruKey());
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function touchLru(sessionKey: string): void {
  try {
    const next = readLruList().filter((k) => k !== sessionKey);
    next.push(sessionKey);
    localStorage.setItem(getLruKey(), JSON.stringify(next));
  } catch {
    // ignorar si no hay espacio para actualizar metadatos LRU
  }
}

function isQuotaError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { name?: string; code?: number };
  return e.name === 'QuotaExceededError' || e.name === 'NS_ERROR_DOM_QUOTA_REACHED' || e.code === 22 || e.code === 1014;
}

function evictOldestSessionKey(protectedKey: string): boolean {
  const prefix = `relic_session_${getUserScope()}_`;
  const lru = readLruList().filter((k) => k !== protectedKey && k.startsWith(prefix));
  if (lru.length > 0) {
    const victim = lru[0];
    localStorage.removeItem(victim);
    try {
      localStorage.setItem(getLruKey(), JSON.stringify(lru.slice(1)));
    } catch {
      // ignorar
    }
    return true;
  }
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k && k !== protectedKey && k.startsWith(prefix)) {
      localStorage.removeItem(k);
      return true;
    }
  }
  return false;
}

export function safeSetItem(key: string, value: string): boolean {
  for (let attempt = 0; attempt < 12; attempt++) {
    try {
      localStorage.setItem(key, value);
      return true;
    } catch (err) {
      if (!isQuotaError(err) || !evictOldestSessionKey(key)) return false;
    }
  }
  return false;
}

export function saveSessionsBackup(sessions: ChatSessionSummary[]): void {
  safeSetItem(getSessionsKey(), JSON.stringify(sessions));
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
  const key = `relic_session_${getUserScope()}_${sessionId}`;
  if (safeSetItem(key, JSON.stringify(messages))) {
    touchLru(key);
    safeSetItem(`relic_active_session_id_${getUserScope()}`, sessionId);
  }
}

export function loadActiveSessionMessages(sessionId: string): any[] {
  try {
    const key = `relic_session_${getUserScope()}_${sessionId}`;
    const raw = localStorage.getItem(key);
    if (raw) touchLru(key);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function removeSessionStorage(sessionId: string): void {
  try {
    const key = `relic_session_${getUserScope()}_${sessionId}`;
    localStorage.removeItem(key);
    const lru = readLruList().filter((k) => k !== key);
    localStorage.setItem(getLruKey(), JSON.stringify(lru));
  } catch {
    // ignorar errores de almacenamiento
  }
}
