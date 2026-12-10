/**
 * Simple Domain — Servicio de Streaming de Inferencia RELIC Engine
 * Responsabilidad Única (SRP): Manejo de peticiones SSE (text, tool_start, tool_end, done) y fallback legacy.
 */

import { ChatOptions, ChatStreamState, ChatStreamStateInfo } from '../types/relic';
import { parseStreamStateInfo, createToolCallTagFilter } from './relicStreamParser';
import { openRelicStream } from './relicStreamConnect';

export type { ChatStreamState, ChatStreamStateInfo };

export async function streamChatCompletion({
  messages, sessionId, cartridge, securityLevel = 2, onUpdate, onToolEvent, onToolStart, onToolEnd, onSessionTitle, onStateChange, signal, maxTokens = 2048, temperature = 0.1,
}: ChatOptions): Promise<void> {
  const { reader, cleanup } = await openRelicStream({ messages, sessionId, cartridge, securityLevel, maxTokens, temperature, signal });
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let currentEvent = '';
  const filterVisibleText = createToolCallTagFilter();

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) { currentEvent = ''; continue; }
        if (trimmed.startsWith('event: ')) { currentEvent = trimmed.slice(7).trim(); continue; }
        if (!trimmed.startsWith('data: ')) continue;

        const dataPayload = trimmed.slice(6).trim();
        if (dataPayload === '[DONE]' || currentEvent === 'done') { onStateChange?.({ state: 'done' }); return; }
        try {
          const parsed = JSON.parse(dataPayload);
          if (currentEvent === 'state') {
            const stateInfo = parseStreamStateInfo(parsed);
            if (stateInfo) onStateChange?.(stateInfo);
            if (!parsed.error) continue;
          }
          if (currentEvent === 'error' || parsed.error) throw new Error(parsed.error || 'Error en streaming');
          if (currentEvent === 'tool_start' && onToolStart) { onToolStart(parsed); continue; }
          if (currentEvent === 'tool_end' && onToolEnd) { onToolEnd(parsed); continue; }
          if (currentEvent === 'session_title' && onSessionTitle && parsed.title) { onSessionTitle(parsed); continue; }
          if (currentEvent === 'text' && typeof parsed.delta === 'string') { if (parsed.delta) onUpdate(parsed.delta); continue; }
          if (parsed.tool_event && onToolEvent) onToolEvent(parsed.tool_event);
          const contentDelta = parsed.choices?.[0]?.delta?.content;
          if (contentDelta) {
            const visible = filterVisibleText(contentDelta);
            if (visible) onUpdate(visible);
          }
        } catch (e: any) {
          if (e.message && !e.message.includes('JSON')) throw e;
        }
      }
    }
  } finally {
    cleanup();
    reader.releaseLock();
  }
}
