// Simple Domain — JSON View / Serializer
// Principio de Responsabilidad Única (SRP): Serialización y encabezados HTTP/CORS con validación de Origin local o ALLOWED_ORIGINS.

import { ALLOWED_ORIGINS } from '../config.mjs';

const LOCAL_ORIGIN_RE = /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/i;

function getAllowedOrigins() {
  const envRaw = process.env.ALLOWED_ORIGINS;
  if (typeof envRaw === 'string' && envRaw.trim().length > 0) {
    return envRaw.split(',').map((s) => s.trim()).filter(Boolean);
  }
  return Array.isArray(ALLOWED_ORIGINS) ? ALLOWED_ORIGINS : [];
}

export function isAllowedLocalOrigin(origin) {
  if (!origin) return true;
  const trimmed = String(origin).trim();
  const configured = getAllowedOrigins();
  if (configured.length > 0) {
    return configured.includes('*') || configured.includes(trimmed);
  }
  return LOCAL_ORIGIN_RE.test(trimmed);
}

export function setCorsHeaders(res, req = null) {
  if (!res || res.headersSent || res.writableEnded || typeof res.setHeader !== 'function') return;
  const origin = req?.headers?.origin ? String(req.headers.origin).trim() : '';
  const configured = getAllowedOrigins();
  if (origin) {
    if (isAllowedLocalOrigin(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
    }
  } else if (configured.length === 0 || configured.includes('*')) {
    res.setHeader('Access-Control-Allow-Origin', '*');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-User-Id, X-Relic-Gateway-Key');
}

export function sendJson(res, statusCode, data, req = null) {
  if (!res || res.headersSent || res.writableEnded) return;
  setCorsHeaders(res, req);
  res.writeHead(statusCode, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(data));
}

export function sendError(res, statusCode, errorMessage, req = null) {
  sendJson(res, statusCode, { error: errorMessage }, req);
}

export function sendNoContent(res, req = null) {
  if (!res || res.headersSent || res.writableEnded) return;
  setCorsHeaders(res, req);
  res.writeHead(204);
  res.end();
}
