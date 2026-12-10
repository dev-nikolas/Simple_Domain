import { ChatStreamState, ChatStreamStateInfo } from '../types/relic';

const VALID_STREAM_STATES = new Set<ChatStreamState>([
  'queued', 'processing_prompt', 'compacting', 'generating', 'executing_tool', 'done', 'error',
]);

export function parseStreamStateInfo(parsed: Record<string, unknown>): ChatStreamStateInfo | null {
  const rawState = typeof parsed.state === 'string' ? parsed.state : '';
  if (!VALID_STREAM_STATES.has(rawState as ChatStreamState)) return null;
  const info: ChatStreamStateInfo = { state: rawState as ChatStreamState };
  if (typeof parsed.position === 'number') info.position = parsed.position;
  if (typeof parsed.tool === 'string') info.tool = parsed.tool;
  else if (typeof parsed.toolName === 'string') info.tool = parsed.toolName;
  if (typeof parsed.usageRatio === 'number') info.usageRatio = parsed.usageRatio;
  else if (typeof parsed.usage_ratio === 'number') info.usageRatio = parsed.usage_ratio;
  return info;
}

export function createToolCallTagFilter() {
  let inToolCall = false;
  let pendingTag = '';
  return (chunk: string): string => {
    let out = '';
    for (let i = 0; i < chunk.length; i++) {
      const ch = chunk[i];
      if (inToolCall) {
        pendingTag += ch;
        if (pendingTag.endsWith('</tool_call>')) { inToolCall = false; pendingTag = ''; }
        else if (pendingTag.length > 4096) { pendingTag = pendingTag.slice(-32); }
      } else {
        pendingTag += ch;
        if (pendingTag === '<tool_call>') { inToolCall = true; pendingTag = ''; }
        else if (!'<tool_call>'.startsWith(pendingTag)) { out += pendingTag; pendingTag = ''; }
      }
    }
    return out;
  };
}
