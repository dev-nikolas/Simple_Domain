import { ChatSessionDetail, ChatSessionSummary, sessionsApi } from '../services/sessionsApi';
import { Message } from '../types/relic';
import { Conversation } from '../types/conversations';
import {
  loadActiveSessionMessages,
  removeSessionStorage,
  saveActiveSessionMessages,
  saveSessionsBackup,
} from '../services/sessionStorage';

export function deriveSessionTitle(currentTitle: string, _messages: Message[]): string {
  return currentTitle;
}

export function buildUpdatedSessionDetail(
  prev: ChatSessionDetail | null,
  sessionId: string | null | undefined,
  newMessages: Message[]
): ChatSessionDetail | null {
  const base =
    prev ||
    (sessionId
      ? { id: sessionId, title: 'Nueva Conversación', messages: [], updatedAt: Date.now() }
      : null);
  if (!base) return null;
  const title = deriveSessionTitle(base.title, newMessages);
  return { ...base, title, messages: newMessages, updatedAt: Date.now() };
}

export function updateSessionsListWithCount(
  sessions: ChatSessionSummary[],
  sessionId: string,
  newMessages: Message[]
): ChatSessionSummary[] {
  const nonSystemCount = newMessages.filter((m) => m.role !== 'system').length;
  const updated = sessions.map((s) =>
    s.id === sessionId ? { ...s, messageCount: nonSystemCount, updatedAt: Date.now() } : s
  );
  saveSessionsBackup(updated);
  return updated;
}

export function mergeServerAndCachedMessages(
  serverMessages: Message[] | undefined,
  cachedMessages: Message[],
  fallbackMessages: Message[]
): Message[] {
  if (serverMessages && serverMessages.length > 1) return serverMessages;
  if (cachedMessages.length > (serverMessages?.length || 0)) return cachedMessages;
  return serverMessages || fallbackMessages;
}

export type SessionDetailLoadOutcome =
  | { kind: 'ok'; detail: ChatSessionDetail; offline: boolean }
  | { kind: 'not_found' }
  | { kind: 'error'; message: string; status?: number; detail: ChatSessionDetail };

export async function loadSessionDetailWithFallback(
  id: string,
  listToSearch: ChatSessionSummary[],
  isOffline: boolean
): Promise<SessionDetailLoadOutcome> {
  const cached = loadActiveSessionMessages(id);
  const fallbackTitle = listToSearch.find((s) => s.id === id)?.title || 'Nueva Conversación';
  const fallbackMsgs = cached.length > 0 ? cached : [];

  if (isOffline) {
    return {
      kind: 'ok',
      detail: { id, title: fallbackTitle, messages: fallbackMsgs, updatedAt: Date.now() },
      offline: true,
    };
  }
  try {
    const detail = await sessionsApi.get(id);
    const mergedMessages = mergeServerAndCachedMessages(detail.messages, cached, fallbackMsgs);
    saveActiveSessionMessages(id, mergedMessages);
    return { kind: 'ok', detail: { ...detail, messages: mergedMessages }, offline: false };
  } catch (err: unknown) {
    const status = (err as { status?: number })?.status;
    if (status === 404) {
      removeSessionStorage(id);
      return { kind: 'not_found' };
    }
    console.warn('[chatSessionHelpers] Error cargando detalle de sesión:', err);
    if (status === 401 || status === 403 || (status !== undefined && status >= 500)) {
      const message = err instanceof Error ? err.message : `Error HTTP ${status}`;
      return {
        kind: 'error',
        message,
        status,
        detail: { id, title: fallbackTitle, messages: fallbackMsgs, updatedAt: Date.now() },
      };
    }
    return {
      kind: 'ok',
      detail: { id, title: fallbackTitle, messages: fallbackMsgs, updatedAt: Date.now() },
      offline: true,
    };
  }
}

export function mapSessionsToConversations(sessions: ChatSessionSummary[]): Conversation[] {
  return sessions.map((s) => ({
    id: s.id,
    title: s.title,
    created_at: new Date(s.updatedAt).toISOString(),
    updated_at: new Date(s.updatedAt).toISOString(),
    messages: [],
    archive_ids: [],
    message_count: s.messageCount,
  }));
}

export function mapSessionDetailToConversation(
  activeSession: ChatSessionDetail | null
): Conversation | null {
  if (!activeSession) return null;
  const iso = new Date(activeSession.updatedAt).toISOString();
  return {
    id: activeSession.id,
    title: activeSession.title,
    created_at: iso,
    updated_at: iso,
    messages: activeSession.messages.map((m, idx) => ({
      id: `${activeSession.id}-${idx}`,
      conversation_id: activeSession.id,
      role: (m.role === 'tool' ? 'assistant' : m.role) as 'user' | 'assistant' | 'system',
      content: m.content,
      toolEvents: m.toolEvents,
      created_at: iso,
    })),
    archive_ids: [],
  };
}
