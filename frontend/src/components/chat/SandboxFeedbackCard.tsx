/**
 * Tarjeta de confianza de verificación en sandbox.
 * Muestra estado claro (Pasó / Falló / Pendiente) con detalle desplegable.
 */

import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Loader2, ShieldAlert, ShieldCheck, Terminal } from 'lucide-react';

type SandboxStatus = 'passed' | 'failed' | 'pending';

interface SandboxFeedbackProps {
  verified?: boolean;
  exitCode?: number;
  stdout?: string;
  stderr?: string;
  executionTimeMs?: number;
  onReverify?: () => void;
  /** Estado explícito de verificación. Si se omite, se deriva de verified/exitCode. */
  status?: SandboxStatus;
  /** Detalle desplegable (salida/log). */
  detail?: string;
}

function resolveStatus(props: Pick<SandboxFeedbackProps, 'status' | 'verified' | 'exitCode'>): SandboxStatus {
  if (props.status) return props.status;
  if (props.verified === false) return 'failed';
  if (typeof props.exitCode === 'number' && props.exitCode !== 0) return 'failed';
  if (props.verified === true) return 'passed';
  return 'pending';
}

const STATUS_META: Record<SandboxStatus, { label: string; tone: string; border: string; icon: React.ReactNode; badge: string }> = {
  passed: {
    label: 'Pasó',
    tone: 'text-emerald-300',
    border: 'bg-[#14161c] border-emerald-500/35 text-gray-200',
    icon: <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />,
    badge: 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300',
  },
  failed: {
    label: 'Falló',
    tone: 'text-[#f08c98]',
    border: 'bg-[#1a1114] border-[#b83244]/50 text-red-100',
    icon: <ShieldAlert className="w-4 h-4 text-[#e06c7a] shrink-0" />,
    badge: 'bg-[#9e2a3b]/20 border-[#b83244]/45 text-red-200',
  },
  pending: {
    label: 'Pendiente',
    tone: 'text-amber-300',
    border: 'bg-[#14161c] border-amber-500/35 text-gray-200',
    icon: <Loader2 className="w-4 h-4 text-amber-400 shrink-0 animate-spin" />,
    badge: 'bg-amber-500/15 border-amber-500/35 text-amber-300',
  },
};

export const SandboxFeedbackCard: React.FC<SandboxFeedbackProps> = ({
  verified = true,
  exitCode = 0,
  stdout = '',
  stderr = '',
  executionTimeMs,
  onReverify,
  status,
  detail,
}) => {
  const resolved = resolveStatus({ status, verified, exitCode });
  const [isExpanded, setIsExpanded] = useState<boolean>(false);
  const meta = STATUS_META[resolved];
  const detailText = (detail ?? stdout ?? '').trim();
  const hasDetail = Boolean(detailText || stderr);

  return (
    <div className={`my-3 rounded-2xl border transition-colors overflow-hidden font-sans min-w-0 max-w-full ${meta.border}`}>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 select-none bg-white/[0.02]">
        <div className="flex items-start sm:items-center gap-2.5 min-w-0">
          <div className="mt-0.5 sm:mt-0">{meta.icon}</div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-semibold text-gray-100">
                Verificado en sandbox: <span className={meta.tone}>{meta.label}</span>
              </span>
              <span className={`text-[11px] px-2.5 py-0.5 rounded-full border font-mono ${meta.badge}`}>
                {resolved === 'pending' ? 'en curso' : `exit ${exitCode}`}
              </span>
              {typeof executionTimeMs === 'number' && (
                <span className="text-[11px] text-gray-400 font-mono">{executionTimeMs} ms</span>
              )}
            </div>
            <p className="text-xs text-gray-400 mt-0.5">
              {resolved === 'passed'
                ? 'La ejecución se validó en un entorno aislado.'
                : resolved === 'failed'
                ? 'La ejecución en sandbox detectó un problema.'
                : 'Ejecutando verificación en entorno aislado.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {onReverify && (
            <button
              type="button"
              onClick={onReverify}
              className="flex-1 sm:flex-none px-3.5 py-1.5 sm:py-1 min-h-[44px] sm:min-h-[32px] text-xs font-medium rounded-full bg-white/5 hover:bg-white/10 border border-white/15 hover:border-white/25 text-gray-100 transition-colors cursor-pointer"
              title="Re-ejecutar en sandbox"
            >
              Re-test
            </button>
          )}
          {hasDetail && (
            <button
              type="button"
              onClick={() => setIsExpanded((prev) => !prev)}
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 sm:py-1 min-h-[44px] sm:min-h-[32px] text-xs font-medium rounded-full bg-white/5 hover:bg-white/10 border border-white/10 hover:border-white/20 text-gray-200 transition-colors cursor-pointer"
              title={isExpanded ? 'Ocultar detalle' : 'Ver detalle'}
              aria-expanded={isExpanded}
            >
              <span>{isExpanded ? 'Ocultar detalle' : 'Ver detalle'}</span>
              {isExpanded ? <ChevronUp className="w-3.5 h-3.5 shrink-0" /> : <ChevronDown className="w-3.5 h-3.5 shrink-0" />}
            </button>
          )}
        </div>
      </div>

      {isExpanded && hasDetail && (
        <div className="p-3.5 bg-[#0d0e11]/85 border-t border-white/10 space-y-2.5 min-w-0">
          {detailText && (
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-gray-400 text-[11px] font-medium mb-1">
                <Terminal className="w-3.5 h-3.5 text-[#e06c7a] shrink-0" />
                <span>Detalle</span>
              </div>
              <pre className="text-gray-300 bg-[#0d0e11] p-3 rounded-xl border border-white/10 font-mono text-[11px] overflow-x-auto whitespace-pre-wrap break-words max-h-56 overflow-y-auto">
                {detailText}
              </pre>
            </div>
          )}
          {stderr && (
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[#f08c98] text-[11px] font-medium mb-1">
                <Terminal className="w-3.5 h-3.5 text-[#e06c7a] shrink-0" />
                <span>Error</span>
              </div>
              <pre className="text-red-200 bg-[#1a1114] p-3 rounded-xl border border-[#b83244]/40 font-mono text-[11px] overflow-x-auto whitespace-pre-wrap break-words max-h-56 overflow-y-auto">
                {stderr}
              </pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default SandboxFeedbackCard;
