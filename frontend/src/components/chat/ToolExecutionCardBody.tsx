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
  <div className="px-3.5 pb-3.5 pt-2.5 space-y-2.5 border-t border-white/10 min-w-0">
    {webItems.length > 0 ? (
      <div className="divide-y divide-white/10 rounded-xl border border-white/10 bg-canvas overflow-hidden">
        {webItems.map((item, idx) => (
          <div key={idx} className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 sm:gap-3 px-3 py-2 text-xs">
            <span className="text-gray-200 truncate">{item.title}</span>
            <span className="text-[11px] font-mono text-gray-400 shrink-0">{item.domain}</span>
          </div>
        ))}
      </div>
    ) : isSimple ? (
      <>
        {isError && <div role="alert" className="text-xs text-red-200/90">Ocurrió un problema al usar este conector.</div>}
        {needsFolderConfig && <button type="button" onClick={navigateToGlobalConfig} className="inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-[44px] sm:min-h-[34px] rounded-full bg-accent-muted hover:bg-accent text-white text-xs font-medium transition-colors cursor-pointer">Configurar ruta →</button>}
      </>
    ) : (
      <>
        <div className="rounded-xl bg-canvas border border-white/10 overflow-hidden">
          <div className="px-3 py-1.5 text-[11px] font-mono text-gray-400 border-b border-white/10">{lang}</div>
          <pre className="p-3 text-[11px] font-mono text-emerald-300/90 overflow-x-auto whitespace-pre-wrap break-words max-w-full">{cmd}</pre>
        </div>
        {(outputStr || isRunning) && (
          <div role={isError ? 'alert' : undefined} className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] text-gray-400">
              <span>Salida</span>
              {truncated && <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30 text-[10px]">salida recortada</span>}
            </div>
            <pre className={`p-3 rounded-xl border text-[11px] font-mono overflow-x-auto whitespace-pre-wrap break-words max-h-52 overflow-y-auto ${isError ? 'bg-danger-bg border-accent/40 text-red-200' : 'bg-canvas border-white/10 text-gray-300'}`}>
              {outputStr ? outputStr.split('\n').map((line, i) => (
                <span key={i} className={`block ${line.startsWith('+ ') ? 'bg-emerald-950/50 text-emerald-300' : line.startsWith('- ') ? 'bg-red-950/50 text-red-300' : ''}`}>{line}</span>
              )) : 'Esperando salida…'}
            </pre>
            {needsFolderConfig && <button type="button" onClick={navigateToGlobalConfig} className="inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-[44px] sm:min-h-[34px] rounded-full bg-accent-muted hover:bg-accent text-white text-xs font-medium transition-colors cursor-pointer">Configurar ruta →</button>}
          </div>
        )}
      </>
    )}

    {isApproval && approvalId && onApprove && (
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-2.5 border-t border-white/10">
        <span className="text-xs text-amber-200/90">{secondsLeft > 0 ? `Se rechazará automáticamente en ${secondsLeft}s` : 'Solicitud expirada (rechazada por defecto)'}</span>
        <div className="flex items-center gap-2">
          <button type="button" disabled={secondsLeft === 0} onClick={() => onApprove(approvalId, false)} className="flex-1 sm:flex-none px-4 py-2 sm:py-1.5 min-h-[44px] sm:min-h-[34px] rounded-full bg-white/5 hover:bg-white/10 border border-white/10 text-gray-200 text-xs font-medium transition-colors cursor-pointer disabled:opacity-40">Rechazar</button>
          <button type="button" disabled={secondsLeft === 0} onClick={() => onApprove(approvalId, true)} className="flex-1 sm:flex-none px-4 py-2 sm:py-1.5 min-h-[44px] sm:min-h-[34px] rounded-full bg-accent-muted hover:bg-accent text-white text-xs font-medium transition-colors cursor-pointer disabled:opacity-40">Aprobar</button>
        </div>
      </div>
    )}
  </div>
);
