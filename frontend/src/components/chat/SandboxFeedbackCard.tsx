/**
 * Tarjeta de confianza de verificación en sandbox.
 * Muestra estado claro (Pasó / Falló / Pendiente) con detalle desplegable.
 */

import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Loader2, ShieldAlert, ShieldCheck, Terminal } from 'lucide-react';
import { useUiMode } from '../../context/UiModeContext';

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
    tone: 'text-relic-ok',
    border: 'bg-relic-surface-1 border-transparent text-relic-text',
    icon: <ShieldCheck className="w-4 h-4 text-relic-ok shrink-0" />,
    badge: 'bg-relic-ok-subtle border-transparent text-relic-ok',
  },
  failed: {
    label: 'Falló',
    tone: 'text-relic-danger',
    border: 'bg-relic-danger-subtle border-relic-danger/40 text-relic-danger',
    icon: <ShieldAlert className="w-4 h-4 text-relic-danger shrink-0" />,
    badge: 'bg-relic-danger-subtle border-relic-danger/40 text-relic-danger',
  },
  pending: {
    label: 'Pendiente',
    tone: 'text-relic-warn',
    border: 'bg-relic-surface-1 border-transparent text-relic-text',
    icon: <Loader2 className="w-4 h-4 text-relic-warn shrink-0 animate-spin" />,
    badge: 'bg-relic-warn-subtle border-transparent text-relic-warn',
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
  const { isSimple } = useUiMode();
  const resolved = resolveStatus({ status, verified, exitCode });
  const [isExpanded, setIsExpanded] = useState<boolean>(false);
  const meta = STATUS_META[resolved];
  const detailText = (detail ?? stdout ?? '').trim();
  const hasDetail = !isSimple && Boolean(detailText || stderr);

  return (
    <div className={`my-3 rounded-card border transition-colors overflow-hidden font-sans min-w-0 max-w-full ${meta.border}`}>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 select-none bg-relic-surface-2">
        <div className="flex items-start sm:items-center gap-2.5 min-w-0">
          <div className="mt-0.5 sm:mt-0">{meta.icon}</div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-semibold text-relic-text">
                Verificación en entorno seguro: <span className={meta.tone}>{meta.label}</span>
              </span>
              {!isSimple && (
                <span className={`text-xs px-2.5 py-0.5 rounded-badge border font-mono ${meta.badge}`}>
                  {resolved === 'pending' ? 'en curso' : `exit ${exitCode}`}
                </span>
              )}
              {!isSimple && typeof executionTimeMs === 'number' && (
                <span className="text-xs text-relic-muted font-mono">{executionTimeMs} ms</span>
              )}
            </div>
            <p className="text-xs text-relic-muted mt-0.5">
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
              className="flex-1 sm:flex-none px-4 py-1.5 sm:py-1 min-h-[44px] sm:min-h-[32px] text-xs font-medium rounded-control bg-relic-surface-2 hover:bg-relic-surface-hover border border-relic-border hover:border-relic-border-strong text-relic-text transition-colors cursor-pointer"
              title="Re-ejecutar en sandbox"
            >
              Re-test
            </button>
          )}
          {hasDetail && (
            <button
              type="button"
              onClick={() => setIsExpanded((prev) => !prev)}
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-1.5 sm:py-1 min-h-[44px] sm:min-h-[32px] text-xs font-medium rounded-control bg-relic-surface-2 hover:bg-relic-surface-hover border border-relic-border hover:border-relic-border-strong text-relic-text transition-colors cursor-pointer"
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
        <div className="p-4 bg-relic-bg/85 border-t border-relic-border space-y-2.5 min-w-0">
          {detailText && (
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-relic-muted text-xs font-medium mb-1">
                <Terminal className="w-3.5 h-3.5 text-relic-muted shrink-0" />
                <span>Detalle</span>
              </div>
              <pre className="text-relic-text bg-relic-bg p-3 rounded-control border border-relic-border font-mono text-xs overflow-x-auto whitespace-pre-wrap break-words max-h-56 overflow-y-auto">
                {detailText}
              </pre>
            </div>
          )}
          {stderr && (
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-relic-danger text-xs font-medium mb-1">
                <Terminal className="w-3.5 h-3.5 text-relic-danger shrink-0" />
                <span>Error</span>
              </div>
              <pre className="text-relic-danger bg-relic-danger-subtle p-3 rounded-control border border-relic-danger/40 font-mono text-xs overflow-x-auto whitespace-pre-wrap break-words max-h-56 overflow-y-auto">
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
