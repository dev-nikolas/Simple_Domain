// Simple Domain — Sandbox Seguro para Documentos (.docx, .pdf, .xlsx)
// Esquema JSON estricto, aislamiento en /tmp/relic_docs/<uuid>/ y enlaces HMAC con TTL.

import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { renderDocumentToFile } from './renderers/index.mjs';

export const DOC_TIMEOUT_MS = 20000;
export const DOC_MAX_BYTES = 10 * 1024 * 1024;
export const DOC_TTL_MS = 15 * 60 * 1000;
const VALID_DOC_ID_RE = /^[a-f0-9-]{8,64}$/i;
const MIME_TYPES = {
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  pdf: 'application/pdf',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};
const httpError = (statusCode, msg) => Object.assign(new Error(msg), { httpStatus: statusCode });
const isObj = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
export const getDocsRoot = () => process.env.RELIC_DOCS_DIR || '/tmp/relic_docs';
const DEV_EPHEMERAL_DOC_SECRET = crypto.randomBytes(32).toString('hex');
const getSigningSecret = () => {
  const configured = String(process.env.DOC_SIGNING_SECRET || process.env.CONTROL_PLANE_SECRET || '').trim();
  if (configured) return configured;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('DOC_SIGNING_SECRET requerido en producción (sin fallback inseguro).');
  }
  return DEV_EPHEMERAL_DOC_SECRET;
};

export function signDocumentToken(docId, exp) {
  return crypto.createHmac('sha256', getSigningSecret()).update(`${docId}:${exp}`).digest('hex');
}

function assertStr(val, field, { required = false, maxLen = 4000 } = {}) {
  if (val === undefined || val === null) {
    if (required) throw new Error(`Campo obligatorio faltante: ${field}`);
    return undefined;
  }
  if (typeof val !== 'string') throw new Error(`El campo '${field}' debe ser texto`);
  if (required && !val.trim()) throw new Error(`El campo '${field}' no puede estar vacío`);
  if (val.length > maxLen) throw new Error(`El campo '${field}' excede ${maxLen} caracteres`);
  return val;
}

function assertCell(val, field) {
  if (val === null || typeof val === 'string' || typeof val === 'number' || typeof val === 'boolean') {
    if (typeof val === 'number' && !Number.isFinite(val)) throw new Error(`Número no finito en ${field}`);
    return val;
  }
  throw new Error(`Valor no permitido en ${field} (solo primitivos)`);
}

function validateRows(rows, prefix) {
  if (!Array.isArray(rows)) throw new Error(`${prefix}.rows debe ser arreglo`);
  return rows.map((r, ri) => {
    if (!Array.isArray(r)) throw new Error(`${prefix}.rows[${ri}] debe ser arreglo`);
    return r.map((c, ci) => assertCell(c, `${prefix}.rows[${ri}][${ci}]`));
  });
}

function validateHeaders(headers, prefix) {
  if (headers === undefined) return [];
  if (!Array.isArray(headers)) throw new Error(`${prefix}.headers debe ser arreglo`);
  return headers.map((h, ci) => assertStr(String(h), `${prefix}.headers[${ci}]`, { maxLen: 200 }));
}

export function validateDocumentSpec(format, spec) {
  const fmt = String(format || '').trim().toLowerCase();
  if (!MIME_TYPES[fmt]) throw new Error(`Formato no soportado '${format}'. Usa: docx, pdf o xlsx.`);
  if (!isObj(spec)) throw new Error('El parámetro "spec" debe ser un objeto JSON estructurado.');
  const title = assertStr(spec.title, 'title', { required: true, maxLen: 200 });

  if (fmt === 'xlsx') {
    if (!Array.isArray(spec.sheets) || spec.sheets.length === 0 || spec.sheets.length > 30) {
      throw new Error('Excel requiere "sheets" como arreglo no vacío (1..30 hojas).');
    }
    const sheets = spec.sheets.map((s, i) => {
      if (!isObj(s)) throw new Error(`sheets[${i}] debe ser un objeto`);
      return {
        name: assertStr(s.name, `sheets[${i}].name`, { required: true, maxLen: 64 }),
        headers: validateHeaders(s.headers, `sheets[${i}]`),
        rows: validateRows(s.rows, `sheets[${i}]`),
      };
    });
    return { format: fmt, spec: { title, sheets } };
  }

  const subtitle = assertStr(spec.subtitle, 'subtitle', { maxLen: 300 });
  const author = assertStr(spec.author, 'author', { maxLen: 120 });
  const pageSize = spec.pageSize ? String(spec.pageSize).toUpperCase() : 'A4';
  if (pageSize !== 'A4' && pageSize !== 'LETTER') throw new Error('pageSize debe ser "A4" o "LETTER"');

  const rawSections = spec.sections ?? [];
  if (!Array.isArray(rawSections) || rawSections.length > 100) throw new Error('"sections" debe ser arreglo (máx 100)');
  const sections = rawSections.map((sec, i) => {
    if (!isObj(sec)) throw new Error(`sections[${i}] debe ser un objeto`);
    if (sec.paragraphs !== undefined && !Array.isArray(sec.paragraphs)) throw new Error(`sections[${i}].paragraphs debe ser arreglo`);
    if (sec.bullets !== undefined && !Array.isArray(sec.bullets)) throw new Error(`sections[${i}].bullets debe ser arreglo`);
    return {
      heading: assertStr(sec.heading, `sections[${i}].heading`, { required: true, maxLen: 200 }),
      paragraphs: (sec.paragraphs ?? []).map((p, pi) => assertStr(p, `sections[${i}].paragraphs[${pi}]`, { required: true, maxLen: 20000 })),
      bullets: (sec.bullets ?? []).map((b, bi) => assertStr(b, `sections[${i}].bullets[${bi}]`, { required: true, maxLen: 2000 })),
    };
  });

  const rawTables = spec.tables ?? [];
  if (!Array.isArray(rawTables) || rawTables.length > 50) throw new Error('"tables" debe ser arreglo (máx 50)');
  const tables = rawTables.map((tbl, i) => {
    if (!isObj(tbl)) throw new Error(`tables[${i}] debe ser un objeto`);
    if (!Array.isArray(tbl.headers)) throw new Error(`tables[${i}].headers debe ser arreglo`);
    return { headers: validateHeaders(tbl.headers, `tables[${i}]`), rows: validateRows(tbl.rows, `tables[${i}]`) };
  });

  return { format: fmt, spec: { title, subtitle, author, pageSize, sections, tables } };
}

async function renderWithTimeout(format, spec, outputPath) {
  let timer;
  try {
    await Promise.race([
      renderDocumentToFile(format, spec, outputPath),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(`Timeout (${DOC_TIMEOUT_MS}ms) renderizando documento`)), DOC_TIMEOUT_MS);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

export async function cleanupExpiredDocuments(docsRoot = getDocsRoot(), now = Date.now()) {
  let entries;
  try {
    entries = await fs.readdir(docsRoot, { withFileTypes: true });
  } catch (err) {
    if (err.code === 'ENOENT') return 0;
    throw err;
  }
  let removed = 0;
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const dirPath = path.join(docsRoot, entry.name);
    let expiresAt = 0;
    try {
      expiresAt = Number(JSON.parse(await fs.readFile(path.join(dirPath, 'meta.json'), 'utf8')).expiresAt) || 0;
    } catch (metaErr) {
      void metaErr;
      try { expiresAt = (await fs.stat(dirPath)).mtimeMs + DOC_TTL_MS; } catch (statErr) { void statErr; }
    }
    if (expiresAt > 0 && now >= expiresAt) {
      await fs.rm(dirPath, { recursive: true, force: true });
      removed++;
    }
  }
  return removed;
}

const cleanupTimer = setInterval(() => {
  cleanupExpiredDocuments().catch((err) => console.warn('[DocumentSandbox] Limpieza TTL:', err.message));
}, 5 * 60 * 1000);
if (typeof cleanupTimer.unref === 'function') cleanupTimer.unref();

export async function createDocumentInSandbox({ format, spec }) {
  const { format: fmt, spec: cleanSpec } = validateDocumentSpec(format, spec);
  const docsRoot = getDocsRoot();
  await cleanupExpiredDocuments(docsRoot).catch((err) => console.warn('[DocumentSandbox] Lazy cleanup:', err.message));

  const docId = crypto.randomUUID();
  const sandboxDir = path.join(docsRoot, docId);
  await fs.mkdir(sandboxDir, { recursive: true });

  const slug = cleanSpec.title.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 48);
  const filename = `${slug || 'documento'}.${fmt}`;
  const outputPath = path.join(sandboxDir, `document.${fmt}`);
  const specJson = JSON.stringify(cleanSpec);
  if (Buffer.byteLength(specJson, 'utf8') > 2 * 1024 * 1024) {
    await fs.rm(sandboxDir, { recursive: true, force: true });
    throw new Error('La especificación JSON excede el límite permitido (2 MB).');
  }

  try {
    await renderWithTimeout(fmt, cleanSpec, outputPath);
    const stat = await fs.stat(outputPath);
    if (stat.size <= 0 || stat.size > DOC_MAX_BYTES) throw new Error(`Tamaño inválido (${stat.size} bytes, máx ${DOC_MAX_BYTES}).`);

    const createdAt = Date.now();
    const expiresAt = createdAt + DOC_TTL_MS;
    const mimeType = MIME_TYPES[fmt];
    await fs.writeFile(path.join(sandboxDir, 'meta.json'), JSON.stringify({ docId, format: fmt, filename, mimeType, bytes: stat.size, createdAt, expiresAt }), 'utf8');

    const sig = signDocumentToken(docId, expiresAt);
    return { docId, format: fmt, filename, mimeType, bytes: stat.size, expiresAt, downloadUrl: `/v1/documents/download/${docId}?exp=${expiresAt}&sig=${sig}` };
  } catch (err) {
    await fs.rm(sandboxDir, { recursive: true, force: true }).catch((rmErr) => console.warn('[DocumentSandbox] Cleanup error:', rmErr.message));
    throw err;
  }
}

export async function verifyAndResolveDocument(docId, exp, sig) {
  const id = String(docId || '').trim();
  if (!VALID_DOC_ID_RE.test(id)) throw httpError(403, 'Identificador de documento inválido.');
  const expNum = Number(exp);
  const sigStr = String(sig || '').trim();
  if (!Number.isFinite(expNum) || !sigStr) throw httpError(403, 'Enlace inválido o firma faltante.');

  const provided = Buffer.from(sigStr, 'utf8');
  const expected = Buffer.from(signDocumentToken(id, expNum), 'utf8');
  if (provided.length !== expected.length || !crypto.timingSafeEqual(provided, expected)) {
    throw httpError(403, 'Firma de descarga inválida.');
  }

  const sandboxDir = path.join(getDocsRoot(), id);
  if (Date.now() > expNum) {
    await fs.rm(sandboxDir, { recursive: true, force: true }).catch((e) => console.warn('[DocumentSandbox] Expire cleanup:', e.message));
    throw httpError(410, 'El enlace de descarga ha expirado.');
  }

  let meta;
  try {
    meta = JSON.parse(await fs.readFile(path.join(sandboxDir, 'meta.json'), 'utf8'));
  } catch (err) {
    throw httpError(404, err.code === 'ENOENT' ? 'Documento no encontrado.' : 'Metadatos no disponibles.');
  }

  if (Date.now() > Number(meta.expiresAt || expNum)) {
    await fs.rm(sandboxDir, { recursive: true, force: true }).catch((e) => console.warn('[DocumentSandbox] Expire cleanup:', e.message));
    throw httpError(410, 'El documento ha expirado.');
  }

  const filePath = path.join(sandboxDir, `document.${meta.format}`);
  try {
    const stat = await fs.stat(filePath);
    if (stat.size > DOC_MAX_BYTES) throw httpError(403, 'Archivo excede el tamaño máximo.');
  } catch (err) {
    if (err.httpStatus) throw err;
    throw httpError(404, 'Archivo de documento no encontrado.');
  }

  return { filePath, filename: meta.filename, mimeType: meta.mimeType };
}
