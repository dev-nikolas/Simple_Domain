import { streamChatCompletion } from '../services/relicStreamService';
import { ChatStreamStateInfo, Message, MessagePart } from '../types/relic';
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
  let flushTimer: ReturnType<typeof setTimeout> | null = null;
  let checkpointTimer: ReturnType<typeof setInterval> | null = null;

  const clearFlushTimer = () => { if (flushTimer) { clearTimeout(flushTimer); flushTimer = null; } };
  const clearCheckpointTimer = () => { if (checkpointTimer) { clearInterval(checkpointTimer); checkpointTimer = null; } };
  const buildMessages = (): Message[] => [
    ...messagesForRelic,
    { role: 'assistant', content: accumulated, parts: parts.length > 0 ? [...parts] : undefined, toolEvents: toolEvents.length > 0 ? toolEvents : undefined },
  ];
  const emitAssistant = (persist = false, syncList = false) => {
    if (!isActiveStream() && !persist) return;
    updateMessages(buildMessages(), targetSessionId, { persist, syncList });
  };
  const applyPendingText = () => {
    if (!pendingText) return false;
    const delta = pendingText;
    pendingText = '';
    accumulated += delta;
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
    if (!isActiveStream()) return;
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
      onStateChange: (stateInfo) => { if (!isActiveStream()) return; setSessionStreamState(streamKey, stateInfo); },
      onToolStart: (ev) => {
        if (!isActiveStream()) return;
        flushPending(false, false);
        parts = [...parts, { type: 'tool', id: ev.id, name: ev.name, input: ev.input || {}, status: 'running' }];
        emitAssistant();
      },
      onSessionTitle: (ev) => {
        if (!isActiveStream()) return;
        if (onSessionTitle && ev.sessionId && ev.title) onSessionTitle(ev.sessionId, ev.title);
      },
      onToolEnd: (ev) => {
        if (!isActiveStream()) return;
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
        emitAssistant();
      },
      onToolEvent: (ev) => {
        if (!isActiveStream()) return;
        flushPending(false, false);
        const idx = toolEvents.findIndex((t) => ev.callId ? t.callId === ev.callId : (t.toolName === ev.toolName && t.args?.command === ev.args?.command));
        toolEvents = idx >= 0 ? toolEvents.map((t, i) => (i === idx ? { ...t, ...ev } : t)) : [...toolEvents, ev];
        emitAssistant();
      },
      onUpdate: (token) => {
        if (!isActiveStream()) return;
        const delta = token ?? '';
        if (!delta) return;
        pendingText += delta;
        scheduleFlush();
      },
    });

    flushPending(false, false);
    const finalMessages = buildMessages();
    const last = finalMessages[finalMessages.length - 1];
    const hasVisible = Boolean(last?.content?.trim()) || (Array.isArray(last?.parts) && last.parts.length > 0) || (Array.isArray((last as any)?.toolEvents) && (last as any).toolEvents.length > 0);
    if (!hasVisible && last?.role === 'assistant') {
      finalMessages[finalMessages.length - 1] = {
        ...last,
        content: '[RELIC_ERROR:EMPTY_RESPONSE] No se recibió contenido del modelo. Intenta de nuevo o revisa el estado del motor.',
      };
    }
    updateMessages(finalMessages, targetSessionId, { persist: true, syncList: true });
    clearCheckpointTimer();
    markDoneIfNeeded(streamKey);
  } catch (error: any) {
    clearFlushTimer();
    clearCheckpointTimer();
    pendingText = '';
    const isUserAborted = error?.name === 'AbortError' && streamEntry.userAborted;
    setSessionStreamState(streamKey, isUserAborted ? IDLE_STREAM_STATE : { state: 'error' });
    if (!isUserAborted) {
      console.error('[useChatStream] Error en inferencia RELIC:', error);
      const classified = error?.name === 'AbortError'
        ? { tag: 'GENERIC', message: 'La conexión de streaming fue interrumpida inesperadamente.' }
        : classifyChatError(error);
      setChatError(classified.message);
      const fallbackMessages: Message[] = [
        ...messagesForRelic,
        { role: 'assistant', content: accumulated ? accumulated + `\n\n*(Error en streaming: ${classified.message})*` : `[RELIC_ERROR:${classified.tag}] ${classified.message}` },
      ];
      updateMessages(fallbackMessages, targetSessionId, { persist: true, syncList: true });
    }
  } finally {
    clearFlushTimer();
    clearCheckpointTimer();
  }
}
