/**
 * Simple Domain — Servicio de Streaming de Inferencia RELIC Engine
 * Responsabilidad Única (SRP): Manejo de peticiones SSE (text, tool_start, tool_end, done) y fallback legacy.
 */

import { API_BASE_URL } from '../config/env';
import { ChatOptions, ChatStreamState, ChatStreamStateInfo } from '../types/relic';
import { getStoredToken, getStoredUser } from './controlPlaneAuth';

export type { ChatStreamState, ChatStreamStateInfo };

const VALID_STREAM_STATES = new Set<ChatStreamState>([
  'queued',
  'processing_prompt',
  'compacting',
  'generating',
  'executing_tool',
  'done',
  'error',
]);

function parseStreamStateInfo(parsed: Record<string, unknown>): ChatStreamStateInfo | null {
  const rawState = typeof parsed.state === 'string' ? parsed.state : '';
  if (!VALID_STREAM_STATES.has(rawState as ChatStreamState)) return null;
  const info: ChatStreamStateInfo = { state: rawState as ChatStreamState };
  if (typeof parsed.position === 'number') info.position = parsed.position;
  if (typeof parsed.tool === 'string') info.tool = parsed.tool;
  else if (typeof parsed.toolName === 'string') info.tool = parsed.toolName;
  if (typeof parsed.usageRatio === 'number') info.usageRatio = parsed.usageRatio;
  else if (typeof parsed.usage_ratio === 'number') info.usageRatio = parsed.usage_ratio;
  return info;
}

export async function streamChatCompletion({
  messages,
  sessionId,
  cartridge,
  securityLevel = 2,
  onUpdate,
  onToolEvent,
  onToolStart,
  onToolEnd,
  onSessionTitle,
  onStateChange,
  signal,
  maxTokens = 2048,
  temperature = 0.1,
}: ChatOptions): Promise<void> {
  const url = `${API_BASE_URL}/v1/chat/completions`;
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const token = getStoredToken();
  const user = getStoredUser();
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  if (user?.id) {
    headers['x-user-id'] = user.id;
  }

  const connectController = new AbortController();
  let timedOut = false;
  const connectTimer = setTimeout(() => {
    timedOut = true;
    connectController.abort(
      new DOMException('Tiempo de espera agotado al conectar con el motor RELIC (30s).', 'TimeoutError')
    );
  }, 30000);
  const timeoutSignal = typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
    ? AbortSignal.timeout(30000)
    : null;
  const onTimeoutSignal = () => {
    timedOut = true;
    connectController.abort(
      new DOMException('Tiempo de espera agotado al conectar con el motor RELIC (30s).', 'TimeoutError')
    );
  };
  const onCallerAbort = () => connectController.abort(signal?.reason);

  if (signal) {
    if (signal.aborted) {
      clearTimeout(connectTimer);
      throw signal.reason instanceof Error ? signal.reason : new DOMException('Aborted', 'AbortError');
    }
    signal.addEventListener('abort', onCallerAbort, { once: true });
  }
  timeoutSignal?.addEventListener('abort', onTimeoutSignal, { once: true });

  let response: Response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        messages,
        session_id: sessionId,
        cartridge,
        security_level: securityLevel,
        stream: true,
        temperature,
        max_tokens: maxTokens,
      }),
      signal: connectController.signal,
    });
  } catch (err: unknown) {
    if (timedOut || (err instanceof Error && err.name === 'TimeoutError')) {
      const timeoutErr = new Error('Tiempo de espera agotado al conectar con el motor RELIC (30s).');
      timeoutErr.name = 'TimeoutError';
      throw timeoutErr;
    }
    throw err;
  } finally {
    clearTimeout(connectTimer);
    timeoutSignal?.removeEventListener('abort', onTimeoutSignal);
  }

  if (!response.ok) {
    signal?.removeEventListener('abort', onCallerAbort);
    let errorDetail = `${response.status} - ${response.statusText}`;
    try {
      const errJson = await response.json();
      if (errJson.error) errorDetail = errJson.error;
    } catch {
      // Ignorar fallback
    }
    if (response.status === 429 && errorDetail.startsWith('429')) {
      errorDetail = 'Demasiadas peticiones (429). Espera unos segundos e intenta nuevamente.';
    }
    const httpErr = new Error(`[RELIC Gateway Error] ${errorDetail}`) as Error & { status?: number };
    httpErr.status = response.status;
    throw httpErr;
  }

  if (!response.body) {
    signal?.removeEventListener('abort', onCallerAbort);
    throw new Error('El canal de streaming del motor RELIC no devolvió datos.');
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let currentEvent = '';
  let inToolCall = false;
  let pendingTag = '';

  const filterVisibleText = (chunk: string): string => {
    let out = '';
    for (let i = 0; i < chunk.length; i++) {
      const ch = chunk[i];
      if (inToolCall) {
        pendingTag += ch;
        if (pendingTag.endsWith('</tool_call>')) {
          inToolCall = false;
          pendingTag = '';
        } else if (pendingTag.length > 4096) {
          pendingTag = pendingTag.slice(-32);
        }
      } else {
        pendingTag += ch;
        if (pendingTag === '<tool_call>') {
          inToolCall = true;
          pendingTag = '';
        } else if (!'<tool_call>'.startsWith(pendingTag)) {
          out += pendingTag;
          pendingTag = '';
        }
      }
    }
    return out;
  };

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) {
          currentEvent = '';
          continue;
        }

        if (trimmed.startsWith('event: ')) {
          currentEvent = trimmed.slice(7).trim();
          continue;
        }

        if (trimmed.startsWith('data: ')) {
          const dataPayload = trimmed.slice(6).trim();

          if (dataPayload === '[DONE]' || currentEvent === 'done') {
            onStateChange?.({ state: 'done' });
            return;
          }

          try {
            const parsed = JSON.parse(dataPayload);
            if (currentEvent === 'state') {
              const stateInfo = parseStreamStateInfo(parsed);
              if (stateInfo) onStateChange?.(stateInfo);
              if (!parsed.error) continue;
            }
            if (currentEvent === 'error' || parsed.error) {
              throw new Error(parsed.error || 'Error en streaming');
            }
            if (currentEvent === 'tool_start' && onToolStart) {
              onToolStart(parsed);
              continue;
            }
            if (currentEvent === 'tool_end' && onToolEnd) {
              onToolEnd(parsed);
              continue;
            }
            if (currentEvent === 'session_title' && onSessionTitle && parsed.title) {
              onSessionTitle(parsed);
              continue;
            }
            if (currentEvent === 'text' && typeof parsed.delta === 'string') {
              if (parsed.delta) onUpdate(parsed.delta);
              continue;
            }
            // Fallback legacy (choices/tool_event)
            if (parsed.tool_event && onToolEvent) {
              onToolEvent(parsed.tool_event);
            }
            const contentDelta = parsed.choices?.[0]?.delta?.content;
            if (contentDelta) {
              const visible = filterVisibleText(contentDelta);
              if (visible) onUpdate(visible);
            }
          } catch (e: any) {
            if (e.message && !e.message.includes('JSON')) {
              throw e;
            }
          }
        }
      }
    }
  } finally {
    signal?.removeEventListener('abort', onCallerAbort);
    reader.releaseLock();
  }
}
