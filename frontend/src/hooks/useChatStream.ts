import { useState, useRef, useCallback } from 'react';
import { ChatStreamState, ChatStreamStateInfo, Message } from '../types/relic';
import { runChatStreamSession } from './chatStreamRunner';
import { IDLE_STREAM_STATE } from './chatStreamUtils';

export type { ChatStreamState, ChatStreamStateInfo };

interface UseChatStreamOptions {
  activeSessionId: string | null;
  activeCartridge: string;
  securityLevel: number;
  updateMessages: (messages: Message[], targetId?: string, opts?: { persist?: boolean; syncList?: boolean }) => void;
  onSessionTitle?: (sessionId: string, title: string) => void;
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

  const startStream = useCallback(async (messagesForRelic: Message[], overrideSessionId?: string) => {
    const targetSessionId = overrideSessionId || activeSessionId || undefined;
    const streamKey = targetSessionId || '__default__';
    const controller = new AbortController();
    const streamEntry = { controller, userAborted: false };
    streamsBySessionRef.current.set(streamKey, streamEntry);
    setGeneratingSessionIds((prev) => { const next = new Set(prev); next.add(streamKey); return next; });
    setSessionStreamState(streamKey, { state: 'processing_prompt' });
    setChatError(null);

    try {
      await runChatStreamSession({
        messagesForRelic,
        targetSessionId,
        streamKey,
        activeCartridge,
        securityLevel,
        streamEntry,
        isActiveStream: () => {
          const cur = streamsBySessionRef.current.get(streamKey);
          return Boolean(cur && cur.controller === controller && !cur.userAborted);
        },
        setSessionStreamState,
        markDoneIfNeeded: (key) => {
          setStreamStatesBySession((prev) => {
            const cur = prev[key]?.state;
            return cur === 'done' || cur === 'error' ? prev : { ...prev, [key]: { state: 'done' } };
          });
        },
        setChatError,
        updateMessages,
        onSessionTitle,
      });
    } finally {
      streamsBySessionRef.current.delete(streamKey);
      setGeneratingSessionIds((prev) => { const next = new Set(prev); next.delete(streamKey); return next; });
    }
  }, [activeSessionId, activeCartridge, securityLevel, updateMessages, onSessionTitle, setSessionStreamState]);

  const stopGeneration = useCallback((sessionId?: string) => {
    const normalizedId = typeof sessionId === 'string' && sessionId ? sessionId : undefined;
    const key = normalizedId || activeSessionId || '__default__';
    const entry = streamsBySessionRef.current.get(key);
    if (entry) {
      entry.userAborted = true;
      entry.controller.abort();
      streamsBySessionRef.current.delete(key);
      setGeneratingSessionIds((prev) => { const next = new Set(prev); next.delete(key); return next; });
      setSessionStreamState(key, IDLE_STREAM_STATE);
    }
  }, [activeSessionId, setSessionStreamState]);

  return { isGenerating, streamState, generatingSessionIds, chatError, setChatError, startStream, stopGeneration };
}
