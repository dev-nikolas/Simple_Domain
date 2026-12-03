// Simple Domain — Server-Sent Events (SSE) View
// Principio de Responsabilidad Única (SRP): Serialización del protocolo de streaming SSE.

import { setCorsHeaders } from './jsonView.mjs';

export function initSSEStream(res) {
  setCorsHeaders(res);
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    'Connection': 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
}

export function sendSSEEvent(res, eventName, data) {
  if (!res || res.writableEnded) return;
  res.write(`event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`);
}

export function sendSSEState(res, state, meta = {}) {
  const payload = meta && typeof meta === 'object' ? { state, ...meta } : { state };
  sendSSEEvent(res, 'state', payload);
}

export function sendSSEText(res, delta) {
  sendSSEEvent(res, 'text', { delta });
}

export function sendSSEToolStart(res, { id, name, input }) {
  sendSSEEvent(res, 'tool_start', { id, name, input });
}

export function sendSSEToolEnd(res, { id, name, output, status, ms, truncated = false, approvalId, code }) {
  const payload = { id, name, output, status, ms, truncated };
  if (approvalId) payload.approvalId = approvalId;
  if (code) payload.code = code;
  sendSSEEvent(res, 'tool_end', payload);
}

export function sendSSESessionTitle(res, { sessionId, title }) {
  sendSSEEvent(res, 'session_title', { sessionId, title });
}

export function sendSSEDelta(res, text) {
  if (!res || res.writableEnded) return;
  const chunk = {
    choices: [{ delta: { content: text }, finish_reason: null }],
  };
  res.write(`data: ${JSON.stringify(chunk)}\n\n`);
}

export function sendSSEToolCall(res, toolCallPayload) {
  if (!res || res.writableEnded) return;
  res.write(`data: ${JSON.stringify(toolCallPayload)}\n\n`);
}

export function sendSSEError(res, errorMessage) {
  if (!res || res.writableEnded) return;
  sendSSEEvent(res, 'error', { error: errorMessage });
}

export function endSSEStream(res) {
  if (!res || res.writableEnded) return;
  sendSSEEvent(res, 'done', {});
  res.write('data: [DONE]\n\n');
  res.end();
}
