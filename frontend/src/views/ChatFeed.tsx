/**
 * Simple Domain — Contenedor ChatFeed
 * Principio de Responsabilidad Única (SRP): Renderizado de la lista de mensajes y auto-scroll.
 */

import React, { useRef, useState, useCallback, useEffect } from 'react';
import { ArrowDown } from 'lucide-react';
import { ChatMessage } from '../types/conversations';
import { ChatStreamStateInfo } from '../types/relic';
import { ChatMessageBubble } from '../components/chat/ChatMessageBubble';
import { ActiveProcessBar } from '../components/chat/ActiveProcessBar';
import { ArtifactSourceProvider } from '../components/artifacts/ArtifactContext';

interface ChatFeedProps {
  messages: ChatMessage[];
  isGenerating: boolean;
  streamState?: ChatStreamStateInfo;
  onRegenerate?: () => void;
}

export const ChatFeed: React.FC<ChatFeedProps> = ({
  messages,
  isGenerating,
  streamState,
  onRegenerate,
}) => {
  const chatScrollRef = useRef<HTMLDivElement>(null);
  const [isAtBottom, setIsAtBottom] = useState<boolean>(true);

  const lastAssistantIndex = messages.map((m) => m.role).lastIndexOf('assistant');

  const handleScroll = useCallback(() => {
    const el = chatScrollRef.current;
    if (!el) return;
    const distanceToBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    setIsAtBottom(distanceToBottom <= 120);
  }, []);

  const scrollToBottom = useCallback((smooth = true) => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTo({
        top: chatScrollRef.current.scrollHeight,
        behavior: smooth ? 'smooth' : 'auto',
      });
      setIsAtBottom(true);
    }
  }, []);

  useEffect(() => {
    if (isAtBottom && chatScrollRef.current) {
      chatScrollRef.current.scrollTo({
        top: chatScrollRef.current.scrollHeight,
        behavior: isGenerating ? 'auto' : 'smooth',
      });
    }
  }, [messages, isGenerating, isAtBottom]);

  return (
    <div className="flex-1 flex flex-col min-h-0 min-w-0 max-w-full overflow-x-hidden relative bg-transparent font-sans">
      {/* Scrim de legibilidad: deja ver el fondo 3D sin sacrificar contraste del texto */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0"
        style={{
          background:
            'linear-gradient(to bottom, color-mix(in srgb, var(--bg) 62%, transparent) 0%, color-mix(in srgb, var(--bg) 30%, transparent) 42%, color-mix(in srgb, var(--bg) 52%, transparent) 100%)',
        }}
      />
      <div className="relative z-10">
        <ActiveProcessBar streamState={streamState} isGenerating={isGenerating} />
      </div>
      <div
        ref={chatScrollRef}
        onScroll={handleScroll}
        className="relative z-10 flex-1 overflow-y-auto overflow-x-hidden px-3 sm:px-6 py-3 sm:py-4 space-y-4"
      >
        <div className="max-w-4xl w-full min-w-0 mx-auto space-y-4">
          {messages.map((msg, idx) => {
            const sourceKey = msg.id || `msg-${idx}`;
            const isRecent = idx >= messages.length - 12;
            return (
              <div key={sourceKey} className={isRecent ? undefined : 'chat-message-deferred'}>
                <ArtifactSourceProvider value={sourceKey}>
                  <ChatMessageBubble
                    message={msg}
                    isGenerating={isGenerating && idx === messages.length - 1}
                    isLastAssistantMessage={idx === lastAssistantIndex}
                    onRegenerate={onRegenerate}
                  />
                </ArtifactSourceProvider>
              </div>
            );
          })}
          {isGenerating && messages[messages.length - 1]?.role === 'user' && (
            <div className="w-full flex justify-start" aria-live="polite">
              <div className="w-8 h-8 mr-3 mt-1 shrink-0 rounded-control border border-relic-border bg-relic-surface-2 flex items-center justify-center" aria-hidden="true">
                <img src="/relic_mark.svg" alt="" className="w-4 h-4 object-contain" />
              </div>
              <div className="flex-1 bg-transparent text-relic-text pr-1">
                <div className="flex items-center gap-2 py-2 text-relic-muted text-xs font-sans">
                  <span className="w-2 h-2 rounded-full bg-relic-accent animate-pulse" />
                  <span>Generando respuesta…</span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {!isAtBottom && messages.length > 0 && (
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-30 pointer-events-auto">
          <button
            type="button"
            onClick={() => scrollToBottom(true)}
            className="flex items-center gap-1.5 px-4 py-2 sm:py-1.5 min-h-[44px] sm:min-h-[36px] bg-relic-surface-1/95 hover:bg-relic-surface-hover border border-relic-border text-relic-text rounded-control text-xs font-medium shadow-xl shadow-black/50 backdrop-blur-md transition-all cursor-pointer"
            title="Ir al final del chat"
          >
            <ArrowDown className="w-3.5 h-3.5 shrink-0" />
            <span>Ir al final</span>
          </button>
        </div>
      )}
    </div>
  );
};

export default ChatFeed;
