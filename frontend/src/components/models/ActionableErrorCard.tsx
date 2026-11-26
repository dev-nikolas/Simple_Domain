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
      className="bg-red-950/35 border border-cyber-red/60 rounded-xl p-4 space-y-3 font-mono text-xs"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-cyber-red shrink-0 mt-0.5" />
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-bold text-white text-sm">{error.title}</h3>
              <span className="px-1.5 py-0.5 rounded bg-black/50 text-cyber-red text-[10px]">
                {error.code}
              </span>
            </div>
            <p className="text-gray-200 leading-relaxed font-sans">{error.explanation}</p>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        {error.recoveryAction && error.recoveryAction.type !== 'none' && onRecoveryAction && (
          <button
            type="button"
            onClick={() => onRecoveryAction(error.recoveryAction)}
            className="px-3.5 py-1.5 rounded-lg bg-cyber-red hover:bg-cyber-red-bright text-white font-bold text-xs transition-colors cursor-pointer"
          >
            {error.recoveryAction.label}
          </button>
        )}

        {error.technicalDetails && (
          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-black/40 hover:bg-black/60 text-gray-300 text-[11px] cursor-pointer"
            >
              {copied ? <Check className="w-3 h-3 text-cyber-red" /> : <Copy className="w-3 h-3" />}
              <span>{copied ? 'Copiado' : 'Copiar reporte'}</span>
            </button>
            <button
              type="button"
              onClick={() => setShowTech((p) => !p)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-black/40 hover:bg-black/60 text-gray-300 text-[11px] cursor-pointer"
            >
              <span>Detalles técnicos</span>
              {showTech ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
            </button>
          </div>
        )}
      </div>

      {showTech && error.technicalDetails && (
        <pre className="p-2.5 rounded-lg bg-[#07080d] border border-[#232736] text-[10px] text-gray-300 overflow-x-auto whitespace-pre-wrap select-text">
          {error.technicalDetails}
        </pre>
      )}
    </div>
  );
};

export default ActionableErrorCard;
