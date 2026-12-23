import { streamChatCompletion } from '../services/relicStreamService';
import { ChatStreamStateInfo, Message, MessageErrorInfo, MessagePart } from '../types/relic';
import { saveActiveSessionMessages } from '../services/sessionStorage';
import { classifyChatError, IDLE_STREAM_STATE } from './chatStreamUtils';

export interface RunChatStreamParams {
  messagesForRelic: Message[];
  targetSessionId: string | undefined;
  streamKey: string;
  activeCartridge: string;
  securityLevel: number;
  streamEntry: { controller: AbortController; userAborted: boolean };
  isActiveStream: () => boolean;
  setSessionStreamState: (streamKey: string, stateInfo: ChatStreamStateInfo) => void;
  markDoneIfNeeded: (streamKey: string) => void;
  setChatError: (msg: string | null) => void;
  updateMessages: (messages: Message[], targetId?: string, opts?: { persist?: boolean; syncList?: boolean }) => void;
  onSessionTitle?: (sessionId: string, title: string) => void;
}

export async function runChatStreamSession(params: RunChatStreamParams): Promise<void> {
  const {
    messagesForRelic, targetSessionId, streamKey, activeCartridge, securityLevel,
    streamEntry, isActiveStream, setSessionStreamState, markDoneIfNeeded, setChatError, updateMessages, onSessionTitle,
  } = params;

  let accumulated = '';
  let parts: MessagePart[] = [];
  let toolEvents: import('../types/relic').ToolEvent[] = [];
  let pendingText = '';
  let dirty = false;
  let flushTimer: ReturnType<typeof setTimeout> | null = null;
  let checkpointTimer: ReturnType<typeof setInterval> | null = null;

  const clearFlushTimer = () => { if (flushTimer) { clearTimeout(flushTimer); flushTimer = null; } };
  const clearCheckpointTimer = () => { if (checkpointTimer) { clearInterval(checkpointTimer); checkpointTimer = null; } };
  const buildMessages = (errorInfo?: MessageErrorInfo): Message[] => [
    ...messagesForRelic,
    {
      role: 'assistant',
      content: accumulated,
      parts: parts.length > 0 ? [...parts] : undefined,
      toolEvents: toolEvents.length > 0 ? [...toolEvents] : undefined,
      ...(errorInfo ? { errorInfo } : {}),
    },
  ];
  const isLive = () => isActiveStream() && !streamEntry.controller.signal.aborted && !streamEntry.userAborted;
  const emitAssistant = (persist = false, syncList = false, errorInfo?: MessageErrorInfo) => {
    if (!isLive() && !persist) return;
    updateMessages(buildMessages(errorInfo), targetSessionId, { persist, syncList });
  };
  const applyPendingText = () => {
    if (!pendingText) return false;
    const delta = pendingText;
    pendingText = '';
    accumulated += delta;
    dirty = true;
    const last = parts[parts.length - 1];
    if (last && last.type === 'text') parts = [...parts.slice(0, -1), { type: 'text', text: last.text + delta }];
    else parts = [...parts, { type: 'text', text: delta }];
    return true;
  };
  const flushPending = (persist = false, syncList = false) => {
    clearFlushTimer();
    const had = applyPendingText();
    if (had || persist || syncList) emitAssistant(persist, syncList);
  };
  const scheduleFlush = () => {
    if (flushTimer) return;
    flushTimer = setTimeout(() => { flushTimer = null; flushPending(false, false); }, 60);
  };

  checkpointTimer = setInterval(() => {
    if (!isActiveStream() || !dirty) return;
    dirty = false;
    const snapshot = buildMessages();
    if (targetSessionId) {
      saveActiveSessionMessages(targetSessionId, snapshot);
      updateMessages(snapshot, targetSessionId, { persist: false, syncList: false });
    }
  }, 3000);

  try {
    await streamChatCompletion({
      messages: messagesForRelic,
      sessionId: targetSessionId,
      cartridge: activeCartridge,
      securityLevel,
      signal: streamEntry.controller.signal,
      onStateChange: (stateInfo) => { if (!isLive()) return; setSessionStreamState(streamKey, stateInfo); },
      onToolStart: (ev) => {
        if (!isLive()) return;
        flushPending(false, false);
        parts = [...parts, { type: 'tool', id: ev.id, name: ev.name, input: ev.input || {}, status: 'running' }];
        dirty = true;
        emitAssistant();
      },
      onSessionTitle: (ev) => {
        if (!isActiveStream()) return;
        if (onSessionTitle && ev.sessionId && ev.title) onSessionTitle(ev.sessionId, ev.title);
      },
      onToolEnd: (ev) => {
        if (!isLive()) return;
        flushPending(false, false);
        const idx = parts.findIndex((p) => p.type === 'tool' && p.id === ev.id);
        if (idx >= 0) {
          const existing = parts[idx];
          if (existing.type === 'tool') {
            parts = parts.map((p, i) => i === idx ? { ...existing, status: ev.status, output: ev.output, ms: ev.ms, truncated: ev.truncated, approvalId: ev.approvalId } : p);
          }
        } else {
          parts = [...parts, { type: 'tool', id: ev.id, name: ev.name, input: {}, status: ev.status, output: ev.output, ms: ev.ms, truncated: ev.truncated, approvalId: ev.approvalId }];
        }
        dirty = true;
        emitAssistant();
      },
      onToolEvent: (ev) => {
        if (!isLive()) return;
        flushPending(false, false);
        const idx = toolEvents.findIndex((t) => ev.callId ? t.callId === ev.callId : (t.toolName === ev.toolName && t.args?.command === ev.args?.command));
        toolEvents = idx >= 0 ? toolEvents.map((t, i) => (i === idx ? { ...t, ...ev } : t)) : [...toolEvents, ev];
        dirty = true;
        emitAssistant();
      },
      onUpdate: (token) => {
        if (!isLive()) return;
        const delta = token ?? '';
        if (!delta) return;
        pendingText += delta;
        dirty = true;
        scheduleFlush();
      },
    });

    if (streamEntry.controller.signal.aborted || streamEntry.userAborted) {
      clearFlushTimer();
      clearCheckpointTimer();
      pendingText = '';
      dirty = false;
      return;
    }

    flushPending(false, false);
    const hasVisible = Boolean(accumulated.trim()) || parts.length > 0 || toolEvents.length > 0;
    const finalMessages = hasVisible
      ? buildMessages()
      : buildMessages({ kind: 'EMPTY_RESPONSE', message: 'No se recibió respuesta. Intenta de nuevo.' });
    dirty = false;
    updateMessages(finalMessages, targetSessionId, { persist: true, syncList: true });
    clearCheckpointTimer();
    markDoneIfNeeded(streamKey);
  } catch (error: any) {
    clearFlushTimer();
    clearCheckpointTimer();
    const isUserAborted = (error?.name === 'AbortError' && streamEntry.userAborted) || streamEntry.userAborted;
    if (!isUserAborted) {
      applyPendingText();
    } else {
      pendingText = '';
    }
    setSessionStreamState(streamKey, isUserAborted ? IDLE_STREAM_STATE : { state: 'error' });
    if (!isUserAborted) {
      console.error('[useChatStream] Error en inferencia:', error);
      const classified = error?.name === 'AbortError'
        ? { tag: 'GENERIC' as const, message: 'La conexión de streaming fue interrumpida inesperadamente.' }
        : classifyChatError(error);
      setChatError(classified.message);
      const errorKind = (['403', '401', '429', 'RATE_LIMIT', 'TIMEOUT', '503', 'EMPTY_RESPONSE', 'GENERIC'].includes(classified.tag)
        ? classified.tag
        : 'GENERIC') as MessageErrorInfo['kind'];
      updateMessages(buildMessages({ kind: errorKind, message: classified.message }), targetSessionId, { persist: true, syncList: true });
    }
    dirty = false;
  } finally {
    clearFlushTimer();
    clearCheckpointTimer();
  }
}
