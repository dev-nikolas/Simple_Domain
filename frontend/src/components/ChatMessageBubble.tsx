/**
 * Simple Domain — Burbuja de Mensaje Modular (RELIC Cyberpunk HUD)
 * Principio de Responsabilidad Única y Composición.
 */

import React, { useMemo, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import 'katex/dist/katex.min.css';
import { AlertTriangle, Brain, Lock, ShieldAlert, WifiOff } from 'lucide-react';
import { ChatMessage } from '../types/conversations';
import { ToolEvent } from '../types/relic';
import { buildApiUrl } from '../config/endpoints';
import { CodeBlock } from './CodeBlock';
import { SandboxFeedbackCard } from './SandboxFeedbackCard';
import { ToolExecutionCard } from './ToolExecutionCard';
import { MessageHeader } from './MessageHeader';
import { sanitizeStreamingMarkdown } from '../utils/markdownSanitizer';
import { RelicLogo } from './RelicLogo';

interface ParsedChatError {
  hudCode: string;
  badge: string;
  title: string;
  detail: string;
  actionHint: string;
  tone: 'amber' | 'red' | 'orange' | 'crimson';
  kind: '403' | '401' | '503' | 'GENERIC';
}

function parseChatError(content: string): ParsedChatError | null {
  const trimmed = content.trim();
  const tagged = trimmed.match(/^\[RELIC_ERROR:(403|401|503|GENERIC)\]\s*(.*)$/s);
  if (tagged) {
    const kind = tagged[1] as ParsedChatError['kind'];
    const detail = tagged[2].trim();
    if (kind === '403') {
      return {
        hudCode: 'ERR_HUD_403 // SUBSCRIPTION_LOCK',
        badge: '403 // CUENTA INACTIVA',
        title: 'ACCESO RESTRINGIDO — PLAN CLOUD REQUERIDO',
        detail,
        actionHint: 'PROTOCOLO: Activa un plan Cloud Pro/Enterprise en /plans o usa un modelo local .relic.',
        tone: 'amber',
        kind,
      };
    }
    if (kind === '401') {
      return {
        hudCode: 'ERR_HUD_401 // AUTH_TOKEN_EXPIRED',
        badge: '401 // SESIÓN EXPIRADA',
        title: 'CREDENCIALES INVÁLIDAS O TOKEN EXPIRADO',
        detail,
        actionHint: 'PROTOCOLO: Cierra sesión y vuelve a autenticarte en el Control Plane.',
        tone: 'orange',
        kind,
      };
    }
    if (kind === '503') {
      return {
        hudCode: 'ERR_HUD_503 // ENGINE_LINK_DOWN',
        badge: '503 // MOTOR DESCONECTADO',
        title: 'ENLACE CON MOTOR C99 RELIC INTERRUMPIDO',
        detail,
        actionHint: 'PROTOCOLO: Verifica que relic_cli (:8080) o el Gateway (:3000) estén en ejecución.',
        tone: 'red',
        kind,
      };
    }
    return {
      hudCode: 'ERR_HUD_500 // INFERENCE_FAULT',
      badge: 'SYS_ERR // FALLO DE INFERENCIA',
      title: 'ANOMALÍA EN PIPELINE DE INFERENCIA RELIC',
      detail,
      actionHint: 'PROTOCOLO: Reintenta la consulta o verifica el estado del modelo .relic cargado.',
      tone: 'crimson',
      kind: 'GENERIC',
    };
  }
  if (trimmed.startsWith('[!] Error de RELIC:')) {
    const detail = trimmed.replace(/^\[!\]\s*Error de RELIC:\s*/i, '').trim();
    return {
      hudCode: 'ERR_HUD_500 // INFERENCE_FAULT',
      badge: 'SYS_ERR // FALLO DE INFERENCIA',
      title: 'ANOMALÍA EN PIPELINE DE INFERENCIA RELIC',
      detail,
      actionHint: 'PROTOCOLO: Reintenta la consulta o verifica el estado del modelo .relic cargado.',
      tone: 'crimson',
      kind: 'GENERIC',
    };
  }
  return null;
}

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
              isGenerating
                ? 'border-cyber-red shadow-cyber-red-sm'
                : 'border-cyber-red/60'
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
          {/* Corner HUD accent */}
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
                      {isOnlyThinking && isGenerating
                        ? '/// PROCESANDO_RAZONAMIENTO...'
                        : '/// TRAZA_DE_RAZONAMIENTO'}
                    </span>
                  </span>
                  <span className="text-[10px] text-gray-500 group-open:rotate-180 transition-transform">
                    ▼
                  </span>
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
              <div
                role="alert"
                data-error-kind={parsedError.kind}
                className={`rounded-none cut-corner-sm border border-l-4 p-3.5 text-xs font-mono relative ${
                  parsedError.kind === '403'
                    ? 'bg-amber-950/25 border-amber-500/40 border-l-amber-400 text-amber-100'
                    : parsedError.kind === '401'
                    ? 'bg-orange-950/25 border-orange-500/40 border-l-orange-400 text-orange-100'
                    : parsedError.kind === '503'
                    ? 'bg-red-950/30 border-cyber-red/50 border-l-cyber-red text-red-100'
                    : 'bg-[#160910] border-rose-500/40 border-l-rose-500 text-rose-100'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 mb-2 border-b border-white/10">
                  <div className="flex items-center gap-2">
                    {parsedError.kind === '403' && <Lock className="w-4 h-4 text-amber-400 shrink-0" />}
                    {parsedError.kind === '401' && <ShieldAlert className="w-4 h-4 text-orange-400 shrink-0" />}
                    {parsedError.kind === '503' && <WifiOff className="w-4 h-4 text-cyber-red shrink-0" />}
                    {parsedError.kind === 'GENERIC' && <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />}
                    <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-cyber-red">
                      /// {parsedError.hudCode}
                    </span>
                  </div>
                  <span className="px-2 py-0.5 rounded-none text-[10px] font-mono font-bold uppercase tracking-wider bg-black/50 border border-white/15">
                    [{parsedError.badge}]
                  </span>
                </div>

                <div className="font-tech font-bold uppercase tracking-wider text-sm mb-1 text-white">
                  {parsedError.title}
                </div>
                <p className="text-[12px] font-sans leading-relaxed text-gray-200 mb-2">
                  {parsedError.detail}
                </p>
                <div className="text-[10px] font-mono text-gray-400 border-t border-white/10 pt-1.5">
                  /// {parsedError.actionHint}
                </div>
              </div>
            ) : sanitizedContent ? (
              <ReactMarkdown
                remarkPlugins={[remarkGfm, remarkMath]}
                rehypePlugins={[[rehypeKatex, { strict: false, throwOnError: false }]]}
                components={{
                  code({ node, inline, className, children, ...props }: any) {
                    const match = /language-(\w+)/.exec(className || '');
                    const codeString = String(children).replace(/\n$/, '');

                    return !inline && match ? (
                      <CodeBlock language={match[1]} codeString={codeString} props={props} />
                    ) : (
                      <code className="bg-white/10 text-red-300 px-1.5 py-0.5 rounded-none text-[11px] font-mono border border-white/10" {...props}>
                        {children}
                      </code>
                    );
                  },
                  a({ href, children, ...props }) {
                    return (
                      <a href={href} target="_blank" rel="noopener noreferrer" className="text-red-400 underline hover:text-red-300 font-medium break-all" {...props}>
                        {children}
                      </a>
                    );
                  },
                  table({ children }) {
                    return (
                      <div className="overflow-x-auto my-3 border border-[#232736] rounded-none">
                        <table className="min-w-full divide-y divide-[#232736] text-left text-xs font-mono">{children}</table>
                      </div>
                    );
                  },
                  th({ children }) {
                    return <th className="bg-[#12131d] px-3 py-2 font-bold text-cyber-red uppercase tracking-wider text-[10px] border-b border-[#232736]">{children}</th>;
                  },
                  td({ children }) {
                    return <td className="px-3 py-2 border-b border-[#232736]/40 text-gray-300 text-[11px]">{children}</td>;
                  },
                  blockquote({ children }) {
                    return <blockquote className="border-l-2 border-cyber-red/70 pl-3 my-2 text-gray-400 italic text-[12px] bg-red-950/20 py-1 rounded-none">{children}</blockquote>;
                  },
                  p({ children }) {
                    return <p className="mb-2.5 last:mb-0">{children}</p>;
                  },
                }}
              >
                {sanitizedContent}
              </ReactMarkdown>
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
