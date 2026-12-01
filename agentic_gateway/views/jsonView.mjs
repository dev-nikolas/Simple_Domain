// Simple Domain — JSON View / Serializer
// Principio de Responsabilidad Única (SRP): Serialización y encabezados HTTP/CORS con validación de Origin local.

const LOCAL_ORIGIN_RE = /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/i;

export function isAllowedLocalOrigin(origin) {
  if (!origin) return true;
  return LOCAL_ORIGIN_RE.test(String(origin).trim());
}

export function setCorsHeaders(res, req = null) {
  const origin = req?.headers?.origin ? String(req.headers.origin).trim() : '';
  if (origin) {
    if (isAllowedLocalOrigin(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
    }
  } else {
    res.setHeader('Access-Control-Allow-Origin', 'http://127.0.0.1:5173');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-User-Id');
}

export function sendJson(res, statusCode, data, req = null) {
  setCorsHeaders(res, req);
  res.writeHead(statusCode, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(data));
}

export function sendError(res, statusCode, errorMessage, req = null) {
  sendJson(res, statusCode, { error: errorMessage }, req);
}

export function sendNoContent(res, req = null) {
  setCorsHeaders(res, req);
  res.writeHead(204);
  res.end();
}
