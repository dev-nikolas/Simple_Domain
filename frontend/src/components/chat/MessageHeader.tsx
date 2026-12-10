/**
 * Simple Domain — Cabecera de Mensaje
 * Muestra rol (usuario/asistente) y acciones discretas (copiar, raw, regenerar).
 */

import React, { useState } from 'react';
import { User, Copy, Check, RotateCcw, FileText } from 'lucide-react';
import { useUiMode } from '../../context/UiModeContext';

interface MessageHeaderProps {
  isUser: boolean;
  content: string;
  isLastAssistantMessage?: boolean;
  isGenerating?: boolean;
  onRegenerate?: () => void;
  assistantName?: string;
  showRaw?: boolean;
  onToggleRaw?: () => void;
  canToggleRaw?: boolean;
}

export const MessageHeader: React.FC<MessageHeaderProps> = ({
  isUser,
  content,
  isLastAssistantMessage = false,
  isGenerating = false,
  onRegenerate,
  assistantName = 'Asistente',
  showRaw = false,
  onToggleRaw,
  canToggleRaw = false,
}) => {
  const [copied, setCopied] = useState<boolean>(false);
  const { isSimple } = useUiMode();
  const showRawToggle = !isSimple && canToggleRaw && Boolean(onToggleRaw);

  const handleCopy = async () => {
    if (!content) return;
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback
    }
  };

  return (
    <div className="relative flex items-center justify-between text-xs text-gray-400 border-b border-white/10 pb-2 mb-2.5 select-none gap-2 font-sans min-w-0 overflow-hidden">
      <div className="flex items-center gap-2 min-w-0 overflow-hidden">
        {isUser ? (
          <>
            <span className="w-5 h-5 rounded-full bg-accent-muted/20 border border-accent/35 flex items-center justify-center shrink-0">
              <User className="w-3 h-3 text-danger-soft" />
            </span>
            <span className="font-medium text-gray-200 truncate">Tú</span>
          </>
        ) : (
          <span className="font-medium text-gray-100 truncate">{assistantName}</span>
        )}
      </div>

      <div className="relative z-10 flex items-center gap-1 text-gray-400 shrink-0 pl-1 bg-surface rounded-md">
        {showRawToggle && onToggleRaw && (
          <button
            type="button"
            onClick={onToggleRaw}
            className={`flex items-center justify-center gap-1 px-2.5 py-1 min-h-[44px] min-w-[44px] sm:min-h-[28px] sm:min-w-0 rounded-full transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface ${
              showRaw
                ? 'bg-accent-muted/20 text-danger-soft'
                : 'hover:bg-white/5 hover:text-gray-100'
            }`}
            title={showRaw ? 'Ver renderizado' : 'Ver texto crudo'}
            aria-label={showRaw ? 'Ver renderizado' : 'Ver texto crudo'}
            aria-pressed={showRaw}
          >
            <FileText className="w-3.5 h-3.5 shrink-0" />
            <span className="text-[11px] font-medium hidden sm:inline">{showRaw ? 'Render' : 'Raw'}</span>
          </button>
        )}

        <button
          type="button"
          onClick={handleCopy}
          className={`flex items-center justify-center gap-1 px-2.5 py-1 min-h-[44px] min-w-[44px] sm:min-h-[28px] sm:min-w-0 rounded-full transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface ${
            copied
              ? 'bg-accent-muted/20 text-danger-soft'
              : 'hover:bg-white/5 hover:text-gray-100'
          }`}
          title="Copiar texto completo"
          aria-label={copied ? 'Texto copiado' : 'Copiar texto completo'}
        >
          {copied ? (
            <>
              <Check className="w-3.5 h-3.5 shrink-0" />
              <span className="text-[11px] font-medium">Copiado</span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5 shrink-0" />
              <span className="text-[11px] font-medium hidden sm:inline">Copiar</span>
            </>
          )}
        </button>

        {isLastAssistantMessage && !isGenerating && onRegenerate && (
          <button
            type="button"
            onClick={onRegenerate}
            className="flex items-center justify-center gap-1 px-2.5 py-1 min-h-[44px] min-w-[44px] sm:min-h-[28px] sm:min-w-0 rounded-full hover:bg-white/5 hover:text-gray-100 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
            title="Regenerar respuesta"
            aria-label="Regenerar respuesta"
          >
            <RotateCcw className="w-3.5 h-3.5 shrink-0" />
            <span className="text-[11px] font-medium hidden sm:inline">Reintentar</span>
          </button>
        )}
      </div>
    </div>
  );
};

export default MessageHeader;
