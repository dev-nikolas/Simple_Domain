// Simple Domain — SSE Event Emitter (per-request)
// Serializa escrituras SSE, coalescea deltas de texto y evita transiciones de estado duplicadas.

import {
  initSSEStream,
  sendSSEEvent,
  sendSSEDelta as writeSSEDelta,
} from '../../views/sseView.mjs';

const TEXT_FLUSH_MS = 40;

export class SseEventEmitter {
  constructor(res, { flushMs = TEXT_FLUSH_MS } = {}) {
    this.res = res;
    this.flushMs = flushMs;
    this._textBuffer = '';
    this._deltaBuffer = '';
    this._flushTimer = null;
    this._lastStateKey = null;
    this._closed = false;
    this._ended = false;

    const onClose = () => {
      this._closed = true;
      this._clearFlushTimer();
    };
    // 'close' fires on both normal end and abrupt disconnect.
    res?.on?.('close', onClose);
  }

  get closed() {
    return this._closed || this._ended || !this.res || this.res.writableEnded === true;
  }

  canWrite() {
    if (this.closed) return false;
    if (this.res?.writable === false) return false;
    return true;
  }

  init() {
    if (this.closed || this.res?.headersSent) return;
    initSSEStream(this.res);
  }

  _clearFlushTimer() {
    if (this._flushTimer) {
      clearTimeout(this._flushTimer);
      this._flushTimer = null;
    }
  }

  _scheduleFlush() {
    if (this._flushTimer || this.closed) return;
    this._flushTimer = setTimeout(() => {
      this._flushTimer = null;
      this.flushText();
    }, this.flushMs);
    // No mantener vivo el proceso por un flush pendiente.
    if (typeof this._flushTimer.unref === 'function') this._flushTimer.unref();
  }

  _writeEvent(eventName, data) {
    if (!this.canWrite()) return false;
    sendSSEEvent(this.res, eventName, data);
    return true;
  }

  flushText() {
    this._clearFlushTimer();
    if (!this.canWrite()) {
      this._textBuffer = '';
      this._deltaBuffer = '';
      return;
    }
    if (this._deltaBuffer) {
      const chunk = this._deltaBuffer;
      this._deltaBuffer = '';
      writeSSEDelta(this.res, chunk);
    }
    if (this._textBuffer) {
      const chunk = this._textBuffer;
      this._textBuffer = '';
      sendSSEEvent(this.res, 'text', { delta: chunk });
    }
  }

  state(state, meta = {}) {
    if (!state || this.closed) return;
    const payload = meta && typeof meta === 'object' ? { state, ...meta } : { state };
    const key = JSON.stringify(payload);
    if (key === this._lastStateKey) return;
    this._lastStateKey = key;
    // Estado es señal de control: flush texto pendiente para preservar orden visual.
    this.flushText();
    this._writeEvent('state', payload);
  }

  text(delta) {
    if (!delta || this.closed) return;
    this._textBuffer += String(delta);
    this._scheduleFlush();
  }

  // Compat OpenAI-style delta (data: {"choices":[...]})
  delta(deltaText) {
    if (!deltaText || this.closed) return;
    this._deltaBuffer += String(deltaText);
    this._scheduleFlush();
  }

  toolStart({ id, name, input }) {
    if (this.closed) return;
    this.flushText();
    this._writeEvent('tool_start', { id, name, input });
  }

  toolEnd({ id, name, output, status, ms, truncated = false, approvalId, code }) {
    if (this.closed) return;
    this.flushText();
    const payload = { id, name, output, status, ms, truncated };
    if (approvalId) payload.approvalId = approvalId;
    if (code) payload.code = code;
    this._writeEvent('tool_end', payload);
  }

  sessionTitle({ sessionId, title }) {
    if (this.closed) return;
    this.flushText();
    this._writeEvent('session_title', { sessionId, title });
  }

  toolCall(payload) {
    if (this.closed || !this.canWrite()) return;
    this.flushText();
    // Payload ya viene en formato OpenAI tool_calls chunk.
    this.res.write(`data: ${JSON.stringify(payload)}\n\n`);
  }

  error(errorMessage) {
    if (this.closed) return;
    this.flushText();
    this._writeEvent('error', { error: errorMessage });
  }

  done() {
    if (this.closed) return;
    this.flushText();
    if (!this.canWrite()) {
      this._clearFlushTimer();
      this._ended = true;
      return;
    }
    sendSSEEvent(this.res, 'done', {});
    this.res.write('data: [DONE]\n\n');
    this._clearFlushTimer();
    this._ended = true;
    try {
      this.res.end();
    } catch {
      // no-op: cliente pudo desconectarse
    }
  }

  /**
   * Cierra stream sin emitir evento done (usado en aborts/desconexiones).
   */
  endSilently() {
    if (this.closed) return;
    this._clearFlushTimer();
    this._textBuffer = '';
    this._deltaBuffer = '';
    this._ended = true;
    try {
      if (!this.res.writableEnded) this.res.end();
    } catch {
      // no-op
    }
  }
}

export function createSseEventEmitter(res, options) {
  return new SseEventEmitter(res, options);
}
