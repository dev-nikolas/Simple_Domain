/**
 * Simple Domain — Hook useChatStream
 * Principio de Responsabilidad Única (SRP): Control del ciclo de vida del streaming SSE.
 */

import { useState, useRef, useCallback } from 'react';
import { streamChatCompletion } from '../services/relicStreamService';
import { Message } from '../types/relic';
import { saveActiveSessionMessages } from '../services/sessionStorage';

interface UseChatStreamOptions {
  activeSessionId: string | null;
  activeCartridge: string;
  securityLevel: number;
  updateMessages: (messages: Message[], targetId?: string) => void;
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
}: UseChatStreamOptions) {
  const [generatingSessionIds, setGeneratingSessionIds] = useState<Set<string>>(() => new Set());
  const [chatError, setChatError] = useState<string | null>(null);
  const streamsBySessionRef = useRef<Map<string, AbortController>>(new Map());

  const isGenerating = activeSessionId
    ? generatingSessionIds.has(activeSessionId)
    : generatingSessionIds.has('__default__');

  const startStream = useCallback(
    async (messagesForRelic: Message[], overrideSessionId?: string) => {
      const targetSessionId = overrideSessionId || activeSessionId || undefined;
      const streamKey = targetSessionId || '__default__';
      const controller = new AbortController();
      streamsBySessionRef.current.set(streamKey, controller);
      setGeneratingSessionIds((prev) => {
        const next = new Set(prev);
        next.add(streamKey);
        return next;
      });
      setChatError(null);
      let accumulated = '';
      let toolEvents: import('../types/relic').ToolEvent[] = [];

      try {
        await streamChatCompletion({
          messages: messagesForRelic,
          sessionId: targetSessionId,
          cartridge: activeCartridge,
          securityLevel,
          signal: controller.signal,
          onToolEvent: (ev) => {
            const idx = toolEvents.findIndex((t) =>
              ev.callId ? t.callId === ev.callId : (t.toolName === ev.toolName && t.args?.command === ev.args?.command)
            );
            toolEvents = idx >= 0
              ? toolEvents.map((t, i) => (i === idx ? { ...t, ...ev } : t))
              : [...toolEvents, ev];
            updateMessages(
              [
                ...messagesForRelic,
                { role: 'assistant', content: accumulated, toolEvents },
              ],
              targetSessionId
            );
          },
          onUpdate: (token) => {
            accumulated += (token ?? '');
            updateMessages(
              [
                ...messagesForRelic,
                { role: 'assistant', content: accumulated, toolEvents: toolEvents.length > 0 ? toolEvents : undefined },
              ],
              targetSessionId
            );
          },
        });

        const finalMessages: Message[] = [
          ...messagesForRelic,
          { role: 'assistant', content: accumulated, toolEvents: toolEvents.length > 0 ? toolEvents : undefined },
        ];
        updateMessages(finalMessages, targetSessionId);

        if (targetSessionId) {
          saveActiveSessionMessages(targetSessionId, finalMessages);
        }
      } catch (error: any) {
        if (error.name !== 'AbortError') {
          console.error('[useChatStream] Error en inferencia RELIC:', error);
          const classified = classifyChatError(error);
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
    [activeSessionId, activeCartridge, securityLevel, updateMessages]
  );

  const stopGeneration = useCallback((sessionId?: string) => {
    const key = sessionId || activeSessionId || '__default__';
    const controller = streamsBySessionRef.current.get(key);
    if (controller) {
      controller.abort();
      streamsBySessionRef.current.delete(key);
      setGeneratingSessionIds((prev) => {
        const next = new Set(prev);
        next.delete(key);
        return next;
      });
    }
  }, [activeSessionId]);

  return {
    isGenerating,
    generatingSessionIds,
    chatError,
    setChatError,
    startStream,
    stopGeneration,
  };
}
