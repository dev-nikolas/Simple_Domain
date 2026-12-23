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
  const title = getNaturalTitle(toolName, status, args, isSimple);
  const statusBadge = getStatusBadge(status);
  const outputStr = result === undefined || result === null ? '' : typeof result === 'string' ? result : JSON.stringify(result, null, 2);
  const webItems = toolName === 'relic_web_search' && !isError ? parseWebResults(outputStr) : [];
  const errorCode =
    result && typeof result === 'object' && 'code' in result
      ? String((result as { code?: unknown }).code || '')
      : '';
  const needsFolderConfig =
    isError &&
    (errorCode === 'FOLDER_NOT_CONFIGURED' ||
      outputStr.includes('FOLDER_NOT_CONFIGURED') ||
      outputStr.includes('No se ha establecido ninguna carpeta'));

  return (
    <details
      open={isOpen}
      onToggle={(e) => setIsOpen(e.currentTarget.open)}
      className={`m3-accordion my-2.5 rounded-card text-xs font-sans transition-all duration-300 ease-emphasized overflow-hidden min-w-0 max-w-full animate-m3-enter ${
        isError ? 'border border-relic-danger/40 bg-relic-danger-subtle' : isApproval ? 'border border-transparent bg-relic-warn-subtle' : 'border border-relic-border hover:border-relic-border-strong glass-surface-1'
      }`}
    >
      <summary className="list-none flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 py-2.5 min-h-[44px] cursor-pointer select-none text-relic-text hover:bg-relic-surface-2 transition-colors">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className={`w-7 h-7 rounded-control flex items-center justify-center shrink-0 border ${
            isError ? 'bg-relic-danger-subtle border-relic-danger/40 text-relic-danger' : isApproval ? 'bg-relic-warn-subtle border-transparent text-relic-warn' : 'bg-relic-bg border-relic-border text-relic-ok'
          }`}>
            {isPreparing || isRunning ? (
              <Loader2 className="w-3.5 h-3.5 text-relic-muted animate-spin" />
            ) : isError ? (
              <AlertCircle className="w-3.5 h-3.5" />
            ) : isApproval ? (
              <ShieldAlert className="w-3.5 h-3.5" />
            ) : toolName === 'relic_web_search' ? (
              <Globe className="w-3.5 h-3.5" />
            ) : (
              <Terminal className="w-3.5 h-3.5" />
            )}
          </div>

          <span className={`truncate text-xs font-medium ${isError ? 'text-relic-danger' : 'text-relic-text'}`} title={isSimple ? undefined : toolName}>
            {title}
          </span>
          <ChevronRight className={`w-3.5 h-3.5 text-relic-muted shrink-0 transition-transform ${isOpen ? 'rotate-90' : ''}`} />
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <span data-testid="tool-status-badge" className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-badge border text-xs font-medium ${statusBadge.badgeClass}`}>
            <span className={`w-1.5 h-1.5 rounded-full ${statusBadge.dotClass}`} />
            {statusBadge.label}
          </span>
          {!isSimple && (
            <span className="text-xs text-relic-muted tabular-nums">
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
