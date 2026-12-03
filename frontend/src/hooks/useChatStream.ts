/**
 * Simple Domain — Hook useChatStream
 * Principio de Responsabilidad Única (SRP): Control del ciclo de vida del streaming SSE.
 */

import { useState, useRef, useCallback } from 'react';
import { streamChatCompletion } from '../services/relicStreamService';
import { ChatStreamState, ChatStreamStateInfo, Message, MessagePart } from '../types/relic';
import { saveActiveSessionMessages } from '../services/sessionStorage';

export type { ChatStreamState, ChatStreamStateInfo };

const IDLE_STREAM_STATE: ChatStreamStateInfo = { state: 'idle' };

interface UseChatStreamOptions {
  activeSessionId: string | null;
  activeCartridge: string;
  securityLevel: number;
  updateMessages: (messages: Message[], targetId?: string) => void;
  onSessionTitle?: (sessionId: string, title: string) => void;
}

function classifyChatError(error: any): { tag: string; message: string } {
  const rawMsg = String(error?.message || 'Error conectando con RELIC');
  const status = error?.status;
  const lower = rawMsg.toLowerCase();

  if (status === 403 || lower.includes('403') || lower.includes('cuenta inactiva') || lower.includes('inactive')) {
    return {
      tag: '403',
      message: 'Tu cuenta está inactiva. Contacta a un administrador para reactivar el acceso.',
    };
  }
  if (status === 401 || lower.includes('401') || lower.includes('sesión expirada') || lower.includes('unauthorized')) {
    return {
      tag: '401',
      message: 'Tu sesión ha expirado. Inicia sesión nuevamente para continuar.',
    };
  }
  if (status === 429 || lower.includes('429') || lower.includes('rate limit') || lower.includes('demasiadas peticiones')) {
    return {
      tag: 'RATE_LIMIT',
      message: 'Has alcanzado el límite temporal de peticiones (429). Espera unos segundos e intenta nuevamente.',
    };
  }
  if (
    error?.name === 'TimeoutError' ||
    lower.includes('timeouterror') ||
    lower.includes('tiempo de espera') ||
    lower.includes('timed out')
  ) {
    return {
      tag: 'TIMEOUT',
      message: 'Tiempo de espera agotado al conectar con el motor RELIC. Intenta nuevamente.',
    };
  }
  if (
    status === 503 ||
    lower.includes('503') ||
    lower.includes('err_connection_refused') ||
    lower.includes('econnrefused') ||
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('motor desconectado')
  ) {
    return {
      tag: '503',
      message: 'Motor RELIC desconectado. Verifica que el servidor de inferencia esté en ejecución.',
    };
  }
  return {
    tag: 'GENERIC',
    message: rawMsg,
  };
}

export function useChatStream({
  activeSessionId,
  activeCartridge,
  securityLevel,
  updateMessages,
  onSessionTitle,
}: UseChatStreamOptions) {
  const [generatingSessionIds, setGeneratingSessionIds] = useState<Set<string>>(() => new Set());
  const [streamStatesBySession, setStreamStatesBySession] = useState<Record<string, ChatStreamStateInfo>>({});
  const [chatError, setChatError] = useState<string | null>(null);
  const streamsBySessionRef = useRef<Map<string, { controller: AbortController; userAborted: boolean }>>(new Map());

  const activeStreamKey = activeSessionId || '__default__';
  const isGenerating = generatingSessionIds.has(activeStreamKey);
  const streamState = streamStatesBySession[activeStreamKey] || IDLE_STREAM_STATE;

  const setSessionStreamState = useCallback((streamKey: string, stateInfo: ChatStreamStateInfo) => {
    setStreamStatesBySession((prev) => ({ ...prev, [streamKey]: stateInfo }));
  }, []);

  const startStream = useCallback(
    async (messagesForRelic: Message[], overrideSessionId?: string) => {
      const targetSessionId = overrideSessionId || activeSessionId || undefined;
      const streamKey = targetSessionId || '__default__';
      const controller = new AbortController();
      const streamEntry = { controller, userAborted: false };
      streamsBySessionRef.current.set(streamKey, streamEntry);
      setGeneratingSessionIds((prev) => {
        const next = new Set(prev);
        next.add(streamKey);
        return next;
      });
      setSessionStreamState(streamKey, { state: 'processing_prompt' });
      setChatError(null);
      let accumulated = '';
      let parts: MessagePart[] = [];
      let toolEvents: import('../types/relic').ToolEvent[] = [];

      const emitAssistant = () => {
        updateMessages(
          [
            ...messagesForRelic,
            {
              role: 'assistant',
              content: accumulated,
              parts: parts.length > 0 ? [...parts] : undefined,
              toolEvents: toolEvents.length > 0 ? toolEvents : undefined,
            },
          ],
          targetSessionId
        );
      };

      try {
        await streamChatCompletion({
          messages: messagesForRelic,
          sessionId: targetSessionId,
          cartridge: activeCartridge,
          securityLevel,
          signal: controller.signal,
          onStateChange: (stateInfo) => {
            setSessionStreamState(streamKey, stateInfo);
          },
          onToolStart: (ev) => {
            parts = [
              ...parts,
              {
                type: 'tool',
                id: ev.id,
                name: ev.name,
                input: ev.input || {},
                status: 'running',
              },
            ];
            emitAssistant();
          },
          onSessionTitle: (ev) => {
            if (onSessionTitle && ev.sessionId && ev.title) {
              onSessionTitle(ev.sessionId, ev.title);
            }
          },
          onToolEnd: (ev) => {
            const idx = parts.findIndex((p) => p.type === 'tool' && p.id === ev.id);
            if (idx >= 0) {
              const existing = parts[idx];
              if (existing.type === 'tool') {
                parts = parts.map((p, i) =>
                  i === idx
                    ? {
                        ...existing,
                        status: ev.status,
                        output: ev.output,
                        ms: ev.ms,
                        truncated: ev.truncated,
                        approvalId: ev.approvalId,
                      }
                    : p
                );
              }
            } else {
              parts = [
                ...parts,
                {
                  type: 'tool',
                  id: ev.id,
                  name: ev.name,
                  input: {},
                  status: ev.status,
                  output: ev.output,
                  ms: ev.ms,
                  truncated: ev.truncated,
                  approvalId: ev.approvalId,
                },
              ];
            }
            emitAssistant();
          },
          onToolEvent: (ev) => {
            const idx = toolEvents.findIndex((t) =>
              ev.callId ? t.callId === ev.callId : (t.toolName === ev.toolName && t.args?.command === ev.args?.command)
            );
            toolEvents = idx >= 0
              ? toolEvents.map((t, i) => (i === idx ? { ...t, ...ev } : t))
              : [...toolEvents, ev];
            emitAssistant();
          },
          onUpdate: (token) => {
            const delta = token ?? '';
            accumulated += delta;
            if (delta) {
              const last = parts[parts.length - 1];
              if (last && last.type === 'text') {
                parts = [
                  ...parts.slice(0, -1),
                  { type: 'text', text: last.text + delta },
                ];
              } else {
                parts = [...parts, { type: 'text', text: delta }];
              }
            }
            emitAssistant();
          },
        });

        const finalMessages: Message[] = [
          ...messagesForRelic,
          {
            role: 'assistant',
            content: accumulated,
            parts: parts.length > 0 ? parts : undefined,
            toolEvents: toolEvents.length > 0 ? toolEvents : undefined,
          },
        ];
        updateMessages(finalMessages, targetSessionId);

        if (targetSessionId) {
          saveActiveSessionMessages(targetSessionId, finalMessages);
        }
        setStreamStatesBySession((prev) => {
          const cur = prev[streamKey]?.state;
          return cur === 'done' || cur === 'error' ? prev : { ...prev, [streamKey]: { state: 'done' } };
        });
      } catch (error: any) {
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
            {
              role: 'assistant',
              content: accumulated
                ? accumulated + `\n\n*(Error en streaming: ${classified.message})*`
                : `[RELIC_ERROR:${classified.tag}] ${classified.message}`,
            },
          ];
          updateMessages(fallbackMessages, targetSessionId);
        }
      } finally {
        streamsBySessionRef.current.delete(streamKey);
        setGeneratingSessionIds((prev) => {
          const next = new Set(prev);
          next.delete(streamKey);
          return next;
        });
      }
    },
    [activeSessionId, activeCartridge, securityLevel, updateMessages, onSessionTitle, setSessionStreamState]
  );

  const stopGeneration = useCallback((sessionId?: string) => {
    const key = sessionId || activeSessionId || '__default__';
    const entry = streamsBySessionRef.current.get(key);
    if (entry) {
      entry.userAborted = true;
      entry.controller.abort();
      streamsBySessionRef.current.delete(key);
      setGeneratingSessionIds((prev) => {
        const next = new Set(prev);
        next.delete(key);
        return next;
      });
      setSessionStreamState(key, IDLE_STREAM_STATE);
    }
  }, [activeSessionId, setSessionStreamState]);

  return {
    isGenerating,
    streamState,
    generatingSessionIds,
    chatError,
    setChatError,
    startStream,
    stopGeneration,
  };
}
