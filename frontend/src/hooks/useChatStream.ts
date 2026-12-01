/**
 * Simple Domain — Hook useChatStream
 * Principio de Responsabilidad Única (SRP): Control del ciclo de vida del streaming SSE.
 */

import { useState, useRef, useCallback } from 'react';
import { streamChatCompletion } from '../services/relicStreamService';
import { Message, MessagePart } from '../types/relic';
import { saveActiveSessionMessages } from '../services/sessionStorage';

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
