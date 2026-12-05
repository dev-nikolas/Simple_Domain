/**
 * Simple Domain — Burbuja de Mensaje Modular (RELIC Cyberpunk HUD)
 * Principio de Responsabilidad Única y Composición.
 */

import React, { useMemo, useState } from 'react';
import { Brain } from 'lucide-react';
import { ChatMessage } from '../../types/conversations';
import { MessagePart, ToolEvent } from '../../types/relic';
import { buildApiUrl } from '../../config/endpoints';
import { SandboxFeedbackCard } from './SandboxFeedbackCard';
import { ToolExecutionCard } from './ToolExecutionCard';
import { MessageHeader } from './MessageHeader';
import { sanitizeStreamingMarkdown } from '../../utils/markdownSanitizer';
import { RelicLogo } from '../layout/RelicLogo';
import { ChatErrorAlert, parseChatError } from './ChatErrorAlert';
import { ChatMarkdownRenderer } from './ChatMarkdownRenderer';
import { useUiMode } from '../../context/UiModeContext';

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
    const rawParts: MessagePart[] = Array.isArray(message.parts) ? message.parts : [];
    const rawToolEvents = ((message as unknown as { toolEvents?: ToolEvent[] }).toolEvents) || [];
    const [approvedOverrides, setApprovedOverrides] = useState<Record<string, { status: 'running' | 'done' | 'error'; output?: string; ms?: number }>>({});
    const [showRaw, setShowRaw] = useState(false);
    const hasContent = Boolean((message.content && message.content.trim() !== '') || rawToolEvents.length > 0 || rawParts.length > 0);
    const effectiveShowRaw = !isSimple && showRaw;

    const sandboxVerification = useMemo(() => {
      if (isUser) return null;
      const content = message.content || '';
      const hasVerifiedMarker = content.includes('[VERIFICADO EN SANDBOX]');

      const isSandboxToolName = (name: string) => {
        const n = (name || '').toLowerCase();
        return n.includes('verify') || n.includes('sandbox');
      };

      const normalizeStatus = (status: string | undefined): 'running' | 'done' | 'error' | 'approval_required' | undefined => {
        if (!status) return undefined;
        if (status === 'completed') return 'done';
        if (status === 'done' || status === 'error' || status === 'running' || status === 'approval_required') return status;
        return undefined;
      };

      const readOutcome = (name: string, status: string | undefined, output: unknown): 'passed' | 'failed' | 'pending' | null => {
        if (!isSandboxToolName(name)) return null;
        const st = normalizeStatus(status);
        if (st === 'running' || st === 'approval_required') return 'pending';

        const outStr = typeof output === 'string' ? output : output == null ? '' : JSON.stringify(output);
        const lower = outStr.toLowerCase();
        const hasFailMarker =
          lower.includes('verificación ejecutiva: fallo') ||
          lower.includes('verification failed') ||
          lower.includes('falló') ||
          lower.includes('failed') ||
          lower.includes('exit code: 1') ||
          lower.includes('exitcode":1');
        const hasPassMarker =
          lower.includes('verificación ejecutiva: aprobada') ||
          lower.includes('[verificado en sandbox]') ||
          lower.includes('verification passed') ||
          lower.includes('verified') ||
          lower.includes('aprobada') ||
          lower.includes('exit code: 0') ||
          lower.includes('exitcode":0');

        if (st === 'error' || hasFailMarker) return 'failed';
        if (st === 'done' || hasPassMarker) return 'passed';
        return 'pending';
      };

      const candidates: Array<{ name: string; status?: string; output?: unknown; ms?: number }> = [];

      for (const p of rawParts) {
        if (p.type !== 'tool') continue;
        candidates.push({ name: p.name, status: p.status, output: p.output, ms: p.ms });
      }
      for (const ev of rawToolEvents) {
        const ov = ev.approvalId ? approvedOverrides[ev.approvalId] : undefined;
        candidates.push({
          name: ev.toolName,
          status: ov?.status ?? ev.status,
          output: ov?.output ?? ev.result,
          ms: ov?.ms ?? ev.durationMs,
        });
      }

      let saw = false;
      let anyPending = false;
      let anyFailed = false;
      let detail = '';
      let durationMs: number | undefined;

      for (const c of candidates) {
        const outcome = readOutcome(c.name, c.status, c.output);
        if (!outcome) continue;
        saw = true;
        if (outcome === 'pending') anyPending = true;
        if (outcome === 'failed') anyFailed = true;
        if (outcome === 'passed') {
          // passed marker seen
        }
        if (!detail) {
          const outStr = typeof c.output === 'string' ? c.output : c.output == null ? '' : JSON.stringify(c.output, null, 2);
          detail = outStr;
          durationMs = c.ms;
        }
      }

      if (!saw && !hasVerifiedMarker) return null;
      // El marcador explícito en contenido cuenta como verificación aprobada.

      const status: 'passed' | 'failed' | 'pending' = anyFailed ? 'failed' : anyPending ? 'pending' : 'passed';
      return {
        status,
        detail: detail.trim() || (status === 'passed'
          ? 'Verificación de código confirmada en sandbox.'
          : status === 'failed'
          ? 'La verificación en sandbox reportó un fallo.'
          : 'La verificación en sandbox está en curso.'),
        durationMs,
      };
    }, [isUser, message.content, rawParts, rawToolEvents, approvedOverrides]);

    const handleApproveTool = async (approvalId: string, approved: boolean) => {
      setApprovedOverrides((prev) => ({ ...prev, [approvalId]: { status: 'running' } }));
      try {
        const res = await fetch(buildApiUrl('/v1/tools/approve'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ approvalId, approved }),
        });
        const data = await res.json();
        const resolvedStatus = data.status === 'rejected' || data.status === 'error' ? 'error' : 'done';
        setApprovedOverrides((prev) => ({
          ...prev,
          [approvalId]: {
            status: resolvedStatus,
            output: data.stdout || data.output || data.stderr || (data.status === 'rejected' ? 'Operación rechazada por el usuario.' : '(sin salida)'),
            ms: data.durationMs || 0,
          },
        }));
      } catch (err: any) {
        setApprovedOverrides((prev) => ({
          ...prev,
          [approvalId]: { status: 'error', output: err?.message || 'Error al aprobar comando' },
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
            content={responseContent || message.content || ''}
            isLastAssistantMessage={isLastAssistantMessage}
            isGenerating={isGenerating}
            onRegenerate={onRegenerate}
            assistantName="Asistente"
            showRaw={effectiveShowRaw}
            onToggleRaw={() => setShowRaw((v) => !v)}
            canToggleRaw={Boolean((message.content || '').length > 0)}
          />

          <div className="leading-relaxed font-sans text-[13px] text-gray-200 select-text cursor-text break-words [overflow-wrap:anywhere]">
            {effectiveShowRaw ? (
              <pre className="whitespace-pre-wrap break-words [overflow-wrap:anywhere] text-[12px] leading-relaxed font-mono text-gray-200 bg-black/30 border border-[#232736] p-3 rounded-none overflow-x-auto">
                {message.content || ''}
              </pre>
            ) : !isUser && rawParts.length > 0 ? (
              <div className="space-y-2">
                {(() => {
                  const nodes: React.ReactNode[] = [];
                  let i = 0;
                  while (i < rawParts.length) {
                    const part = rawParts[i];
                    if (part.type === 'tool') {
                      const run: Extract<MessagePart, { type: 'tool' }>[] = [];
                      while (i < rawParts.length && rawParts[i].type === 'tool') {
                        run.push(rawParts[i] as Extract<MessagePart, { type: 'tool' }>);
                        i++;
                      }
                      const renderTool = (t: Extract<MessagePart, { type: 'tool' }>) => {
                        const ov = t.approvalId ? approvedOverrides[t.approvalId] : undefined;
                        return (
                          <ToolExecutionCard
                            key={t.id}
                            toolName={t.name}
                            args={t.input}
                            result={ov?.output ?? t.output}
                            status={ov?.status ?? t.status}
                            durationMs={ov?.ms ?? t.ms}
                            truncated={t.truncated}
                            approvalId={t.approvalId}
                            onApprove={handleApproveTool}
                          />
                        );
                      };
                      if (run.length === 1) {
                        nodes.push(renderTool(run[0]));
                      } else {
                        const anyActiveOrError = run.some((t) => {
                          const st = (t.approvalId && approvedOverrides[t.approvalId]?.status) || t.status;
                          return st === 'running' || st === 'error' || st === 'approval_required';
                        });
                        const anyRunning = run.some((t) => t.status === 'running');
                        nodes.push(
                          <details
                            key={`group-${run[0].id}`}
                            open={anyActiveOrError}
                            className="my-1.5"
                          >
                            <summary className="list-none inline-flex items-center gap-1.5 cursor-pointer text-xs text-gray-400 hover:text-gray-200 select-none py-1">
                              <span>
                                {anyRunning ? `Ejecutando ${run.length} comandos…` : `Ejecutó ${run.length} comandos`}
                              </span>
                              <span className="text-[10px]">⌄</span>
                            </summary>
                            <div className="mt-1 space-y-1.5 pl-2 border-l border-[#232736]">{run.map(renderTool)}</div>
                          </details>
                        );
                      }
                    } else {
                      const nextIsTool = i + 1 < rawParts.length && rawParts[i + 1].type === 'tool';
                      const trimmed = part.text.trim();
                      if (trimmed) {
                        if (nextIsTool && trimmed.length <= 140) {
                          nodes.push(
                            <p key={`txt-${i}`} className="text-[11px] text-gray-400 font-mono">
                              {trimmed}
                            </p>
                          );
                        } else {
                          nodes.push(
                            <ChatMarkdownRenderer
                              key={`txt-${i}`}
                              content={sanitizeStreamingMarkdown(part.text, isStreaming && i === rawParts.length - 1)}
                            />
                          );
                        }
                      }
                      i++;
                    }
                  }
                  return nodes;
                })()}
              </div>
            ) : (
              <>
                {!isUser && rawToolEvents.length > 0 && (
                  <div className="mb-2 space-y-1.5">
                    {rawToolEvents.map((ev, idx) => {
                      const ov = ev.approvalId ? approvedOverrides[ev.approvalId] : undefined;
                      const merged = ov
                        ? { ...ev, status: ov.status, result: ov.output, durationMs: ov.ms }
                        : ev;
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
                {thinkingContent && !showRaw && (
                  <details
                    className="mb-3 border border-red-950/60 border-l-2 border-l-cyber-red bg-[#08090f] rounded-none text-xs font-mono group"
                    open={isOnlyThinking}
                  >
                    <summary className="px-3 py-1.5 cursor-pointer text-gray-400 hover:text-gray-200 flex items-center justify-between select-none">
                      <span className="flex items-center space-x-1.5 text-cyber-red font-semibold text-[11px] tracking-wide">
                        <Brain className="w-3.5 h-3.5 text-cyber-red" />
                        <span>
                          {isOnlyThinking && isGenerating ? 'Procesando razonamiento...' : 'Razonamiento'}
                        </span>
                      </span>
                      <span className="text-[10px] text-gray-500 group-open:rotate-180 transition-transform">▼</span>
                    </summary>
                    <div className="p-3 border-t border-[#232736]/60 text-gray-400 text-[12px] leading-relaxed italic bg-black/40 select-text cursor-text whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
                      {thinkingContent}
                    </div>
                  </details>
                )}

                {isThinking ? (
                  <div className="flex items-center space-x-2 py-2 text-gray-400 text-xs font-mono">
                    <div className="w-2 h-2 rounded-none bg-cyber-red animate-pulse" />
                    <span className="text-cyber-red font-semibold">Generando respuesta...</span>
                  </div>
                ) : parsedError ? (
                  <ChatErrorAlert parsedError={parsedError} />
                ) : sanitizedContent ? (
                  <ChatMarkdownRenderer content={sanitizedContent} />
                ) : isOnlyThinking ? null : (
                  <div className="text-gray-500 text-xs italic">Sin contenido de respuesta.</div>
                )}
              </>
            )}

            {sandboxVerification && (
              <SandboxFeedbackCard
                status={sandboxVerification.status}
                verified={sandboxVerification.status === 'passed'}
                exitCode={sandboxVerification.status === 'failed' ? 1 : 0}
                detail={sandboxVerification.detail}
                executionTimeMs={sandboxVerification.durationMs}
              />
            )}
          </div>
        </div>
      </article>
    );
  }
);

ChatMessageBubble.displayName = 'ChatMessageBubble';
export default ChatMessageBubble;
