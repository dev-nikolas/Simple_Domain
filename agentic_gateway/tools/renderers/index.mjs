// Pure-Node Document Renderers Entrypoint (.docx, .xlsx, .pdf)

import fs from 'node:fs/promises';
import { renderDocxBuffer } from './docxRenderer.mjs';
import { renderXlsxBuffer } from './xlsxRenderer.mjs';
import { renderPdfBuffer } from './pdfRenderer.mjs';

const RENDERERS = {
  docx: renderDocxBuffer,
  xlsx: renderXlsxBuffer,
  pdf: renderPdfBuffer,
};

/**
 * Render a structured document specification to an in-memory Buffer.
 * @param {'docx' | 'xlsx' | 'pdf'} format
 * @param {object} spec
 * @returns {Buffer}
 */
export function renderDocumentBuffer(format, spec) {
  const fmt = String(format || '').trim().toLowerCase();
  const renderer = RENDERERS[fmt];
  if (!renderer) {
    throw new Error(`Unsupported document format: ${format}`);
  }
  if (!spec || typeof spec !== 'object' || Array.isArray(spec)) {
    throw new Error('Document spec must be an object');
  }
  return renderer(spec);
}

/**
 * Render a structured document specification directly to a file on disk.
 * @param {'docx' | 'xlsx' | 'pdf'} format
 * @param {object} spec
 * @param {string} outPath
 * @returns {Promise<number>} bytes written
 */
export async function renderDocumentToFile(format, spec, outPath) {
  const buf = renderDocumentBuffer(format, spec);
  await fs.writeFile(outPath, buf);
  return buf.length;
}
