// agentic_gateway/utils/httpBodyParser.mjs
// Principio de Responsabilidad Única (SRP): Parseo seguro de cuerpos JSON HTTP con límite de tamaño (DoS protection).

import { sendError } from '../views/jsonView.mjs';
import { config } from '../config.mjs';

const DEFAULT_MAX_BYTES = config.MAX_BODY_BYTES || 1024 * 1024; // 1 MB
const DEFAULT_READ_TIMEOUT_MS = 15000; // 15s request read timeout

/**
 * Parsea el cuerpo JSON de una petición HTTP de forma segura.
 * Rechaza payloads mayores a maxBytes con HTTP 413 y corta lecturas lentas a los 15s (HTTP 408).
 * Maneja errores de transporte en el socket.
 * Soporta tanto estilo Promise (await) como estilo Callback síncrono/asíncrono.
 *
 * @param {import('node:http').IncomingMessage} req
 * @param {import('node:http').ServerResponse} res
 * @param {number|Function} [maxBytesOrCallback]
 * @param {Function} [maybeCallback]
 * @returns {Promise<any|null>}
 */
export function parseJsonBody(req, res, maxBytesOrCallback, maybeCallback, timeoutMs = DEFAULT_READ_TIMEOUT_MS) {
  let maxBytes = config.MAX_BODY_BYTES || DEFAULT_MAX_BYTES;
  let callback = null;

  if (typeof maxBytesOrCallback === 'function') {
    callback = maxBytesOrCallback;
  } else if (typeof maxBytesOrCallback === 'number') {
    maxBytes = maxBytesOrCallback;
    if (typeof maybeCallback === 'function') {
      callback = maybeCallback;
    }
  }

  const chunks = [];
  let bytesReceived = 0;
  let aborted = false;

  let resolvePromise;
  let rejectPromise;
  const promise = new Promise((resolve, reject) => {
    resolvePromise = resolve;
    rejectPromise = reject;
  });

  let readTimer = null;
  const clearReadTimer = () => {
    if (readTimer) {
      clearTimeout(readTimer);
      readTimer = null;
    }
  };

  const safeSendError = (status, msg) => {
    if (!res?.headersSent && !res?.writableEnded) {
      sendError(res, status, msg, req);
    }
  };

  const finish = (result) => {
    clearReadTimer();
    if (callback) {
      try {
        const ret = callback(result);
        resolvePromise(ret);
      } catch (err) {
        rejectPromise(err);
      }
    } else {
      resolvePromise(result);
    }
  };

  if (Number.isFinite(timeoutMs) && timeoutMs > 0) {
    readTimer = setTimeout(() => {
      if (aborted) return;
      aborted = true;
      if (typeof req.destroy === 'function') req.destroy();
      safeSendError(408, 'Tiempo de espera de lectura de petición agotado');
      finish(null);
    }, timeoutMs);
    readTimer.unref?.();
  }

  req.on('data', (chunk) => {
    if (aborted) return;
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk ?? ''), 'utf8');
    bytesReceived += buf.length;
    if (bytesReceived > maxBytes) {
      aborted = true;
      chunks.length = 0;
      if (typeof req.destroy === 'function') req.destroy();
      safeSendError(413, `Payload demasiado grande (límite: ${maxBytes} bytes)`);
      return finish(null);
    }
    chunks.push(buf);
  });

  req.on('end', () => {
    if (aborted) return;
    const raw = chunks.length > 0 ? Buffer.concat(chunks, bytesReceived).toString('utf8') : '';
    chunks.length = 0;
    if (!raw.trim()) {
      return finish({});
    }
    try {
      const parsed = JSON.parse(raw);
      finish(parsed);
    } catch {
      safeSendError(400, 'JSON malformado');
      finish(null);
    }
  });

  if (typeof req.on === 'function') {
    req.on('error', (err) => {
      if (aborted) return;
      aborted = true;
      chunks.length = 0;
      safeSendError(400, `Error en la recepción de datos: ${err.message}`);
      finish(null);
    });
  }

  return promise;
}
