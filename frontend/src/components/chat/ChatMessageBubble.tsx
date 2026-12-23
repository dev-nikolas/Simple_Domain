import React, { useMemo, useState } from 'react';
import { Brain } from 'lucide-react';
import { ChatMessage } from '../../types/conversations';
import { MessagePart, ToolEvent } from '../../types/relic';
import { SandboxFeedbackCard } from './SandboxFeedbackCard';
import { MessageHeader } from './MessageHeader';
import { sanitizeStreamingMarkdown } from '../../utils/markdownSanitizer';
import { ChatErrorAlert, parseChatError, buildChatErrorFromInfo } from './ChatErrorAlert';
import { ChatMarkdownRenderer } from './ChatMarkdownRenderer';
import { AssistantMessageParts } from './AssistantMessageParts';
import { ToolExecutionCard } from './ToolExecutionCard';
import { useToolApproval } from './useToolApproval';
import { deriveSandboxVerification, extractThinking } from './chatMessageBubbleUtils';
import { useUiMode } from '../../context/UiModeContext';

const EMPTY_TOOL_EVENTS: ToolEvent[] = [];
const EMPTY_PARTS: MessagePart[] = [];

interface ChatMessageBubbleProps {
  message: ChatMessage;
  isGenerating?: boolean;
  isLastAssistantMessage?: boolean;
  onRegenerate?: () => void;
}

export const ChatMessageBubble: React.FC<ChatMessageBubbleProps> = React.memo(
  ({ message, isGenerating = false, isLastAssistantMessage = false, onRegenerate }) => {
    const isUser = message.role === 'user';
    const { isSimple } = useUiMode();
    const rawParts: MessagePart[] = Array.isArray(message.parts) ? message.parts : EMPTY_PARTS;
    const rawToolEvents: ToolEvent[] = Array.isArray(message.toolEvents) ? message.toolEvents : EMPTY_TOOL_EVENTS;
    const { approvedOverrides, handleApproveTool } = useToolApproval();
    const [showRaw, setShowRaw] = useState(false);
    const hasContent = Boolean((message.content && message.content.trim() !== '') || rawToolEvents.length > 0 || rawParts.length > 0 || message.errorInfo);
    const effectiveShowRaw = !isSimple && showRaw;
    const sandboxVerification = useMemo(
      () => deriveSandboxVerification(message as any, isUser, rawParts, rawToolEvents, approvedOverrides),
      [isUser, message, rawParts, rawToolEvents, approvedOverrides],
    );
    const { thinkingContent, isOnlyThinking } = useMemo(() => extractThinking(message.content || ''), [message.content]);
    const isStreaming = isGenerating && isLastAssistantMessage && !isUser;
    const sanitizedContent = useMemo(
      () => sanitizeStreamingMarkdown(message.content || '', isStreaming),
      [message.content, isStreaming],
    );
    const parsedError = useMemo(() => {
      if (isUser) return null;
      if (message.errorInfo) return buildChatErrorFromInfo(message.errorInfo);
      return parseChatError(message.content || '');
    }, [isUser, message.errorInfo, message.content]);
    const hasVisibleContent = Boolean(sanitizedContent?.trim()) || rawParts.length > 0 || rawToolEvents.length > 0 || Boolean(parsedError);
    const isThinking = isStreaming && (isOnlyThinking || !hasVisibleContent);

    return (
      <article
        data-testid={isUser ? 'chat-message-user' : 'chat-message-assistant'}
        className={`w-full flex ${isUser ? 'justify-end' : 'justify-start'} group`}
        aria-live={isStreaming ? 'polite' : 'off'}
      >
        {!isUser && (
          <div className="w-8 h-8 mr-3 mt-1 shrink-0 rounded-control border border-relic-border bg-relic-surface-2 flex items-center justify-center" aria-hidden="true">
            <img src="/relic_mark.svg" alt="" className="w-4 h-4 object-contain" />
          </div>
        )}
        <div className={`relative min-w-0 text-sm leading-[1.7] ${isUser ? 'max-w-[85%] sm:max-w-[75%] rounded-card glass-surface-1 border border-relic-border text-relic-text px-4 py-3 shadow-sm' : 'flex-1 bg-transparent text-relic-text pr-1'}`}>
          <MessageHeader isUser={isUser} content={message.content} isLastAssistantMessage={isLastAssistantMessage} isGenerating={isGenerating} onRegenerate={onRegenerate} showRaw={effectiveShowRaw} onToggleRaw={() => setShowRaw((v) => !v)} canToggleRaw={hasContent && !isUser} />

          {isUser ? (
            <p className="whitespace-pre-wrap break-words">{message.content}</p>
          ) : effectiveShowRaw ? (
            <pre className="whitespace-pre-wrap break-words font-mono text-xs leading-relaxed text-relic-text glass-bg border border-relic-border rounded-control p-3 overflow-x-auto">{message.content || ''}</pre>
          ) : (
            <>
              {rawParts.length > 0 ? (
                <div className="space-y-2.5">
                  <AssistantMessageParts rawParts={rawParts} isStreaming={isStreaming} approvedOverrides={approvedOverrides} onApprove={handleApproveTool} />
                </div>
              ) : (
                <>
                  {rawToolEvents.length > 0 && (
                    <div className="mb-2.5 space-y-1.5">
                      {rawToolEvents.map((ev, idx) => {
                        const ov = ev.approvalId ? approvedOverrides[ev.approvalId] : undefined;
                        const merged = ov ? { ...ev, status: ov.status as any, result: ov.output, durationMs: ov.ms } : ev;
                        return (
                          <ToolExecutionCard key={`${ev.toolName}-${ev.approvalId || idx}`} toolName={merged.toolName} args={merged.args}
                            result={merged.result} status={merged.status as any} durationMs={merged.durationMs}
                            truncated={(merged as any).truncated} approvalId={merged.approvalId} onApprove={handleApproveTool} />
                        );
                      })}
                    </div>
                  )}

                  {thinkingContent && !showRaw && (
                    <details className="mb-3 rounded-card border border-relic-border glass-surface-1 text-xs font-sans group overflow-hidden" open={isOnlyThinking}>
                      <summary className="px-4 py-2 cursor-pointer text-relic-muted hover:text-relic-text flex items-center justify-between select-none">
                        <span className="flex items-center gap-2 text-relic-text font-medium">
                          <Brain className="w-3.5 h-3.5 text-relic-muted" />
                          <span>{isOnlyThinking && isGenerating ? 'Razonando…' : 'Razonamiento'}</span>
                        </span>
                        <span className="text-xs text-relic-muted group-open:rotate-180 transition-transform">▼</span>
                      </summary>
                      <div className="px-4 py-3 border-t border-relic-border text-relic-muted text-xs leading-relaxed glass-surface-1 select-text cursor-text whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
                        {thinkingContent}
                      </div>
                    </details>
                  )}

                  {isThinking ? (
                    <div className="flex items-center gap-2 py-2 text-relic-muted text-xs font-sans">
                      <span className="w-2 h-2 rounded-full bg-relic-accent animate-pulse" />
                      <span>Generando respuesta…</span>
                    </div>
                  ) : parsedError ? null : sanitizedContent ? (
                    <ChatMarkdownRenderer content={sanitizedContent} />
                  ) : isOnlyThinking ? null : (
                    <div className="text-relic-muted text-xs italic">No se recibió respuesta. Intenta de nuevo.</div>
                  )}
                </>
              )}

              {parsedError && <div className="mt-2.5"><ChatErrorAlert parsedError={parsedError} /></div>}
            </>
          )}

          {sandboxVerification.status && (
            <SandboxFeedbackCard
              status={sandboxVerification.status}
              verified={sandboxVerification.status === 'passed'}
              exitCode={sandboxVerification.status === 'failed' ? 1 : 0}
              detail={sandboxVerification.detail ?? undefined}
              executionTimeMs={sandboxVerification.durationMs}
            />
          )}
        </div>
      </article>
    );
  }
);

ChatMessageBubble.displayName = 'ChatMessageBubble';
export default ChatMessageBubble;
