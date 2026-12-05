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
    <div className="flex items-center justify-between text-[10px] text-gray-400 border-b border-[#232736]/60 pb-2 mb-2 select-none gap-2">
      <div className="flex items-center gap-2 min-w-0">
        {isUser ? (
          <>
            <User className="w-3.5 h-3.5 text-cyber-red shrink-0" />
            <span className="font-semibold text-gray-300 tracking-wide truncate">Tú</span>
          </>
        ) : (
          <span className="font-semibold text-gray-200 tracking-wide truncate">{assistantName}</span>
        )}
      </div>

      <div className="flex items-center gap-1.5 text-gray-400 shrink-0">
        {showRawToggle && onToggleRaw && (
          <button
            onClick={onToggleRaw}
            className={`flex items-center gap-1 p-1 transition-colors cursor-pointer rounded ${showRaw ? 'text-cyber-red' : 'hover:text-cyber-red'}`}
            title={showRaw ? 'Ver renderizado' : 'Ver texto crudo'}
            aria-pressed={showRaw}
          >
            <FileText className="w-3 h-3" />
            <span className="text-[10px] hidden sm:inline">{showRaw ? 'Render' : 'Raw'}</span>
          </button>
        )}

        <button
          onClick={handleCopy}
          className="flex items-center gap-1 p-1 hover:text-cyber-red transition-colors cursor-pointer rounded"
          title="Copiar texto completo"
        >
          {copied ? (
            <>
              <Check className="w-3 h-3 text-cyber-red" />
              <span className="text-[10px] text-cyber-red font-semibold">Copiado</span>
            </>
          ) : (
            <>
              <Copy className="w-3 h-3" />
              <span className="text-[10px] hidden sm:inline">Copiar</span>
            </>
          )}
        </button>

        {isLastAssistantMessage && !isGenerating && onRegenerate && (
          <button
            onClick={onRegenerate}
            className="flex items-center gap-1 p-1 hover:text-cyber-red transition-colors cursor-pointer rounded"
            title="Regenerar respuesta"
          >
            <RotateCcw className="w-3 h-3" />
            <span className="text-[10px] hidden sm:inline">Reintentar</span>
          </button>
        )}
      </div>
    </div>
  );
};

export default MessageHeader;
