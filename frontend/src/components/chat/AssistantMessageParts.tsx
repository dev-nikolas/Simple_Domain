import React from 'react';
import { MessagePart } from '../../types/relic';
import { ToolExecutionCard } from './ToolExecutionCard';
import { ChatMarkdownRenderer } from './ChatMarkdownRenderer';
import { sanitizeStreamingMarkdown } from '../../utils/markdownSanitizer';
import { ToolApprovalOverride } from './chatMessageBubbleUtils';

interface Props {
  rawParts: MessagePart[];
  isStreaming: boolean;
  approvedOverrides: Record<string, ToolApprovalOverride>;
  onApprove: (approvalId: string, approved: boolean) => void;
}

export const AssistantMessageParts: React.FC<Props> = ({ rawParts, isStreaming, approvedOverrides, onApprove }) => {
  const nodes: React.ReactNode[] = [];
  let i = 0;
  while (i < rawParts.length) {
    const part = rawParts[i];
    if (part.type === 'tool') {
      const run: Extract<MessagePart, { type: 'tool' }>[] = [];
      while (i < rawParts.length && rawParts[i].type === 'tool') {
        run.push(rawParts[i] as Extract<MessagePart, { type: 'tool' }>);
        i++;
      }
      const renderTool = (t: Extract<MessagePart, { type: 'tool' }>) => {
        const ov = t.approvalId ? approvedOverrides[t.approvalId] : undefined;
        return (
          <ToolExecutionCard
            key={t.id}
            toolName={t.name}
            args={t.input}
            result={ov?.output ?? t.output}
            status={ov?.status ?? t.status}
            durationMs={ov?.ms ?? t.ms}
            truncated={t.truncated}
            approvalId={t.approvalId}
            onApprove={onApprove}
          />
        );
      };
      if (run.length === 1) {
        nodes.push(renderTool(run[0]));
      } else {
        const anyActiveOrError = run.some((t) => {
          const st = (t.approvalId && approvedOverrides[t.approvalId]?.status) || t.status;
          return st === 'running' || st === 'error' || st === 'approval_required';
        });
        const anyRunning = run.some((t) => t.status === 'running');
        nodes.push(
          <details key={`group-${run[0].id}`} open={anyActiveOrError} className="my-1.5">
            <summary className="list-none inline-flex items-center gap-1.5 cursor-pointer text-xs text-relic-muted hover:text-relic-text select-none py-1">
              <span>{anyRunning ? `Ejecutando ${run.length} comandos…` : `Ejecutó ${run.length} comandos`}</span>
              <span className="text-xs">⌄</span>
            </summary>
            <div className="mt-1.5 space-y-1.5 pl-3 border-l border-relic-border">{run.map(renderTool)}</div>
          </details>
        );
      }
    } else {
      const nextIsTool = i + 1 < rawParts.length && rawParts[i + 1].type === 'tool';
      const trimmed = part.text.trim();
      if (trimmed) {
        if (nextIsTool && trimmed.length <= 140) {
          nodes.push(<p key={`txt-${i}`} className="text-xs text-relic-muted">{trimmed}</p>);
        } else {
          nodes.push(<ChatMarkdownRenderer key={`txt-${i}`} content={sanitizeStreamingMarkdown(part.text, isStreaming && i === rawParts.length - 1)} />);
        }
      }
      i++;
    }
  }
  return <>{nodes}</>;
};
