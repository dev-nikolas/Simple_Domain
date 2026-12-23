// Simple Domain — Herramientas Precisas de Análisis de Documentos (Cero Prefill Masivo)
// BM25 puro en JS con caché por mtime, lectura acotada por líneas y métricas sin LLM.

import fs from 'node:fs/promises';
import path from 'node:path';
import { truncateOutput } from './namedTools.mjs';
import { isInsideRoot } from '../services/fs/RelicFileExplorerService.mjs';

const CHUNK_LINES = 24;
const CHUNK_OVERLAP = 4;
const MAX_DOC_BYTES = 10 * 1024 * 1024;
const MAX_CACHE_ENTRIES = 64;
const MAX_CACHE_BYTES = 64 * 1024 * 1024;
const CACHE_TTL_MS = 10 * 60 * 1000;
const indexCache = new Map();
let totalCacheBytes = 0;

export function clearDocCache() {
  indexCache.clear();
  totalCacheBytes = 0;
}

export function getDocCacheStats() {
  return { entries: indexCache.size, bytes: totalCacheBytes };
}

async function resolveDocPath(rawPath, workspaceRoot = process.cwd()) {
  const realRoot = await fs.realpath(path.resolve(workspaceRoot || process.cwd()));
  const rel = String(rawPath ?? '').trim();
  if (!rel || rel.includes('\0')) throw new Error('Parámetro "path" requerido.');
  const candidate = path.resolve(realRoot, rel);
  const resolved = await fs.realpath(candidate);
  if (!isInsideRoot(resolved, realRoot)) {
    throw new Error('Acceso denegado: documento fuera del workspace.');
  }
  return resolved;
}

function tokenize(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(/[^a-z0-9_]+/)
    .filter((t) => t.length >= 2);
}

async function getIndexedDoc(resolvedPath) {
  const stat = await fs.stat(resolvedPath);
  if (!stat.isFile()) {
    throw new Error('La ruta especificada no es un archivo regular.');
  }
  if (stat.size > MAX_DOC_BYTES) {
    throw new Error(`El documento excede el tamaño máximo permitido (${MAX_DOC_BYTES} bytes).`);
  }

  const now = Date.now();
  const cached = indexCache.get(resolvedPath);
  if (cached) {
    const expired = now - cached.createdAt > CACHE_TTL_MS;
    const unchanged = cached.mtimeMs === stat.mtimeMs && cached.size === stat.size;
    if (!expired && unchanged) {
      // Refresh LRU position
      indexCache.delete(resolvedPath);
      indexCache.set(resolvedPath, cached);
      return cached;
    }
    indexCache.delete(resolvedPath);
    totalCacheBytes = Math.max(0, totalCacheBytes - cached.estBytes);
  }

  const raw = await fs.readFile(resolvedPath, 'utf-8');
  const lines = raw.split(/\r?\n/);
  const chunks = [];
  const step = Math.max(1, CHUNK_LINES - CHUNK_OVERLAP);

  for (let i = 0; i < lines.length; i += step) {
    const slice = lines.slice(i, i + CHUNK_LINES);
    const text = slice.join('\n').trim();
    if (!text) continue;
    const tokens = tokenize(text);
    const tf = new Map();
    for (const tok of tokens) tf.set(tok, (tf.get(tok) || 0) + 1);
    chunks.push({
      startLine: i + 1,
      endLine: Math.min(lines.length, i + slice.length),
      text,
      tokens,
      tf,
    });
  }

  const df = new Map();
  let totalLen = 0;
  for (const c of chunks) {
    totalLen += c.tokens.length;
    for (const term of c.tf.keys()) {
      df.set(term, (df.get(term) || 0) + 1);
    }
  }

  const estBytes = Buffer.byteLength(raw, 'utf8') + chunks.length * 256 + totalLen * 16;
  const doc = {
    mtimeMs: stat.mtimeMs,
    size: stat.size,
    createdAt: now,
    estBytes,
    lines,
    chunks,
    df,
    avgDl: chunks.length > 0 ? totalLen / chunks.length : 1,
  };

  if (estBytes <= MAX_CACHE_BYTES) {
    while (indexCache.size > 0 && (indexCache.size >= MAX_CACHE_ENTRIES || totalCacheBytes + estBytes > MAX_CACHE_BYTES)) {
      const oldestKey = indexCache.keys().next().value;
      const oldest = indexCache.get(oldestKey);
      indexCache.delete(oldestKey);
      totalCacheBytes = Math.max(0, totalCacheBytes - (oldest?.estBytes || 0));
    }
    indexCache.set(resolvedPath, doc);
    totalCacheBytes += estBytes;
  }
  return doc;
}

export async function docSearchTool(args = {}, { workspaceRoot = process.cwd() } = {}) {
  const t0 = Date.now();
  try {
    const resolved = await resolveDocPath(args.path, workspaceRoot);
    const query = String(args.query ?? '').trim();
    if (!query) throw new Error('Parámetro "query" requerido.');
    const topK = Math.max(1, Math.min(5, Number(args.top_k) || 4));

    const doc = await getIndexedDoc(resolved);
    const qTerms = [...new Set(tokenize(query))];
    if (qTerms.length === 0) throw new Error('La consulta no contiene términos válidos.');

    const N = doc.chunks.length || 1;
    const k1 = 1.5;
    const b = 0.75;

    const scored = doc.chunks
      .map((c) => {
        let score = 0;
        const dl = c.tokens.length || 1;
        for (const term of qTerms) {
          const f = c.tf.get(term) || 0;
          if (f === 0) continue;
          const n = doc.df.get(term) || 0;
          const idf = Math.log(1 + (N - n + 0.5) / (n + 0.5));
          score += idf * ((f * (k1 + 1)) / (f + k1 * (1 - b + b * (dl / doc.avgDl))));
        }
        return { ...c, score };
      })
      .filter((c) => c.score > 0)
      .sort((a, b2) => b2.score - a.score)
      .slice(0, topK);

    if (scored.length === 0) {
      return {
        status: 'done',
        output: `Sin coincidencias BM25 para "${query}" en ${args.path}.`,
        truncated: false,
        ms: Date.now() - t0,
      };
    }

    const formatted = scored
      .map((c, idx) => `--- Fragmento ${idx + 1} [L${c.startLine}-L${c.endLine}] (BM25: ${c.score.toFixed(2)}) ---\n${c.text}`)
      .join('\n\n');
    const { text, truncated } = truncateOutput(formatted);
    return { status: 'done', output: text, truncated, ms: Date.now() - t0 };
  } catch (err) {
    return { status: 'error', output: `Error en doc_search: ${err.message}`, truncated: false, ms: Date.now() - t0 };
  }
}

export async function docReadSectionTool(args = {}, { workspaceRoot = process.cwd() } = {}) {
  const t0 = Date.now();
  try {
    const resolved = await resolveDocPath(args.path, workspaceRoot);
    const doc = await getIndexedDoc(resolved);
    const start = Math.max(1, Number(args.start_line) || 1);
    const end = Math.min(doc.lines.length, Math.max(start, Number(args.end_line) || start + 79));
    const clampedEnd = Math.min(end, start + 149);
    const slice = doc.lines
      .slice(start - 1, clampedEnd)
      .map((line, i) => `${start + i}: ${line}`)
      .join('\n');
    const { text, truncated } = truncateOutput(slice || '(sección vacía)');
    return { status: 'done', output: text, truncated, ms: Date.now() - t0 };
  } catch (err) {
    return { status: 'error', output: `Error en doc_read_section: ${err.message}`, truncated: false, ms: Date.now() - t0 };
  }
}

export async function docStatsTool(args = {}, { workspaceRoot = process.cwd() } = {}) {
  const t0 = Date.now();
  try {
    const resolved = await resolveDocPath(args.path, workspaceRoot);
    const doc = await getIndexedDoc(resolved);
    const headings = [];
    for (let i = 0; i < doc.lines.length && headings.length < 30; i++) {
      const line = doc.lines[i].trim();
      if (/^#{1,4}\s+/.test(line)) {
        headings.push(`L${i + 1}: ${line}`);
      }
    }
    const words = doc.lines.reduce((acc, l) => acc + (l.trim() ? l.trim().split(/\s+/).length : 0), 0);
    const summary = [
      `Archivo: ${args.path}`,
      `Tamaño: ${(doc.size / 1024).toFixed(1)} KB | Líneas: ${doc.lines.length} | Palabras: ${words} | Bloques BM25: ${doc.chunks.length}`,
      headings.length > 0 ? `Encabezados:\n${headings.join('\n')}` : 'Encabezados: (ninguno detectado)',
    ].join('\n');
    const { text, truncated } = truncateOutput(summary);
    return { status: 'done', output: text, truncated, ms: Date.now() - t0 };
  } catch (err) {
    return { status: 'error', output: `Error en doc_stats: ${err.message}`, truncated: false, ms: Date.now() - t0 };
  }
}
