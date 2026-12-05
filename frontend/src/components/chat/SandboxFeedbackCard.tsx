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
    border: 'bg-[#10121a] border-emerald-500/50 text-gray-200',
    icon: <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />,
    badge: 'bg-emerald-950/40 border-emerald-500/40 text-emerald-300',
  },
  failed: {
    label: 'Falló',
    tone: 'text-red-300',
    border: 'bg-red-950/30 border-cyber-red text-red-200',
    icon: <ShieldAlert className="w-4 h-4 text-red-400 shrink-0" />,
    badge: 'bg-red-950/40 border-red-500/40 text-red-300',
  },
  pending: {
    label: 'Pendiente',
    tone: 'text-amber-300',
    border: 'bg-[#14110a] border-amber-500/50 text-gray-200',
    icon: <Loader2 className="w-4 h-4 text-amber-400 shrink-0 animate-spin" />,
    badge: 'bg-amber-950/40 border-amber-500/40 text-amber-300',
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
    <div className={`my-3 rounded-lg border transition-all overflow-hidden ${meta.border}`}>
      <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 select-none bg-black/30">
        <div className="flex items-center gap-2.5 min-w-0">
          {meta.icon}
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[12px] font-semibold text-gray-100">
                Verificado en sandbox: <span className={meta.tone}>{meta.label}</span>
              </span>
              <span className={`text-[10px] px-1.5 py-0.5 rounded border font-mono ${meta.badge}`}>
                {resolved === 'pending' ? 'en curso' : `exit ${exitCode}`}
              </span>
              {typeof executionTimeMs === 'number' && (
                <span className="text-[10px] text-gray-500 font-mono">{executionTimeMs} ms</span>
              )}
            </div>
            <p className="text-[11px] text-gray-400 mt-0.5">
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
              onClick={onReverify}
              className="px-2 py-1 text-[10px] rounded bg-white/5 hover:bg-white/10 border border-current transition-colors cursor-pointer"
              title="Re-ejecutar en sandbox"
            >
              Re-test
            </button>
          )}
          {hasDetail && (
            <button
              onClick={() => setIsExpanded((prev) => !prev)}
              className="inline-flex items-center gap-1 px-2 py-1 text-[10px] rounded bg-white/5 hover:bg-white/10 border border-[#3a3f52] text-gray-300 transition-colors cursor-pointer"
              title={isExpanded ? 'Ocultar detalle' : 'Ver detalle'}
              aria-expanded={isExpanded}
            >
              <span>{isExpanded ? 'Ocultar detalle' : 'Ver detalle'}</span>
              {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          )}
        </div>
      </div>

      {isExpanded && hasDetail && (
        <div className="p-3 bg-black/60 border-t border-[#232736]/60 font-mono text-[11px] space-y-2">
          {detailText && (
            <div>
              <div className="flex items-center gap-1 text-gray-400 text-[10px] mb-1">
                <Terminal className="w-3 h-3 text-cyber-red" />
                <span>Detalle</span>
              </div>
              <pre className="text-gray-300 bg-black/50 p-2 rounded border border-[#232736] overflow-x-auto whitespace-pre-wrap max-h-56 overflow-y-auto">
                {detailText}
              </pre>
            </div>
          )}
          {stderr && (
            <div>
              <div className="flex items-center gap-1 text-red-400 text-[10px] mb-1">
                <Terminal className="w-3 h-3 text-red-400" />
                <span>Error</span>
              </div>
              <pre className="text-red-300 bg-red-950/40 p-2 rounded border border-cyber-red/50 overflow-x-auto whitespace-pre-wrap max-h-56 overflow-y-auto">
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
