/**
 * Simple Domain — Tarjeta Persistente de Error Accionable (Contrato 4 campos)
 */

import React, { useState } from 'react';
import { AlertTriangle, ChevronDown, ChevronUp, Copy, Check } from 'lucide-react';

export interface ActionableErrorPayload {
  code: string;
  title: string;
  explanation: string;
  recoveryAction: {
    type: string;
    label: string;
    payload?: string;
  };
  technicalDetails?: string;
}

interface ActionableErrorCardProps {
  error: ActionableErrorPayload;
  onRecoveryAction?: (action: ActionableErrorPayload['recoveryAction']) => void;
}

export const ActionableErrorCard: React.FC<ActionableErrorCardProps> = ({
  error,
  onRecoveryAction,
}) => {
  const [showTech, setShowTech] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    const report = `[${error.code}] ${error.title}\n${error.explanation}\n\n${error.technicalDetails || ''}`;
    navigator.clipboard?.writeText(report).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    });
  };

  return (
    <div
      role="alert"
      className="bg-[#9e2a3b]/15 border border-[#b83244]/40 rounded-2xl p-4 space-y-3 font-sans text-xs"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-[#e05264] shrink-0 mt-0.5" />
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-semibold text-white text-sm">{error.title}</h3>
              <span className="px-2 py-0.5 rounded-full bg-black/40 border border-white/10 text-[#f28b99] font-mono text-[10px]">
                {error.code}
              </span>
            </div>
            <p className="text-gray-200 leading-relaxed">{error.explanation}</p>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        {error.recoveryAction && error.recoveryAction.type !== 'none' && onRecoveryAction && (
          <button
            type="button"
            onClick={() => onRecoveryAction(error.recoveryAction)}
            className="px-4 py-1.5 rounded-full bg-[#9e2a3b] hover:bg-[#b83244] text-white font-medium text-xs transition-all duration-200 cursor-pointer"
          >
            {error.recoveryAction.label}
          </button>
        )}

        {error.technicalDetails && (
          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#1a1d24] hover:bg-[#222630] border border-white/10 text-gray-200 text-[11px] font-medium transition-colors cursor-pointer"
            >
              {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
              <span>{copied ? 'Copiado' : 'Copiar reporte'}</span>
            </button>
            <button
              type="button"
              onClick={() => setShowTech((p) => !p)}
              className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#1a1d24] hover:bg-[#222630] border border-white/10 text-gray-200 text-[11px] font-medium transition-colors cursor-pointer"
            >
              <span>Detalles técnicos</span>
              {showTech ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
            </button>
          </div>
        )}
      </div>

      {showTech && error.technicalDetails && (
        <pre className="p-3 rounded-xl bg-[#0d0e11] border border-white/10 font-mono text-[10px] text-gray-300 overflow-x-auto whitespace-pre-wrap select-text">
          {error.technicalDetails}
        </pre>
      )}
    </div>
  );
};

export default ActionableErrorCard;
