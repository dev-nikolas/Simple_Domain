import React, { useEffect, useState } from 'react';
import { ChevronRight, Globe, Loader2, AlertCircle, ShieldAlert, Terminal } from 'lucide-react';
import { useUiMode } from '../../context/UiModeContext';
import { ToolExecutionProps, formatInputCommand, getNaturalTitle, getStatusBadge, parseWebResults } from './toolExecutionFormatters';
import { ToolExecutionCardBody } from './ToolExecutionCardBody';

export const ToolExecutionCard: React.FC<ToolExecutionProps> = ({
  toolName,
  args,
  result,
  status = 'done',
  durationMs = 0,
  truncated = false,
  approvalId,
  onApprove,
}) => {
  const { isSimple } = useUiMode();
  const isPreparing = status === 'preparing';
  const isRunning = status === 'running';
  const isError = status === 'error';
  const isApproval = status === 'approval_required';
  const shouldAutoOpen = isPreparing || isRunning || isApproval || isError;

  const [isOpen, setIsOpen] = useState<boolean>(shouldAutoOpen);
  const [secondsLeft, setSecondsLeft] = useState<number>(60);

  useEffect(() => {
    if (isPreparing || isRunning || isApproval || isError) setIsOpen(true);
    else if (status === 'done' || status === 'completed') setIsOpen(false);
  }, [status, isPreparing, isRunning, isApproval, isError]);

  useEffect(() => {
    if (!isApproval) return;
    setSecondsLeft(60);
    const id = setInterval(() => setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0)), 1000);
    return () => clearInterval(id);
  }, [isApproval, approvalId]);

  const { lang, cmd } = formatInputCommand(toolName, args);
  const title = getNaturalTitle(toolName, status, args);
  const statusBadge = getStatusBadge(status);
  const outputStr = result === undefined || result === null ? '' : typeof result === 'string' ? result : JSON.stringify(result, null, 2);
  const webItems = toolName === 'relic_web_search' && !isError ? parseWebResults(outputStr) : [];
  const needsFolderConfig = isError && outputStr.includes('No se ha establecido ninguna carpeta');

  return (
    <details
      open={isOpen}
      onToggle={(e) => setIsOpen(e.currentTarget.open)}
      className={`my-2 rounded-2xl text-xs font-sans transition-colors overflow-hidden min-w-0 max-w-full ${
        isError ? 'border border-accent/50 bg-danger-bg' : isApproval ? 'border border-amber-500/40 bg-amber-950/40' : 'border border-white/10 bg-surface'
      }`}
    >
      <summary className="list-none flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3.5 py-2.5 min-h-[44px] cursor-pointer select-none text-gray-200 hover:bg-surface-elevated transition-colors">
        <div className="flex items-center gap-2 min-w-0 flex-wrap">
          {isPreparing || isRunning ? (
            <Loader2 className="w-3.5 h-3.5 text-cyan-400 animate-spin shrink-0" />
          ) : isError ? (
            <AlertCircle className="w-3.5 h-3.5 text-danger shrink-0" />
          ) : isApproval ? (
            <ShieldAlert className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          ) : toolName === 'relic_web_search' ? (
            <Globe className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          ) : (
            <Terminal className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          )}

          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-canvas border border-white/10 text-[11px] max-w-full">
            <span className="text-gray-400 shrink-0">Conector:</span>
            <span className={`font-mono truncate font-semibold ${isRunning || isPreparing ? 'text-cyan-300' : isError ? 'text-danger-soft' : 'text-emerald-300'}`}>
              {toolName}
            </span>
          </span>

          <span className={`truncate font-medium ${isError ? 'text-red-200' : 'text-gray-100'}`}>{title}</span>
          <ChevronRight className={`w-3.5 h-3.5 text-gray-500 shrink-0 transition-transform ${isOpen ? 'rotate-90' : ''}`} />
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[11px] font-medium ${statusBadge.badgeClass}`}>
            <span className={`w-1.5 h-1.5 rounded-full ${statusBadge.dotClass}`} />
            {statusBadge.label}
          </span>
          {!isSimple && (
            <span className="text-[11px] font-mono text-gray-400">
              {isRunning || isPreparing ? 'en curso' : isApproval ? `${secondsLeft}s` : `${durationMs} ms`}
            </span>
          )}
        </div>
      </summary>

      {(!isSimple || webItems.length > 0 || isError || isApproval) && (
        <ToolExecutionCardBody
          isSimple={isSimple}
          webItems={webItems}
          isError={isError}
          isApproval={isApproval}
          needsFolderConfig={needsFolderConfig}
          lang={lang}
          cmd={cmd}
          outputStr={outputStr}
          isRunning={isRunning}
          truncated={truncated}
          approvalId={approvalId}
          onApprove={onApprove}
          secondsLeft={secondsLeft}
        />
      )}
    </details>
  );
};

export default ToolExecutionCard;
