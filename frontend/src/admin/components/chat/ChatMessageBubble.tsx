/**
 * Simple Domain — Burbuja de Mensaje Modular (RELIC Cyberpunk HUD)
 * Principio de Responsabilidad Única y Composición.
 */

import React, { useMemo, useState } from 'react';
import { Brain } from 'lucide-react';
import { ChatMessage } from '../../../types/conversations';
import { ToolEvent } from '../../../types/relic';
import { buildApiUrl } from '../../../config/endpoints';
import { SandboxFeedbackCard } from './SandboxFeedbackCard';
import { ToolExecutionCard } from './ToolExecutionCard';
import { MessageHeader } from './MessageHeader';
import { sanitizeStreamingMarkdown } from '../../../utils/markdownSanitizer';
import { RelicLogo } from '../layout/RelicLogo';
import { ChatErrorAlert, parseChatError } from './ChatErrorAlert';
import { ChatMarkdownRenderer } from './ChatMarkdownRenderer';

interface ChatMessageBubbleProps {
  message: ChatMessage;
  isGenerating?: boolean;
  isLastAssistantMessage?: boolean;
  onRegenerate?: () => void;
}

export const ChatMessageBubble: React.FC<ChatMessageBubbleProps> = React.memo(
  ({ message, isGenerating = false, isLastAssistantMessage = false, onRegenerate }) => {
    const isUser = message.role === 'user';
    const rawToolEvents = ((message as unknown as { toolEvents?: ToolEvent[] }).toolEvents) || [];
    const [approvedOverrides, setApprovedOverrides] = useState<Record<string, Partial<ToolEvent>>>({});
    const hasContent = Boolean((message.content && message.content.trim() !== '') || rawToolEvents.length > 0);

    const handleApproveTool = async (approvalId: string, approved: boolean) => {
      setApprovedOverrides((prev) => ({ ...prev, [approvalId]: { status: 'running' } }));
      try {
        const res = await fetch(buildApiUrl('/v1/tools/approve'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ approvalId, approved }),
        });
        const data = await res.json();
        setApprovedOverrides((prev) => ({
          ...prev,
          [approvalId]: {
            status: data.status === 'rejected' ? 'error' : (data.status || 'completed'),
            result: data.stdout || data.stderr || (data.status === 'rejected' ? 'Comando rechazado por el usuario.' : '(sin salida)'),
            durationMs: data.durationMs || 0,
          },
        }));
      } catch (err: any) {
        setApprovedOverrides((prev) => ({
          ...prev,
          [approvalId]: { status: 'error', result: err?.message || 'Error al aprobar comando' },
        }));
      }
    };

    const { thinkingContent, responseContent, isOnlyThinking } = useMemo(() => {
      const raw = message.content || '';
      const closeIdx = raw.indexOf('</think>');
      if (closeIdx !== -1) {
        const thinking = raw.slice(0, closeIdx).replace(/^<think>\s*/i, '').trim();
        const resp = raw.slice(closeIdx + 8).trim();
        return { thinkingContent: thinking, responseContent: resp, isOnlyThinking: false };
      }
      if (raw.startsWith('<think>')) {
        return { thinkingContent: raw.slice(7).trim(), responseContent: '', isOnlyThinking: true };
      }
      return { thinkingContent: null, responseContent: raw, isOnlyThinking: false };
    }, [message.content]);

    const isThinking = isGenerating && !hasContent && !thinkingContent;
    const isStreaming = isGenerating && (hasContent || Boolean(thinkingContent));

    const sanitizedContent = useMemo(
      () => sanitizeStreamingMarkdown(responseContent, isStreaming),
      [responseContent, isStreaming]
    );

    const hasSandboxVerification = !isUser && message.content.includes('[VERIFICADO EN SANDBOX]');
    const parsedError = useMemo(
      () => (!isUser ? parseChatError(message.content || '') : null),
      [isUser, message.content]
    );

    return (
      <article
        aria-live={isGenerating ? 'polite' : 'off'}
        className={`flex items-start space-x-2.5 sm:space-x-3 font-mono text-xs transition-opacity duration-200 ${
          isUser ? 'justify-end' : 'justify-start'
        }`}
      >
        {!isUser && (
          <div
            className={`w-8 h-8 rounded-none cut-corner-xs bg-[#0b0d14] border flex items-center justify-center shrink-0 transition-all ${
              isGenerating ? 'border-cyber-red shadow-cyber-red-sm' : 'border-cyber-red/60'
            }`}
          >
            <RelicLogo size={18} color="#ff1f3d" />
          </div>
        )}

        <div
          className={`max-w-3xl w-full rounded-none transition-all relative overflow-hidden border-l-2 border-l-cyber-red ${
            isUser
              ? 'bg-[#121420] border border-[#232736] border-l-2 border-l-cyber-red text-white shadow-lg shadow-red-950/20 ml-6 sm:ml-8 p-3 sm:p-4'
              : 'bg-[#0b0d14]/95 border border-[#232736] border-l-2 border-l-cyber-red text-gray-200 backdrop-blur-xl shadow-xl shadow-black/70 mr-6 sm:mr-8 p-3 sm:p-4'
          }`}
        >
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-0 right-0 w-2 h-2 border-t border-r border-cyber-red/70"
          />

          <MessageHeader
            isUser={isUser}
            content={responseContent || message.content}
            isLastAssistantMessage={isLastAssistantMessage}
            isGenerating={isGenerating}
            onRegenerate={onRegenerate}
          />

          <div className="leading-relaxed font-sans text-[13px] text-gray-200 select-text cursor-text">
            {!isUser && rawToolEvents.length > 0 && (
              <div className="mb-2 space-y-1.5">
                {rawToolEvents.map((ev, idx) => {
                  const ov = ev.approvalId ? approvedOverrides[ev.approvalId] : undefined;
                  const merged = ov ? { ...ev, ...ov } : ev;
                  return (
                    <ToolExecutionCard
                      key={`${ev.toolName}-${ev.approvalId || idx}`}
                      toolName={merged.toolName}
                      args={merged.args}
                      result={merged.result}
                      status={merged.status}
                      durationMs={merged.durationMs}
                      approvalId={merged.approvalId}
                      onApprove={handleApproveTool}
                    />
                  );
                })}
              </div>
            )}
            {thinkingContent && (
              <details
                className="mb-3 border border-red-950/60 border-l-2 border-l-cyber-red bg-[#08090f] rounded-none text-xs font-mono group"
                open={isOnlyThinking}
              >
                <summary className="px-3 py-1.5 cursor-pointer text-gray-400 hover:text-gray-200 flex items-center justify-between select-none">
                  <span className="flex items-center space-x-1.5 text-cyber-red font-bold text-[11px] uppercase tracking-wider">
                    <Brain className="w-3.5 h-3.5 text-cyber-red" />
                    <span>
                      {isOnlyThinking && isGenerating ? '/// PROCESANDO_RAZONAMIENTO...' : '/// TRAZA_DE_RAZONAMIENTO'}
                    </span>
                  </span>
                  <span className="text-[10px] text-gray-500 group-open:rotate-180 transition-transform">▼</span>
                </summary>
                <div className="p-3 border-t border-[#232736]/60 text-gray-400 text-[12px] leading-relaxed italic bg-black/40 select-text cursor-text whitespace-pre-wrap">
                  {thinkingContent}
                </div>
              </details>
            )}

            {isThinking ? (
              <div className="flex items-center space-x-2 py-2 text-gray-400 text-xs font-mono uppercase tracking-wider">
                <div className="w-2 h-2 rounded-none bg-cyber-red animate-pulse" />
                <span className="text-cyber-red font-bold">/// EJECUTANDO_INFERENCIA...</span>
              </div>
            ) : parsedError ? (
              <ChatErrorAlert parsedError={parsedError} />
            ) : sanitizedContent ? (
              <ChatMarkdownRenderer content={sanitizedContent} />
            ) : isOnlyThinking ? null : (
              <div className="text-gray-500 text-xs italic">Sin contenido de respuesta.</div>
            )}

            {hasSandboxVerification && (
              <SandboxFeedbackCard verified={true} exitCode={0} stdout="Verificación de código confirmada en sandbox de RELIC." />
            )}
          </div>
        </div>
      </article>
    );
  }
);

ChatMessageBubble.displayName = 'ChatMessageBubble';
export default ChatMessageBubble;
