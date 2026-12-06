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

  // ---------------------------------------------------------------------------
  // MoC bank management (per model)
  // ---------------------------------------------------------------------------

  _validateModelId(modelId) {
    const raw = String(modelId || '').trim();
    if (!/^[A-Za-z0-9._-]{1,128}$/.test(raw)) {
      const err = new Error('ID de modelo inválido para banco MoC.');
      err.code = 'ERR_INVALID_MODEL_ID';
      err.httpStatus = 400;
      throw err;
    }
    return raw;
  }

  async _assertRealpathInsideModels(targetPath) {
    const root = path.resolve(this.modelsDir);
    const rootReal = await fsp.realpath(root).catch(() => root);
    const targetReal = await fsp.realpath(targetPath).catch(() => null);
    // For non-existent target (new bank), validate parent dir realpath.
    const candidate = targetReal || path.resolve(targetPath);
    const parentReal = targetReal ? null : await fsp.realpath(path.dirname(candidate)).catch(() => null);
    const effective = targetReal || parentReal || candidate;
    const rootWithSep = rootReal.endsWith(path.sep) ? rootReal : rootReal + path.sep;
    if (effective !== rootReal && !effective.startsWith(rootWithSep)) {
      const err = new Error('Ruta real fuera del volumen de modelos permitido.');
      err.code = 'ERR_PATH_TRAVERSAL';
      err.httpStatus = 403;
      throw err;
    }
    return effective;
  }

  resolveModelDir(modelId) {
    const cleanModel = this._validateModelId(modelId);
    const dir = path.resolve(this.modelsDir, cleanModel);
    const rootWithSep = this.modelsDir.endsWith(path.sep) ? this.modelsDir : this.modelsDir + path.sep;
    if (!dir.startsWith(rootWithSep)) {
      const err = new Error('Ruta de modelo fuera del directorio permitido.');
      err.code = 'ERR_PATH_TRAVERSAL';
      err.httpStatus = 403;
      throw err;
    }
    return { cleanModel, dir };
  }

  async readMocBank(modelId) {
    const { cleanModel, dir } = this.resolveModelDir(modelId);
    const bankPath = path.join(dir, 'moc_bank.json');
    await this._assertRealpathInsideModels(path.dirname(bankPath));
    try {
      const raw = await fsp.readFile(bankPath, 'utf8');
      const bank = JSON.parse(raw);
      return { cleanModel, dir, bankPath, bank, exists: true };
    } catch (err) {
      if (err && err.code === 'ENOENT') {
        return {
          cleanModel,
          dir,
          bankPath,
          exists: false,
          bank: {
            model: cleanModel,
            gate_dim: null,
            default_top_k: 2,
            eta_max: 0.15,
            W_gate: null,
            gate_bias: null,
            cartridges: [],
            updatedAt: null,
          },
        };
      }
      const e = new Error(`No se pudo leer moc_bank.json para "${cleanModel}": ${err.message}`);
      e.code = 'ERR_MOC_BANK_READ';
      e.httpStatus = 500;
      throw e;
    }
  }

  async _writeMocBankAtomic(bankPath, bank) {
    await this._assertRealpathInsideModels(path.dirname(bankPath));
    const tmp = `${bankPath}.tmp.${process.pid}.${Date.now()}.${Math.random().toString(16).slice(2)}`;
    const payload = JSON.stringify(bank, null, 2);
    await fsp.mkdir(path.dirname(bankPath), { recursive: true });
    await fsp.writeFile(tmp, payload, 'utf8');
    await fsp.rename(tmp, bankPath);
  }

  _normalizeModelMeta(modelMeta) {
    const m = modelMeta && typeof modelMeta === 'object' ? modelMeta : {};
    const hiddenDim = Number(m.hidden_dim ?? m.hiddenDim ?? m.gate_dim ?? 0) || 0;
    const numLayers = Number(m.num_layers ?? m.numLayers ?? 0) || 0;
    const arch = m.arch ? String(m.arch) : null;
    return { hiddenDim, numLayers, arch };
  }

  async _resolveModelMeta(modelId, modelMetaInput) {
    const explicit = this._normalizeModelMeta(modelMetaInput);
    if (explicit.hiddenDim > 0 || explicit.numLayers > 0 || explicit.arch) return explicit;

    // Best-effort: read model.json / manifest.json / settings.json in model dir
    const { dir } = this.resolveModelDir(modelId);
    const candidates = ['model.json', 'manifest.json', 'settings.json', 'config.json'];
    for (const name of candidates) {
      try {
        const obj = JSON.parse(await fsp.readFile(path.join(dir, name), 'utf8'));
        const meta = this._normalizeModelMeta(obj);
        if (meta.hiddenDim > 0 || meta.numLayers > 0 || meta.arch) return meta;
      } catch {
        // ignore
      }
    }
    return { hiddenDim: 0, numLayers: 0, arch: null };
  }

  _validateCartridgeLoraForActivation(manifest, modelMeta) {
    const lora = manifest?.lora;
    if (!lora || typeof lora !== 'object') {
      const err = new Error(`El cartucho "${manifest?.id || '?'}" no tiene metadatos LoRA para activar en banco MoC.`);
      err.code = 'ERR_LORA_METADATA_MISSING';
      err.httpStatus = 422;
      throw err;
    }

    const hidden = Number(lora.hidden_dim || 0);
    const layers = Number(lora.num_layers || 0);
    const rank = Number(lora.rank || 0);
    const target = lora.target ? String(lora.target).toLowerCase() : '';
    const arch = lora.arch ? String(lora.arch).toLowerCase() : '';

    if (hidden <= 0 || layers <= 0) {
      const err = new Error(`Cartucho "${manifest.id}" incompatible: dims LoRA inválidas (hidden_dim/num_layers).`);
      err.code = 'ERR_LORA_INCOMPATIBLE_DIMS';
      err.httpStatus = 422;
      throw err;
    }
    if (!Number.isFinite(rank) || rank <= 0) {
      const err = new Error(`Cartucho "${manifest.id}" incompatible: rank LoRA inválido.`);
      err.code = 'ERR_LORA_INCOMPATIBLE_RANK';
      err.httpStatus = 422;
      throw err;
    }
    // Target must be lm_head-compatible for MoC bank loader (or explicitly declared lm_head/output).
    if (target && !(target === 'lm_head' || target === 'output' || target.includes('lm_head'))) {
      const err = new Error(`Cartucho "${manifest.id}" incompatible: target "${lora.target}" no es compatible con banco MoC (se espera lm_head).`);
      err.code = 'ERR_LORA_INCOMPATIBLE_TARGET';
      err.httpStatus = 422;
      throw err;
    }

    // Model compatibility when model meta is known.
    if (modelMeta.hiddenDim > 0 && hidden !== modelMeta.hiddenDim) {
      const err = new Error(`Cartucho "${manifest.id}" incompatible con modelo: hidden_dim cartucho=${hidden} != modelo=${modelMeta.hiddenDim}.`);
      err.code = 'ERR_LORA_INCOMPATIBLE_MODEL';
      err.httpStatus = 422;
      throw err;
    }
    if (modelMeta.numLayers > 0 && layers !== modelMeta.numLayers) {
      const err = new Error(`Cartucho "${manifest.id}" incompatible con modelo: num_layers cartucho=${layers} != modelo=${modelMeta.numLayers}.`);
      err.code = 'ERR_LORA_INCOMPATIBLE_MODEL';
      err.httpStatus = 422;
      throw err;
    }
    if (modelMeta.arch && arch && arch !== String(modelMeta.arch).toLowerCase()) {
      const err = new Error(`Cartucho "${manifest.id}" incompatible con modelo: arch cartucho=${lora.arch} != modelo=${modelMeta.arch}.`);
      err.code = 'ERR_LORA_INCOMPATIBLE_MODEL';
      err.httpStatus = 422;
      throw err;
    }

    return { hidden, layers, rank, target: target || 'lm_head', arch: lora.arch || null };
  }

  async _loadCartridgeManifest(cartridgeId) {
    const { cleanId, dir } = this.resolveCartridgeDir(cartridgeId);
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
    manifest.id = cleanId;
    return { cleanId, dir, manifestPath, manifest };
  }

  async activateCartridgeForModel(cartridgeId, { modelId, model = null, modelMeta = null, cartridgePath = null, gate_dim = null, default_top_k = null, eta_max = null } = {}) {
    const { cleanModel, dir: modelDir } = this.resolveModelDir(modelId || model);
    const { cleanId, dir: cartDir, manifest } = await this._loadCartridgeManifest(cartridgeId);
    const resolvedModelMeta = await this._resolveModelMeta(cleanModel, modelMeta);
    const loraInfo = this._validateCartridgeLoraForActivation(manifest, resolvedModelMeta);

    // Ensure adapter file exists (default adapter.lora.relic)
    const adapterFile = String(manifest?.lora?.file || 'adapter.lora.relic');
    const adapterAbs = path.resolve(cartDir, adapterFile);
    const cartRoot = cartDir.endsWith(path.sep) ? cartDir : cartDir + path.sep;
    if (!adapterAbs.startsWith(cartRoot)) {
      const err = new Error('Ruta de adapter fuera del cartucho.');
      err.code = 'ERR_PATH_TRAVERSAL';
      err.httpStatus = 403;
      throw err;
    }
    try {
      await fsp.access(adapterAbs);
    } catch {
      const err = new Error(`El cartucho "${cleanId}" no tiene adapter LoRA (${adapterFile}).`);
      err.code = 'ERR_LORA_ADAPTER_MISSING';
      err.httpStatus = 422;
      throw err;
    }

    const { bank, bankPath } = await this.readMocBank(cleanModel);
    if (!bank || typeof bank !== 'object') {
      const err = new Error('moc_bank.json inválido.');
      err.code = 'ERR_MOC_BANK_INVALID';
      err.httpStatus = 500;
      throw err;
    }
    bank.model = cleanModel;
    if (gate_dim != null && Number(gate_dim) > 0) bank.gate_dim = Number(gate_dim);
    if (bank.gate_dim == null && resolvedModelMeta.hiddenDim > 0) bank.gate_dim = resolvedModelMeta.hiddenDim;
    if (bank.gate_dim == null && loraInfo.hidden > 0) bank.gate_dim = loraInfo.hidden;
    if (default_top_k != null && Number(default_top_k) > 0) bank.default_top_k = Number(default_top_k);
    if (eta_max != null && Number(eta_max) > 0) bank.eta_max = Number(eta_max);
    if (!Array.isArray(bank.cartridges)) bank.cartridges = [];

    // Model-level consistency against existing bank gate_dim
    if (bank.gate_dim && Number(bank.gate_dim) !== loraInfo.hidden) {
      const err = new Error(`Cartucho "${cleanId}" incompatible con banco del modelo (gate_dim/hidden_dim banco=${bank.gate_dim} != cartucho=${loraInfo.hidden}).`);
      err.code = 'ERR_LORA_INCOMPATIBLE_MODEL';
      err.httpStatus = 422;
      throw err;
    }

    const relOrAbs = cartridgePath ? String(cartridgePath) : adapterAbs;
    const nextEntry = {
      id: cleanId,
      name: String(manifest.name || cleanId),
      path: relOrAbs,
      enabled: true,
      rank: loraInfo.rank,
      hidden_dim: loraInfo.hidden,
      num_layers: loraInfo.layers,
      arch: loraInfo.arch || undefined,
      target: loraInfo.target,
    };

    const idx = bank.cartridges.findIndex((c) => String(c?.id || c?.name || '') === cleanId);
    if (idx >= 0) bank.cartridges[idx] = { ...bank.cartridges[idx], ...nextEntry };
    else bank.cartridges.push(nextEntry);
    bank.updatedAt = new Date().toISOString();

    await this._writeMocBankAtomic(bankPath, bank);
    return { ok: true, model: cleanModel, bankPath, cartridge: nextEntry, bank };
  }

  async deactivateCartridgeForModel(cartridgeId, { modelId, model = null } = {}) {
    const { cleanModel } = this.resolveModelDir(modelId || model);
    const cleanId = validateCartridgeId(cartridgeId);
    const { bank, bankPath, exists } = await this.readMocBank(cleanModel);
    if (!exists) {
      const err = new Error(`No existe moc_bank.json para el modelo "${cleanModel}".`);
      err.code = 'ERR_MOC_BANK_NOT_FOUND';
      err.httpStatus = 404;
      throw err;
    }
    if (!Array.isArray(bank.cartridges)) bank.cartridges = [];
    const idx = bank.cartridges.findIndex((c) => String(c?.id || c?.name || '') === cleanId);
    if (idx < 0) {
      const err = new Error(`El cartucho "${cleanId}" no está registrado en el banco del modelo "${cleanModel}".`);
      err.code = 'ERR_MOC_BANK_ENTRY_NOT_FOUND';
      err.httpStatus = 404;
      throw err;
    }
    bank.cartridges[idx] = { ...bank.cartridges[idx], enabled: false };
    // Keep entry for auditability but regenerate bank; loader will ignore? our bank is for gateway management.
    // Also provide a filtered "active" view by removing disabled entries from cartridges list written for C loader?
    // C loader does not understand "enabled"; safer to remove disabled entries from the file used by C.
    bank.cartridges = bank.cartridges.filter((c) => String(c?.id || c?.name || '') !== cleanId || c.enabled === true);
    // But we just set it false and filtered it out - so it removes it. That is clean.
    // However keep explicit disabled record not needed; removal is unambiguous.
    // Rebuild: remove the deactivated cartridge.
    // (above line already removed it)
    // Ensure we actually removed: re-read logic
    bank.updatedAt = new Date().toISOString();
    await this._writeMocBankAtomic(bankPath, bank);
    return { ok: true, model: cleanModel, bankPath, cartridgeId: cleanId, bank };
  }

  async toggleCartridgeForModel(cartridgeId, { modelId, model = null, enabled, ...rest } = {}) {
    const wantEnabled = Boolean(enabled);
    if (wantEnabled) {
      return this.activateCartridgeForModel(cartridgeId, { modelId, model, ...rest });
    }
    return this.deactivateCartridgeForModel(cartridgeId, { modelId, model });
  }

  async getMocBank(modelId) {
    const { cleanModel, bankPath, bank, exists } = await this.readMocBank(modelId);
    return { ok: true, model: cleanModel, bankPath, exists, bank };
  }
}
