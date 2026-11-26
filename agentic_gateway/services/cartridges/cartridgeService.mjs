// Simple Domain — Universal Topic Cartridges Service (SRP)
// Cartuchos autocontenidos en models/cartridges/<id>/ con:
// - cartridge.json (manifiesto + role_prompt + metadatos LoRA opcionales)
// - knowledge.json / knowledge.kb.relic (índice léxico BM25 ligero en CPU)
// - adapter.lora.relic (opcional, validado por hidden_dim + num_layers + arch)

import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const CARTRIDGE_ID_REGEX = /^[a-z0-9_-]{1,64}$/;
export const MAX_INGEST_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_COMBINED_ROLE_PROMPT_CHARS = 1200;
export const MAX_GLOBAL_CONTEXT_CHARS = 1800;
export const GLOBAL_TOP_K = 4;

export function validateCartridgeId(id) {
  const raw = String(id || '').trim();
  if (!CARTRIDGE_ID_REGEX.test(raw)) {
    const err = new Error('ID de cartucho inválido. Usa solo minúsculas, números, guiones y guion bajo (^[a-z0-9_-]{1,64}$).');
    err.code = 'ERR_INVALID_CARTRIDGE_ID';
    err.httpStatus = 400;
    throw err;
  }
  return raw;
}

export function isLoraCompatible(cartridgeLora, modelMeta) {
  if (!cartridgeLora || !cartridgeLora.file || !modelMeta) return false;
  const reqHidden = Number(cartridgeLora.hidden_dim || 0);
  const reqLayers = Number(cartridgeLora.num_layers || 0);
  const modelHidden = Number(modelMeta.hiddenDim || modelMeta.hidden_dim || 0);
  const modelLayers = Number(modelMeta.numLayers || modelMeta.num_layers || 0);
  if (reqHidden <= 0 || reqLayers <= 0 || modelHidden <= 0 || modelLayers <= 0) return false;
  if (reqHidden !== modelHidden || reqLayers !== modelLayers) return false;
  if (cartridgeLora.arch && modelMeta.arch) {
    if (String(cartridgeLora.arch).toLowerCase() !== String(modelMeta.arch).toLowerCase()) return false;
  }
  return true;
}

function extractTextFromPdfBuffer(buffer) {
  // Extracción ligera de texto embebido en flujos PDF (sin dependencias externas).
  // Si el PDF es una imagen escaneada sin capa de texto, retornará cadena vacía.
  const raw = buffer.toString('latin1');
  const chunks = [];
  const tjMatches = raw.match(/\(([^()\\]{2,})\)\s*Tj/g) || [];
  for (const m of tjMatches) {
    const inner = m.slice(1, m.lastIndexOf(')'));
    const clean = inner.replace(/[^\x20-\x7E\xA0-\xFF\n\r\t]/g, ' ').trim();
    if (clean.length > 1) chunks.push(clean);
  }
  return chunks.join(' ').replace(/\s+/g, ' ').trim();
}

function chunkDocumentText(text, sourceName, maxChunkChars = 420) {
  const normalized = String(text || '').replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];
  const paragraphs = normalized.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  const chunks = [];
  let acc = '';
  for (const para of paragraphs) {
    if ((acc + '\n\n' + para).length <= maxChunkChars) {
      acc = acc ? `${acc}\n\n${para}` : para;
    } else {
      if (acc) chunks.push({ source: sourceName, text: acc });
      if (para.length <= maxChunkChars) {
        acc = para;
      } else {
        for (let i = 0; i < para.length; i += maxChunkChars) {
          chunks.push({ source: sourceName, text: para.slice(i, i + maxChunkChars) });
        }
        acc = '';
      }
    }
  }
  if (acc) chunks.push({ source: sourceName, text: acc });
  return chunks;
}

function tokenize(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9áéíóúñü\s]/gi, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2);
}

function scoreChunkBm25Lite(queryTokens, chunkText) {
  if (queryTokens.length === 0) return 0;
  const docTokens = tokenize(chunkText);
  if (docTokens.length === 0) return 0;
  const tf = new Map();
  for (const t of docTokens) tf.set(t, (tf.get(t) || 0) + 1);
  let score = 0;
  const k1 = 1.2;
  const b = 0.75;
  const avgLen = 60;
  for (const qt of queryTokens) {
    const f = tf.get(qt) || 0;
    if (f > 0) {
      score += (f * (k1 + 1)) / (f + k1 * (1 - b + b * (docTokens.length / avgLen)));
    }
  }
  return score;
}

export class CartridgeService {
  constructor({ modelsDir } = {}) {
    const defaultRoot = path.resolve(
      process.env.RELIC_MODELS_DIR ||
        path.join(process.env.RELIC_PROJECT_ROOT || path.resolve(__dirname, '..', '..', '..', '..', 'RELIC-project'), 'models')
    );
    this.modelsDir = path.resolve(modelsDir || defaultRoot);
    this.cartridgesRoot = path.join(this.modelsDir, 'cartridges');
  }

  async ensureRoot() {
    await fsp.mkdir(this.cartridgesRoot, { recursive: true });
  }

  resolveCartridgeDir(id) {
    const cleanId = validateCartridgeId(id);
    const dir = path.resolve(this.cartridgesRoot, cleanId);
    const rootWithSep = this.cartridgesRoot.endsWith(path.sep) ? this.cartridgesRoot : this.cartridgesRoot + path.sep;
    if (!dir.startsWith(rootWithSep)) {
      const err = new Error('Ruta de cartucho fuera del directorio permitido.');
      err.code = 'ERR_PATH_TRAVERSAL';
      err.httpStatus = 403;
      throw err;
    }
    return { cleanId, dir };
  }

  async listCartridges(activeModelMeta = null) {
    await this.ensureRoot();
    const entries = await fsp.readdir(this.cartridgesRoot, { withFileTypes: true }).catch(() => []);
    const list = [];
    for (const ent of entries) {
      if (!ent.isDirectory() || !CARTRIDGE_ID_REGEX.test(ent.name)) continue;
      const manifestPath = path.join(this.cartridgesRoot, ent.name, 'cartridge.json');
      try {
        const manifest = JSON.parse(await fsp.readFile(manifestPath, 'utf8'));
        const kbPath = path.join(this.cartridgesRoot, ent.name, 'knowledge.kb.json');
        let chunkCount = 0;
        try {
          const kb = JSON.parse(await fsp.readFile(kbPath, 'utf8'));
          chunkCount = Array.isArray(kb.chunks) ? kb.chunks.length : 0;
        } catch {
          chunkCount = 0;
        }
        list.push({
          ...manifest,
          id: ent.name,
          chunkCount,
          loraCompatible: isLoraCompatible(manifest.lora, activeModelMeta),
        });
      } catch {
        // Ignorar carpetas sin cartridge.json válido
      }
    }
    return list;
  }

  async createCartridge({ id, name, description = '', role_prompt = '', lora = null }) {
    await this.ensureRoot();
    const { cleanId, dir } = this.resolveCartridgeDir(id);
    await fsp.mkdir(dir, { recursive: true });
    const manifest = {
      id: cleanId,
      name: String(name || cleanId).trim().slice(0, 80),
      description: String(description || '').trim().slice(0, 300),
      role_prompt: String(role_prompt || '').trim().slice(0, 1200),
      sources: [],
      lora: lora && typeof lora === 'object'
        ? {
            file: String(lora.file || 'adapter.lora.relic'),
            hidden_dim: Number(lora.hidden_dim) || 0,
            num_layers: Number(lora.num_layers) || 0,
            arch: lora.arch ? String(lora.arch) : undefined,
            optional: true,
          }
        : null,
      updatedAt: new Date().toISOString(),
    };
    await fsp.writeFile(path.join(dir, 'cartridge.json'), JSON.stringify(manifest, null, 2), 'utf8');
    return manifest;
  }

  async deleteCartridge(id) {
    const { cleanId, dir } = this.resolveCartridgeDir(id);
    await fsp.rm(dir, { recursive: true, force: true });
    return { deleted: cleanId };
  }

  async ingestDocument(id, { filename = 'document.txt', content = '', base64Content = null }) {
    const { cleanId, dir } = this.resolveCartridgeDir(id);
    const manifestPath = path.join(dir, 'cartridge.json');
    let manifest;
    try {
      manifest = JSON.parse(await fsp.readFile(manifestPath, 'utf8'));
    } catch {
      const err = new Error(`El cartucho "${cleanId}" no existe.`);
      err.code = 'ERR_CARTRIDGE_NOT_FOUND';
      err.httpStatus = 404;
      throw err;
    }

    const safeName = path.basename(String(filename || 'document.txt')).slice(0, 120);
    const isPdf = safeName.toLowerCase().endsWith('.pdf');
    let extractedText = '';

    if (base64Content) {
      const buf = Buffer.from(String(base64Content), 'base64');
      if (buf.length > MAX_INGEST_BYTES) {
        const err = new Error(`El archivo excede el límite máximo de ${Math.round(MAX_INGEST_BYTES / (1024 * 1024))} MB.`);
        err.code = 'ERR_INGEST_TOO_LARGE';
        err.httpStatus = 413;
        throw err;
      }
      extractedText = isPdf ? extractTextFromPdfBuffer(buf) : buf.toString('utf8');
    } else {
      extractedText = String(content || '');
    }

    if (!extractedText.trim()) {
      const err = new Error(
        isPdf
          ? `El archivo PDF "${safeName}" no contiene capa de texto extraíble (parece ser una imagen escaneada sin OCR).`
          : `El documento "${safeName}" está vacío y no se puede indexar.`
      );
      err.code = isPdf ? 'ERR_EMPTY_OR_SCANNED_PDF' : 'ERR_EMPTY_DOCUMENT';
      err.httpStatus = 422;
      err.actionable = {
        code: err.code,
        title: isPdf ? 'PDF escaneado sin capa de texto (OCR)' : 'Documento vacío',
        explanation: err.message,
        recoveryAction: {
          type: 'none',
          label: isPdf ? 'Aplica OCR al PDF o súbelo como .txt / .md' : 'Sube un archivo con contenido de texto',
        },
        technicalDetails: `extractedChars=0; file=${safeName}`,
      };
      throw err;
    }

    const newChunks = chunkDocumentText(extractedText, safeName);
    const kbPath = path.join(dir, 'knowledge.kb.json');
    let existingChunks = [];
    try {
      const prev = JSON.parse(await fsp.readFile(kbPath, 'utf8'));
      if (Array.isArray(prev.chunks)) existingChunks = prev.chunks;
    } catch {
      existingChunks = [];
    }

    const mergedChunks = [...existingChunks.filter((c) => c.source !== safeName), ...newChunks];
    await fsp.writeFile(
      kbPath,
      JSON.stringify({ id: cleanId, updatedAt: new Date().toISOString(), chunks: mergedChunks }, null, 2),
      'utf8'
    );

    const sources = Array.from(new Set([...(manifest.sources || []), safeName]));
    manifest.sources = sources;
    manifest.updatedAt = new Date().toISOString();
    await fsp.writeFile(manifestPath, JSON.stringify(manifest, null, 2), 'utf8');

    return { id: cleanId, source: safeName, addedChunks: newChunks.length, totalChunks: mergedChunks.length };
  }

  /**
   * Compone role_prompts y contexto BM25 de múltiples cartuchos activos respetando
   * un presupuesto GLOBAL (Top-K global y tope de caracteres) para no saturar modelos 1.5B/3B.
   */
  async buildGlobalContext(cartridgeIds = [], query = '', {
    globalTopK = GLOBAL_TOP_K,
    maxRoleChars = MAX_COMBINED_ROLE_PROMPT_CHARS,
    maxContextChars = MAX_GLOBAL_CONTEXT_CHARS,
  } = {}) {
    const validIds = (Array.isArray(cartridgeIds) ? cartridgeIds : [])
      .map((c) => String(c || '').trim())
      .filter((c) => CARTRIDGE_ID_REGEX.test(c));
    if (validIds.length === 0) return { combinedRolePrompt: '', contextBlock: '', selectedChunks: [] };

    const roleParts = [];
    const candidateChunks = [];
    const qTokens = tokenize(query);

    for (const id of validIds) {
      const dir = path.join(this.cartridgesRoot, id);
      try {
        const manifest = JSON.parse(await fsp.readFile(path.join(dir, 'cartridge.json'), 'utf8'));
        if (manifest.role_prompt) roleParts.push(`[${manifest.name || id}]: ${manifest.role_prompt}`);
      } catch {
        continue;
      }
      try {
        const kb = JSON.parse(await fsp.readFile(path.join(dir, 'knowledge.kb.json'), 'utf8'));
        for (const ch of kb.chunks || []) {
          const score = scoreChunkBm25Lite(qTokens, ch.text);
          if (score > 0) {
            candidateChunks.push({ cartridgeId: id, source: ch.source, text: ch.text, score });
          }
        }
      } catch {
        // Sin KB compilada todavía
      }
    }

    // Presupuesto global de role_prompt
    const combinedRolePrompt = roleParts.join('\n').slice(0, maxRoleChars);

    // Top-K GLOBAL repartido entre todos los cartuchos activos (no Top-K por cada cartucho)
    candidateChunks.sort((a, b) => b.score - a.score);
    const selectedChunks = [];
    let usedChars = 0;
    for (const ch of candidateChunks) {
      if (selectedChunks.length >= globalTopK) break;
      const entry = `[${ch.cartridgeId}/${ch.source}]: ${ch.text}`;
      if (usedChars + entry.length > maxContextChars && selectedChunks.length > 0) break;
      selectedChunks.push(ch);
      usedChars += entry.length;
    }

    const contextBlock = selectedChunks
      .map((ch) => `[${ch.cartridgeId}/${ch.source}]: ${ch.text}`)
      .join('\n')
      .slice(0, maxContextChars);

    return { combinedRolePrompt, contextBlock, selectedChunks };
  }
}
