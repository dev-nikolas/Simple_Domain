// Simple Domain — SSE Event Emitter (per-request)
// Serializa escrituras SSE, coalescea deltas de texto, maneja backpressure y evita transiciones duplicadas.

import {
  initSSEStream,
  sendSSEEvent,
  sendSSEDelta as writeSSEDelta,
} from '../../views/sseView.mjs';

const TEXT_FLUSH_MS = 40;
const MAX_BUFFER_CHARS = 512 * 1024;
const MAX_BACKPRESSURE_QUEUE_BYTES = 1024 * 1024;

export class SseEventEmitter {
  constructor(res, {
    flushMs = TEXT_FLUSH_MS,
    maxBufferChars = MAX_BUFFER_CHARS,
    maxBackpressureBytes = MAX_BACKPRESSURE_QUEUE_BYTES,
  } = {}) {
    this.res = res;
    this.flushMs = flushMs;
    this.maxBufferChars = maxBufferChars;
    this.maxBackpressureBytes = maxBackpressureBytes;
    this._textBuffer = '';
    this._deltaBuffer = '';
    this._flushTimer = null;
    this._lastStateKey = null;
    this._closed = false;
    this._ended = false;
    this._draining = false;
    this._pendingDrainWaiter = null;
    this._listenersAttached = false;

    this._onClose = () => {
      this._closed = true;
      this._clearFlushTimer();
      this._textBuffer = '';
      this._deltaBuffer = '';
      this._detachListeners();
    };

    this._onDrain = () => {
      this._draining = false;
      this._pendingDrainWaiter = null;
      if (!this.closed && (this._textBuffer || this._deltaBuffer)) {
        this.flushText();
      }
    };

    this._attachListeners();

    // Unify: one emitter per response to prevent interleaved writers.
    if (res && !res.__sseEmitter) {
      try {
        Object.defineProperty(res, '__sseEmitter', {
          value: this,
          writable: true,
          configurable: true,
          enumerable: false,
        });
      } catch {
        // non-fatal: fallback to explicit passing
      }
    }
  }

  _attachListeners() {
    if (this._listenersAttached || !this.res || typeof this.res.on !== 'function') return;
    this._listenersAttached = true;
    this.res.on('close', this._onClose);
    this.res.on('finish', this._onClose);
    this.res.on('error', this._onClose);
  }

  _detachListeners() {
    if (!this._listenersAttached || !this.res) return;
    this._listenersAttached = false;
    const off = this.res.off || this.res.removeListener;
    if (typeof off === 'function') {
      off.call(this.res, 'close', this._onClose);
      off.call(this.res, 'finish', this._onClose);
      off.call(this.res, 'error', this._onClose);
      off.call(this.res, 'drain', this._onDrain);
    }
    this._pendingDrainWaiter = null;
  }

  _handleBackpressure(writeResult) {
    if (writeResult !== false) return;
    const pendingBytes = this._textBuffer.length + this._deltaBuffer.length + (this.res?.writableLength || 0);
    if (pendingBytes > this.maxBackpressureBytes) {
      this._closed = true;
      this._clearFlushTimer();
      this._textBuffer = '';
      this._deltaBuffer = '';
      this._detachListeners();
      try {
        this.res?.destroy?.();
      } catch {
        // ignore
      }
      return;
    }
    this._draining = true;
    if (!this._pendingDrainWaiter && this.res && typeof this.res.once === 'function') {
      this._pendingDrainWaiter = true;
      this.res.once('drain', this._onDrain);
    }
  }

  get closed() {
    return this._closed || this._ended || !this.res || this.res.writableEnded === true || this.res.destroyed === true;
  }

  canWrite() {
    if (this.closed) return false;
    if (this.res?.writable === false) return false;
    return true;
  }

  init() {
    if (this.closed || this.res?.headersSent) return;
    try {
      initSSEStream(this.res);
    } catch {
      this._closed = true;
      this._clearFlushTimer();
      this._detachListeners();
    }
  }

  _clearFlushTimer() {
    if (this._flushTimer) {
      clearTimeout(this._flushTimer);
      this._flushTimer = null;
    }
  }

  _scheduleFlush() {
    if (this._flushTimer || this.closed || this._draining) return;
    this._flushTimer = setTimeout(() => {
      this._flushTimer = null;
      this.flushText();
    }, this.flushMs);
    if (typeof this._flushTimer.unref === 'function') this._flushTimer.unref();
  }

  _writeEvent(eventName, data) {
    if (!this.canWrite()) return false;
    try {
      const ok = sendSSEEvent(this.res, eventName, data);
      if (ok === false) this._handleBackpressure(false);
      return true;
    } catch {
      this._closed = true;
      this._clearFlushTimer();
      this._detachListeners();
      return false;
    }
  }

  _writeDelta(chunk) {
    if (!this.canWrite()) return false;
    try {
      const ok = writeSSEDelta(this.res, chunk);
      if (ok === false) this._handleBackpressure(false);
      return true;
    } catch {
      this._closed = true;
      this._clearFlushTimer();
      this._detachListeners();
      return false;
    }
  }

  _writeRaw(payload) {
    if (!this.canWrite()) return false;
    try {
      const ok = this.res.write(`data: ${JSON.stringify(payload)}\n\n`);
      if (ok === false) this._handleBackpressure(false);
      return true;
    } catch {
      this._closed = true;
      this._clearFlushTimer();
      this._detachListeners();
      return false;
    }
  }

  flushText() {
    this._clearFlushTimer();
    if (!this.canWrite()) {
      this._textBuffer = '';
      this._deltaBuffer = '';
      return;
    }
    if (this._draining) {
      return;
    }
    if (this._deltaBuffer) {
      const chunk = this._deltaBuffer;
      this._deltaBuffer = '';
      const raw = `data: ${JSON.stringify({ choices: [{ delta: { content: chunk }, finish_reason: null }] })}\n\n`;
      try {
        const ok = this.res.write(raw);
        if (ok === false) this._handleBackpressure(false);
      } catch {
        this._closed = true;
        this._detachListeners();
        return;
      }
    }
    if (this._textBuffer && !this._draining && this.canWrite()) {
      const chunk = this._textBuffer;
      this._textBuffer = '';
      const raw = `event: text\ndata: ${JSON.stringify({ delta: chunk })}\n\n`;
      try {
        const ok = this.res.write(raw);
        if (ok === false) this._handleBackpressure(false);
      } catch {
        this._closed = true;
        this._detachListeners();
      }
    }
  }

  state(state, meta = {}) {
    if (!state || this.closed) return;
    const payload = meta && typeof meta === 'object' ? { state, ...meta } : { state };
    const key = JSON.stringify(payload);
    if (key === this._lastStateKey) return;
    this._lastStateKey = key;
    this.flushText();
    this._writeEvent('state', payload);
  }

  text(delta) {
    if (!delta || this.closed) return;
    this._textBuffer += String(delta);
    if (this._textBuffer.length > this.maxBufferChars) {
      if (this._draining) {
        this._closed = true;
        this._clearFlushTimer();
        this._textBuffer = '';
        this._deltaBuffer = '';
        this._detachListeners();
        try { this.res?.destroy?.(); } catch { /* ignore */ }
        return;
      }
      this.flushText();
      return;
    }
    this._scheduleFlush();
  }

  // Compat OpenAI-style delta (data: {"choices":[...]})
  delta(deltaText) {
    if (!deltaText || this.closed) return;
    this._deltaBuffer += String(deltaText);
    if (this._deltaBuffer.length > this.maxBufferChars) {
      if (this._draining) {
        this._closed = true;
        this._clearFlushTimer();
        this._textBuffer = '';
        this._deltaBuffer = '';
        this._detachListeners();
        try { this.res?.destroy?.(); } catch { /* ignore */ }
        return;
      }
      this.flushText();
      return;
    }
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
    this._writeRaw(payload);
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
      this._detachListeners();
      return;
    }
    const ok = this._writeEvent('done', {});
    if (ok && this.canWrite()) {
      try {
        this.res.write('data: [DONE]\n\n');
      } catch {
        this._closed = true;
        this._clearFlushTimer();
        this._ended = true;
        this._detachListeners();
        return;
      }
    }
    this._clearFlushTimer();
    this._ended = true;
    this._detachListeners();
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
    this._detachListeners();
    try {
      if (!this.res.writableEnded) this.res.end();
    } catch {
      // no-op
    }
  }
}

export function createSseEventEmitter(res, options) {
  const existing = res?.__sseEmitter;
  if (existing && !existing.closed) return existing;
  return new SseEventEmitter(res, options);
}
