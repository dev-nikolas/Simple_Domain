/**
 * Simple Domain — Tipos de Dominio RELIC Engine
 * Interfaces segregadas para inferencia, cartuchos y memoria episódica.
 */

export type Role = 'system' | 'user' | 'assistant' | 'tool';

export interface ToolEvent {
  callId?: string;
  toolName: string;
  status: 'running' | 'completed' | 'error' | 'approval_required';
  approvalId?: string;
  args?: Record<string, any>;
  result?: any;
  durationMs?: number;
}

export type MessagePart =
  | { type: 'text'; text: string }
  | {
      type: 'tool';
      id: string;
      name: string;
      input: Record<string, unknown>;
      status: 'running' | 'done' | 'error' | 'approval_required';
      output?: string;
      ms?: number;
      truncated?: boolean;
      approvalId?: string;
    };

export interface ToolStartEvent {
  id: string;
  name: string;
  input: Record<string, unknown>;
}

export interface ToolEndEvent {
  id: string;
  name: string;
  output: string;
  status: 'done' | 'error' | 'approval_required';
  ms: number;
  truncated?: boolean;
  approvalId?: string;
}

export interface MessageErrorInfo {
  kind: '403' | '401' | '429' | 'RATE_LIMIT' | 'TIMEOUT' | '503' | 'EMPTY_RESPONSE' | 'GENERIC';
  message: string;
}

export interface Message {
  id?: string;
  role: Role;
  content: string;
  parts?: MessagePart[];
  toolEvents?: ToolEvent[];
  errorInfo?: MessageErrorInfo;
  created_at?: string;
}

export type ChatStreamState =
  | 'idle'
  | 'queued'
  | 'processing_prompt'
  | 'compacting'
  | 'generating'
  | 'executing_tool'
  | 'done'
  | 'error';

export interface ChatStreamStateInfo {
  state: ChatStreamState;
  position?: number;
  tool?: string;
  usageRatio?: number;
}

export interface ChatOptions {
  messages: Message[];
  sessionId?: string;
  cartridge?: string;
  securityLevel?: number;
  onUpdate: (token: string) => void;
  onToolEvent?: (ev: ToolEvent) => void;
  onToolStart?: (ev: ToolStartEvent) => void;
  onToolEnd?: (ev: ToolEndEvent) => void;
  onSessionTitle?: (ev: { sessionId: string; title: string }) => void;
  onStateChange?: (stateInfo: ChatStreamStateInfo) => void;
  signal?: AbortSignal;
  maxTokens?: number;
  temperature?: number;
}


export interface CartridgeInfo {
  id: string;
  name: string;
  domain: string;
  loraActive: boolean;
  kbDocs: number;
  description: string;
}

export interface RelicEngineStatus {
  status: string;
  mcp: boolean;
  toolsCount: number;
  sessionsCount: number;
  memoriesCount: number;
  cartridge?: string;
}

