/**
 * Simple Domain — Servicio de Streaming de Inferencia RELIC Engine
 * Responsabilidad Única (SRP): Manejo de peticiones SSE (text, tool_start, tool_end, done) y fallback legacy.
 */

import { API_BASE_URL } from '../config/env';
import { ChatOptions } from '../types/relic';
import { getStoredToken, getStoredUser } from './controlPlaneAuth';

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

  const response = await fetch(url, {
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
    signal,
  });

  if (!response.ok) {
    let errorDetail = `${response.status} - ${response.statusText}`;
    try {
      const errJson = await response.json();
      if (errJson.error) errorDetail = errJson.error;
    } catch {
      // Ignorar fallback
    }
    throw new Error(`[RELIC Gateway Error] ${errorDetail}`);
  }

  if (!response.body) {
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
            return;
          }

          try {
            const parsed = JSON.parse(dataPayload);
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
    reader.releaseLock();
  }
}
