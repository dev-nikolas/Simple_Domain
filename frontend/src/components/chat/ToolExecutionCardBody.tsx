import React from 'react';
import { navigateToGlobalConfig } from './toolExecutionFormatters';

interface Props {
  isSimple: boolean;
  webItems: Array<{ title: string; domain: string; url: string }>;
  isError: boolean;
  isApproval: boolean;
  needsFolderConfig: boolean;
  lang: string;
  cmd: string;
  outputStr: string;
  isRunning: boolean;
  truncated: boolean;
  approvalId?: string;
  onApprove?: (approvalId: string, approved: boolean) => void;
  secondsLeft: number;
}

export const ToolExecutionCardBody: React.FC<Props> = ({
  isSimple, webItems, isError, isApproval, needsFolderConfig, lang, cmd, outputStr, isRunning, truncated, approvalId, onApprove, secondsLeft,
}) => (
  <div className="px-4 pb-4 pt-2.5 space-y-2.5 border-t border-relic-border min-w-0">
    {webItems.length > 0 ? (
      <div className="divide-y divide-relic-border rounded-control border border-relic-border bg-relic-bg overflow-hidden">
        {webItems.map((item, idx) => (
          <div key={idx} className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 sm:gap-3 px-3 py-2 text-xs">
            <span className="text-relic-text truncate">{item.title}</span>
            <span className="text-xs font-mono text-relic-muted shrink-0">{item.domain}</span>
          </div>
        ))}
      </div>
    ) : isSimple ? (
      <>
        {isError && <div role="alert" className="text-xs text-relic-danger/90">Ocurrió un problema al usar este conector.</div>}
        {needsFolderConfig && <button type="button" onClick={navigateToGlobalConfig} className="inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-[44px] sm:min-h-[34px] rounded-control bg-relic-accent hover:bg-relic-accent-hover text-relic-accent-fg text-xs font-medium transition-colors cursor-pointer">Configurar ruta →</button>}
      </>
    ) : (
      <>
        <div className="rounded-control bg-relic-bg border border-relic-border overflow-hidden">
          <div className="px-3 py-1.5 text-xs font-mono text-relic-muted border-b border-relic-border">{lang}</div>
          <pre className="p-3 text-xs font-mono text-relic-ok/90 overflow-x-auto whitespace-pre-wrap break-words max-w-full">{cmd}</pre>
        </div>
        {(outputStr || isRunning) && (
          <div role={isError ? 'alert' : undefined} className="space-y-1.5">
            <div className="flex items-center justify-between text-xs text-relic-muted">
              <span>Salida</span>
              {truncated && <span className="px-2 py-0.5 rounded-badge bg-relic-warn-subtle text-relic-warn border border-transparent text-xs">salida recortada</span>}
            </div>
            <pre className={`p-3 rounded-control border text-xs font-mono overflow-x-auto whitespace-pre-wrap break-words max-h-52 overflow-y-auto ${isError ? 'bg-relic-danger-subtle border-relic-danger/40 text-relic-danger' : 'bg-relic-bg border-relic-border text-relic-text'}`}>
              {outputStr ? outputStr.split('\n').map((line, i) => (
                <span key={i} className={`block ${line.startsWith('+ ') ? 'bg-relic-ok-subtle text-relic-ok' : line.startsWith('- ') ? 'bg-relic-danger-subtle text-relic-danger' : ''}`}>{line}</span>
              )) : 'Esperando salida…'}
            </pre>
            {needsFolderConfig && <button type="button" onClick={navigateToGlobalConfig} className="inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-[44px] sm:min-h-[34px] rounded-control bg-relic-accent hover:bg-relic-accent-hover text-relic-accent-fg text-xs font-medium transition-colors cursor-pointer">Configurar ruta →</button>}
          </div>
        )}
      </>
    )}

    {isApproval && approvalId && onApprove && (
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-2.5 border-t border-relic-border">
        <span className="text-xs text-relic-warn/90">{secondsLeft > 0 ? `Se rechazará automáticamente en ${secondsLeft}s` : 'Solicitud expirada (rechazada por defecto)'}</span>
        <div className="flex items-center gap-2">
          <button type="button" disabled={secondsLeft === 0} onClick={() => onApprove(approvalId, false)} className="flex-1 sm:flex-none px-4 py-2 sm:py-1.5 min-h-[44px] sm:min-h-[34px] rounded-control bg-relic-surface-2 hover:bg-relic-surface-hover border border-relic-border text-relic-text text-xs font-medium transition-colors cursor-pointer disabled:opacity-40">Rechazar</button>
          <button type="button" disabled={secondsLeft === 0} onClick={() => onApprove(approvalId, true)} className="flex-1 sm:flex-none px-4 py-2 sm:py-1.5 min-h-[44px] sm:min-h-[34px] rounded-control bg-relic-accent hover:bg-relic-accent-hover text-relic-accent-fg text-xs font-medium transition-colors cursor-pointer disabled:opacity-40">Aprobar</button>
        </div>
      </div>
    )}
  </div>
);
