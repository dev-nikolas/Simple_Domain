import { Message, MessagePart, ToolEvent } from '../../types/relic';

export interface ToolApprovalOverride { status: 'running' | 'done' | 'error'; output?: string; ms?: number }
export interface SandboxVerificationState { status: 'passed' | 'failed' | 'pending' | null; detail: string | null; durationMs?: number }

export function deriveSandboxVerification(
  message: Message,
  isUser: boolean,
  rawParts: MessagePart[],
  rawToolEvents: ToolEvent[],
  approvedOverrides: Record<string, ToolApprovalOverride>,
): SandboxVerificationState {
  if (isUser) return { status: null, detail: null };
  const content = message.content || '';
  const hasVerifiedMarker = content.includes('[VERIFICADO EN SANDBOX]');

  const isSandboxToolName = (name: string) => {
    const n = (name || '').toLowerCase();
    return n.includes('verify') || n.includes('sandbox');
  };

  const normalizeStatus = (status: string | undefined): 'running' | 'done' | 'error' | 'approval_required' | undefined => {
    if (!status) return undefined;
    if (status === 'completed') return 'done';
    if (status === 'done' || status === 'error' || status === 'running' || status === 'approval_required') return status;
    return undefined;
  };

  const readOutcome = (name: string, status: string | undefined, output: unknown): 'passed' | 'failed' | 'pending' | null => {
    if (!isSandboxToolName(name)) return null;
    const st = normalizeStatus(status);
    if (st === 'running' || st === 'approval_required') return 'pending';
    const outStr = typeof output === 'string' ? output : output == null ? '' : JSON.stringify(output);
    const lower = outStr.toLowerCase();
    const hasFailMarker = lower.includes('verificación ejecutiva: fallo') || lower.includes('verification failed') || lower.includes('falló') || lower.includes('failed') || lower.includes('exit code: 1') || lower.includes('exitcode":1');
    const hasPassMarker = lower.includes('verificación ejecutiva: aprobada') || lower.includes('[verificado en sandbox]') || lower.includes('verification passed') || lower.includes('verified') || lower.includes('aprobada') || lower.includes('exit code: 0') || lower.includes('exitcode":0');
    if (st === 'error' || hasFailMarker) return 'failed';
    if (st === 'done' || hasPassMarker) return 'passed';
    return 'pending';
  };

  const candidates: Array<{ name: string; status?: string; output?: unknown; ms?: number }> = [];
  for (const p of rawParts) {
    if (p.type !== 'tool') continue;
    candidates.push({ name: p.name, status: p.status, output: p.output, ms: p.ms });
  }
  for (const ev of rawToolEvents) {
    const ov = ev.approvalId ? approvedOverrides[ev.approvalId] : undefined;
    candidates.push({ name: ev.toolName, status: ov?.status ?? ev.status, output: ov?.output ?? ev.result, ms: ov?.ms ?? ev.durationMs });
  }

  let saw = false;
  let anyPending = false;
  let anyFailed = false;
  let detail = '';
  let durationMs: number | undefined;
  for (const c of candidates) {
    const outcome = readOutcome(c.name, c.status, c.output);
    if (!outcome) continue;
    saw = true;
    if (outcome === 'pending') anyPending = true;
    if (outcome === 'failed') anyFailed = true;
    if (!detail) {
      detail = typeof c.output === 'string' ? c.output : c.output == null ? '' : JSON.stringify(c.output, null, 2);
      durationMs = c.ms;
    }
  }

  if (!saw && !hasVerifiedMarker) return { status: null, detail: null };
  const status: 'passed' | 'failed' | 'pending' = anyFailed ? 'failed' : anyPending ? 'pending' : 'passed';
  return {
    status,
    detail: detail.trim() || (status === 'passed' ? 'Verificación de código confirmada en sandbox.' : status === 'failed' ? 'La verificación en sandbox reportó un fallo.' : 'La verificación en sandbox está en curso.'),
    durationMs,
  };
}

export function extractThinking(content: string): { thinkingContent: string | null; responseContent: string; isOnlyThinking: boolean } {
  const thinkMatch = content.match(/<think>([\s\S]*?)(?:<\/think>|$)/);
  const thinkingContent = thinkMatch ? thinkMatch[1].trim() : null;
  const responseContent = content.replace(/<think>[\s\S]*?(?:<\/think>|$)/, '').trim();
  const isOnlyThinking = !!thinkingContent && !responseContent;
  return { thinkingContent, responseContent, isOnlyThinking };
}
