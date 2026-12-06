// Simple Domain — Harness Pack Loader (read-only, offline-promoted artifacts)
// Carga el pack activo via active.json (puntero atomico). Nunca se ejecuta en el hot path LLM;
// solo lectura de archivos/config en memoria al arranque o reload explicito.
import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const DEFAULT_MAX_PACK_TOKENS = 1500;
const DEFAULT_MAX_SKILL_CHARS = 4000;

export function estimateTokens(text) {
  const value = String(text || '');
  if (!value) return 0;
  // Heuristica conservadora (~4 chars/token) para gate offline/loader.
  return Math.ceil(value.length / 4);
}

function normalizeStringArray(value) {
  if (!Array.isArray(value)) return [];
  return value.map((v) => String(v || '').trim()).filter(Boolean);
}

function stableSortSkills(skills) {
  return [...skills].sort((a, b) => {
    const da = a.isDefault ? 1 : 0;
    const db = b.isDefault ? 1 : 0;
    if (db !== da) return db - da; // isDefault DESC
    const sa = String(a.slug || a.name || '');
    const sb = String(b.slug || b.name || '');
    return sa < sb ? -1 : sa > sb ? 1 : 0;
  });
}

async function readJsonIfExists(filePath) {
  try {
    const raw = await fs.readFile(filePath, 'utf8');
    return JSON.parse(raw);
  } catch (err) {
    if (err?.code === 'ENOENT') return null;
    throw err;
  }
}

async function readTextIfExists(filePath) {
  try {
    return await fs.readFile(filePath, 'utf8');
  } catch (err) {
    if (err?.code === 'ENOENT') return null;
    throw err;
  }
}

function parseSkillMarkdown(rawContent, relPath) {
  const content = String(rawContent || '').trim();
  const defaultSlug = relPath.replace(/\\/g, '/').replace(/\/SKILL\.md$/i, '').replace(/\.md$/i, '');
  let name = defaultSlug;
  let description = '';
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (trimmed.startsWith('#')) {
      if (name === defaultSlug) {
        name = trimmed.replace(/^#+\s*/, '').replace(/^Skill:\s*/i, '').trim() || defaultSlug;
      }
      continue;
    }
    if (!description && !trimmed.startsWith('```') && !trimmed.startsWith('---')) {
      description = trimmed.slice(0, 240);
      break;
    }
  }
  return {
    slug: defaultSlug,
    name,
    description: description || name,
    instructionsMd: content,
    allowedModels: ['*'],
    isDefault: true,
    source: 'harness_pack',
  };
}

async function collectMarkdownFiles(dir) {
  const results = [];
  let entries = [];
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch (err) {
    if (err?.code === 'ENOENT') return results;
    throw err;
  }
  entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) results.push(...(await collectMarkdownFiles(fullPath)));
    else if (entry.isFile() && entry.name.toLowerCase().endsWith('.md')) results.push(fullPath);
  }
  return results;
}

function sha256(text) {
  return crypto.createHash('sha256').update(String(text || ''), 'utf8').digest('hex');
}

export class HarnessPackLoader {
  constructor({
    enabled = false,
    packsDir,
    activePointerFile = 'active.json',
    maxPackTokens = DEFAULT_MAX_PACK_TOKENS,
    maxSkillChars = DEFAULT_MAX_SKILL_CHARS,
    logger = console,
  } = {}) {
    this.enabled = Boolean(enabled);
    this.packsDir = path.resolve(packsDir || path.resolve(process.cwd(), 'harness_packs'));
    this.activePointerPath = path.join(this.packsDir, activePointerFile);
    this.maxPackTokens = Number.isFinite(Number(maxPackTokens)) ? Number(maxPackTokens) : DEFAULT_MAX_PACK_TOKENS;
    this.maxSkillChars = Number.isFinite(Number(maxSkillChars)) ? Number(maxSkillChars) : DEFAULT_MAX_SKILL_CHARS;
    this.logger = logger;
    this._cache = { loadedAt: 0, pack: null, error: null, pointerMtimeMs: null, fingerprint: null };
  }

  get packsRoot() { return this.packsDir; }
  get activePointer() { return this.activePointerPath; }

  _pointerMtimeMs() {
    try { return fsSync.statSync(this.activePointerPath).mtimeMs; } catch { return null; }
  }

  async load({ force = false } = {}) {
    if (!this.enabled) {
      this._cache = { loadedAt: Date.now(), pack: null, error: null, pointerMtimeMs: null, fingerprint: null };
      return null;
    }
    const pointerMtimeMs = this._pointerMtimeMs();
    if (!force && this._cache.loadedAt && this._cache.pointerMtimeMs === pointerMtimeMs) {
      return this._cache.pack;
    }
    try {
      const pack = await this._readActivePack();
      this._cache = { loadedAt: Date.now(), pack, error: null, pointerMtimeMs, fingerprint: pack?.fingerprint || null };
      if (pack) this.logger.info?.(`[HarnessPack] Cargado ${pack.manifest.id} v${pack.manifest.version} (${pack.tokenEstimate} tok est.)`);
      else this.logger.info?.('[HarnessPack] Sin pack activo (active.json ausente o inválido)');
      return pack;
    } catch (err) {
      this._cache = { loadedAt: Date.now(), pack: null, error: err?.message || String(err), pointerMtimeMs, fingerprint: null };
      this.logger.warn?.(`[HarnessPack] Error cargando pack: ${this._cache.error}`);
      return null;
    }
  }

  async reload() { return this.load({ force: true }); }

  getActivePack() { return this.enabled ? this._cache.pack : null; }
  getStatus() {
    return {
      enabled: this.enabled,
      packsDir: this.packsDir,
      activePointer: this.activePointerPath,
      loadedAt: this._cache.loadedAt || null,
      error: this._cache.error,
      active: this._cache.pack ? {
        id: this._cache.pack.manifest.id,
        version: this._cache.pack.manifest.version,
        modelFamily: this._cache.pack.manifest.model_family || null,
        tokenEstimate: this._cache.pack.tokenEstimate,
        fingerprint: this._cache.pack.fingerprint,
      } : null,
    };
  }

  async _readActivePack() {
    const pointer = await readJsonIfExists(this.activePointerPath);
    if (!pointer || typeof pointer !== 'object') return null;
    const version = String(pointer.version || '').trim();
    const packDirRel = String(pointer.pack_dir || pointer.packDir || '').trim();
    if (!version || !packDirRel) return null;

    const packDir = path.resolve(this.packsDir, packDirRel);
    const packsRoot = path.resolve(this.packsDir);
    if (!packDir.startsWith(packsRoot + path.sep) && packDir !== packsRoot) {
      throw new Error(`pack_dir fuera de packsDir: ${packDirRel}`);
    }

    const manifest = await readJsonIfExists(path.join(packDir, 'manifest.json'));
    if (!manifest || typeof manifest !== 'object') throw new Error(`manifest.json ausente o inválido en ${packDirRel}`);
    this._validateManifest(manifest, version);

    const systemPrompt = String((await readTextIfExists(path.join(packDir, 'system_prompt.md'))) || '').trim();
    const toolGuidance = String((await readTextIfExists(path.join(packDir, 'tool_guidance.md'))) || '').trim();
    const guardrails = (await readJsonIfExists(path.join(packDir, 'guardrails.json'))) || {};
    const memoryPolicy = (await readJsonIfExists(path.join(packDir, 'memory_policy.json'))) || {};
    const pluginsMcp = (await readJsonIfExists(path.join(packDir, 'plugins_mcp.json'))) || {};
    const evalReport = (await readJsonIfExists(path.join(packDir, 'eval_report.json'))) || null;

    const skillsDir = path.join(packDir, 'skills');
    const skillFiles = await collectMarkdownFiles(skillsDir);
    const skills = stableSortSkills(
      await Promise.all(skillFiles.map(async (filePath) => parseSkillMarkdown(await fs.readFile(filePath, 'utf8'), path.relative(skillsDir, filePath))))
    );

    // Ensamble determinista del bloque inmutable (prefijo estable para KV cache).
    const immutableBlock = this._buildImmutableBlock({ systemPrompt, toolGuidance, skills });
    const tokenEstimate = estimateTokens(immutableBlock.text);
    const maxPackTokens = Number.isFinite(Number(manifest.max_pack_tokens))
      ? Number(manifest.max_pack_tokens)
      : this.maxPackTokens;
    if (tokenEstimate > maxPackTokens) {
      throw new Error(`Harness pack excede max_pack_tokens (${tokenEstimate} > ${maxPackTokens})`);
    }

    const fingerprint = sha256(JSON.stringify({
      id: manifest.id, version: manifest.version, pack_dir: packDirRel,
      immutable_sha256: sha256(immutableBlock.text),
      guardrails_sha256: sha256(JSON.stringify(guardrails)),
      plugins_sha256: sha256(JSON.stringify(pluginsMcp)),
    }));

    return {
      manifest: { ...manifest, max_pack_tokens: maxPackTokens },
      packDir,
      packDirRel,
      pointer,
      systemPrompt,
      toolGuidance,
      guardrails,
      memoryPolicy,
      pluginsMcp,
      skills,
      immutableBlock,
      evalReport,
      tokenEstimate,
      fingerprint,
      loadedAt: new Date().toISOString(),
    };
  }

  _validateManifest(manifest, pointerVersion) {
    const id = String(manifest.id || '').trim();
    const version = String(manifest.version || '').trim();
    if (!id) throw new Error('manifest.id es requerido');
    if (!version) throw new Error('manifest.version es requerido');
    if (version !== pointerVersion) {
      throw new Error(`manifest.version (${version}) no coincide con active.json version (${pointerVersion})`);
    }
    const schema = String(manifest.schema || 'harness_pack.v1').trim();
    if (schema !== 'harness_pack.v1') throw new Error(`schema no soportado: ${schema}`);
  }

  _buildImmutableBlock({ systemPrompt, toolGuidance, skills }) {
    // ORDEN FIJO (prefijo estable): system_prompt -> tool_guidance -> skills default ordenadas.
    const parts = [];
    if (systemPrompt) parts.push(systemPrompt.trim());
    if (toolGuidance) parts.push(`## Tool Guidance (Harness Pack)\n${toolGuidance.trim()}`);

    const openTag = '<relic_skills source="harness_pack">\n';
    const closeTag = '\n</relic_skills>';
    const budget = Math.max(0, this.maxSkillChars - openTag.length - closeTag.length);
    const blocks = [];
    let used = 0;
    for (const skill of stableSortSkills(skills)) {
      const title = String(skill.name || skill.slug || 'skill').trim();
      const body = String(skill.instructionsMd || skill.description || '').trim();
      const entry = body ? `### ${title}\n${body}` : `### ${title}`;
      const sep = blocks.length > 0 ? '\n\n' : '';
      if (used + sep.length + entry.length <= budget) {
        blocks.push(entry);
        used += sep.length + entry.length;
      } else if (blocks.length === 0) {
        blocks.push(entry.slice(0, budget));
        break;
      } else {
        break;
      }
    }
    const skillsBlock = blocks.length > 0 ? `${openTag}${blocks.join('\n\n')}${closeTag}` : '';

    return {
      systemPrompt: systemPrompt || '',
      toolGuidance: toolGuidance || '',
      skillsBlock,
      text: [parts.join('\n\n').trim(), skillsBlock].filter(Boolean).join('\n\n').trim(),
    };
  }
}

export function applyHarnessToolPolicy({ toolName, harnessPack, connectorsState = null }) {
  // Interseccion/restriccion: el pack NUNCA habilita; solo puede denegar.
  const name = String(toolName || '').trim();
  if (!name) return { allowed: true };

  // connectors_state (Control Plane) es fuente de autoridad si se provee.
  if (connectorsState && typeof connectorsState === 'object') {
    const state = connectorsState[name];
    if (state && typeof state === 'object' && state.enabled === false) {
      return { allowed: false, reason: 'disabled_by_control_plane' };
    }
    if (state === false) return { allowed: false, reason: 'disabled_by_control_plane' };
  }

  if (!harnessPack) return { allowed: true };
  const guardrails = harnessPack.guardrails || {};
  const plugins = harnessPack.pluginsMcp || {};

  const denied = new Set([
    ...normalizeStringArray(guardrails.tool_denylist),
    ...normalizeStringArray(plugins.tool_denylist),
  ].map((s) => s.toLowerCase()));
  if (denied.has(name.toLowerCase())) {
    return { allowed: false, reason: 'denied_by_harness_pack' };
  }

  const allowlists = [
    normalizeStringArray(guardrails.tool_allowlist),
    normalizeStringArray(plugins.tool_allowlist),
  ].filter((arr) => arr.length > 0);
  for (const allow of allowlists) {
    const set = new Set(allow.map((s) => s.toLowerCase()));
    if (!set.has(name.toLowerCase())) return { allowed: false, reason: 'not_in_harness_pack_allowlist' };
  }

  // MCP server policy (restriccion por prefijo/namespace simple)
  const disabledMcpServers = new Set(normalizeStringArray(plugins.disabled_servers).map((s) => s.toLowerCase()));
  if (disabledMcpServers.size > 0) {
    for (const srv of disabledMcpServers) {
      if (name.toLowerCase().startsWith(`${srv}_`) || name.toLowerCase().startsWith(`${srv}.`)) {
        return { allowed: false, reason: 'mcp_server_disabled_by_harness_pack' };
      }
    }
  }

  return { allowed: true };
}

export function isHarnessPackCompatible(harnessPack, { modelId = null, modelFamily = null } = {}) {
  if (!harnessPack?.manifest) return false;
  const manifest = harnessPack.manifest;
  const normalize = (v) => String(v || '').trim().toLowerCase();
  const modelIdNorm = normalize(modelId);
  const modelFamilyNorm = normalize(modelFamily);

  const ids = normalizeStringArray(manifest.model_ids || manifest.modelIds || manifest.target_models || manifest.targetModels);
  const families = normalizeStringArray(manifest.model_families || manifest.modelFamilies || (manifest.model_family ? [manifest.model_family] : []));

  const idFilters = ids.filter((v) => v !== '*' && v !== 'generic' && v !== 'any');
  const familyFilters = families.filter((v) => v !== '*' && v !== 'generic' && v !== 'any');

  // Sin restricciones específicas => compatible.
  if (idFilters.length === 0 && familyFilters.length === 0) return true;

  const idOk = idFilters.length === 0 ? false : idFilters.map(normalize).includes(modelIdNorm);
  const familyOk = familyFilters.length === 0 ? false : familyFilters.map(normalize).includes(modelFamilyNorm);
  return idOk || familyOk;
}

export function filterToolsByHarnessPack(tools, { harnessPack = null, connectorsState = null } = {}) {
  if (!Array.isArray(tools)) return [];
  if (!harnessPack && !connectorsState) return tools;
  return tools.filter((t) => {
    const fn = t?.function || t;
    const name = fn?.name;
    const decision = applyHarnessToolPolicy({ toolName: name, harnessPack, connectorsState });
    return decision.allowed;
  });
}
