// Simple Domain — Skill Seeder & Loader (<relic_skills> deterministic injection)
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from '../../config.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_SKILLS_DIR = path.resolve(__dirname, '..', '..', 'skills');
const MAX_SKILLS_CHARS = 4000;

function getControlPlaneUrl(overrideUrl) {
  const raw = overrideUrl || process.env.CONTROL_PLANE_URL || config.CONTROL_PLANE_URL || 'http://127.0.0.1:4100';
  return String(raw).replace(/\/+$/, '');
}

function getServiceSecret(overrideSecret) {
  return (
    overrideSecret ??
    (
      process.env.CONTROL_PLANE_INTERNAL_SECRET
      || process.env.CONTROL_PLANE_SECRET
      || process.env.CONTROL_PLANE_SERVICE_TOKEN
      || config.CONTROL_PLANE_SERVICE_TOKEN
      || ''
    )
  );
}

async function collectMarkdownFiles(dir) {
  const results = [];
  let entries = [];
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch (err) {
    console.warn(`[Skills] No se pudo leer ${dir}:`, err?.message || err);
    return results;
  }
  entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...(await collectMarkdownFiles(fullPath)));
    } else if (entry.isFile() && entry.name.toLowerCase().endsWith('.md')) {
      results.push(fullPath);
    }
  }
  return results;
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

  return { slug: defaultSlug, name, description: description || name, instructionsMd: content, allowedModels: ['*'] };
}

// Escanea archivos markdown en skills/ y los siembra en Control Plane (no bloqueante, 1 reintento a los 3s).
export async function seedDefaultSkillsToControlPlane({
  skillsDir = DEFAULT_SKILLS_DIR,
  controlPlaneUrl,
  serviceSecret,
  fetchClient = globalThis.fetch,
  retryDelayMs = 3000,
} = {}) {
  const files = await collectMarkdownFiles(skillsDir);
  if (files.length === 0) return { ok: true, seeded: 0 };

  const skills = [];
  for (const filePath of files) {
    try {
      const raw = await fs.readFile(filePath, 'utf8');
      skills.push(parseSkillMarkdown(raw, path.relative(skillsDir, filePath)));
    } catch (err) {
      console.warn(`[Skills] Error leyendo ${filePath}:`, err?.message || err);
    }
  }
  if (skills.length === 0) return { ok: true, seeded: 0 };

  const cpUrl = getControlPlaneUrl(controlPlaneUrl);
  const secret = getServiceSecret(serviceSecret);
  const headers = {
    'Content-Type': 'application/json',
    ...(secret ? { 'X-Internal-Secret': secret, 'x-service-token': secret } : {}),
  };

  const attemptSeed = async () => {
    const resp = await fetchClient(`${cpUrl}/api/internal/skills/seed`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ skills }),
      signal: AbortSignal.timeout(5000),
    });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    return { ok: true, seeded: skills.length };
  };

  try {
    return await attemptSeed();
  } catch (firstErr) {
    await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
    try {
      return await attemptSeed();
    } catch (retryErr) {
      const msg = retryErr?.message || firstErr?.message || 'Error desconocido';
      console.warn(`[Skills] No se pudieron sembrar skills en Control Plane: ${msg}`);
      return { ok: false, seeded: 0, error: msg };
    }
  }
}

function normalizeAllowedModels(rawAllowed) {
  if (Array.isArray(rawAllowed)) return rawAllowed.map(String);
  if (typeof rawAllowed === 'string') {
    try {
      const parsed = JSON.parse(rawAllowed);
      if (Array.isArray(parsed)) return parsed.map(String);
    } catch {
      return rawAllowed.split(',').map((s) => s.trim()).filter(Boolean);
    }
  }
  return [];
}

// Obtiene skills activas desde Control Plane, filtra por enabled y modelId, ordena (isDefault DESC, slug ASC) y limita a <= 4000 chars.
// Excluye manuales de herramientas de documentos (documents-*): son specs grandes que confunden modelos pequeños
// y ya se cargan on-demand vía la tool read_document_skill (disco) cuando realmente se va a crear un documento.
function isToolManualSkill(skill) {
  const slug = String(skill?.slug || '').trim().toLowerCase();
  const name = String(skill?.name || '').trim().toLowerCase();
  if (slug.startsWith('documents-')) return true;
  // Defensa por nombre por si el slug cambia.
  if (/\b(docx|pdf|xlsx|word|excel)\b/.test(slug) && /document/.test(name)) return true;
  return false;
}

export async function fetchActiveSkillsForChat({
  authHeader,
  modelId,
  controlPlaneUrl,
  fetchClient = globalThis.fetch,
  maxChars = MAX_SKILLS_CHARS,
} = {}) {
  if (!authHeader || typeof authHeader !== 'string') return '';
  const cpUrl = getControlPlaneUrl(controlPlaneUrl);

  let rawSkills;
  try {
    const resp = await fetchClient(`${cpUrl}/api/skills`, {
      method: 'GET',
      headers: { Authorization: authHeader },
      signal: AbortSignal.timeout(3000),
    });
    if (!resp || !resp.ok) return '';
    const data = await resp.json();
    rawSkills = Array.isArray(data) ? data : (data?.skills ?? data?.items ?? []);
  } catch (err) {
    console.warn('[Skills] Error consultando /api/skills:', err?.message || err);
    return '';
  }

  if (!Array.isArray(rawSkills) || rawSkills.length === 0) return '';

  const targetModel = String(modelId || '').trim();
  const filtered = rawSkills.filter((skill) => {
    if (!skill || skill.enabled !== true) return false;
    // Manuales de herramientas (documentos) se cargan on-demand; no inyectar en chat general.
    if (isToolManualSkill(skill)) return false;
    const allowed = normalizeAllowedModels(skill.allowedModels);
    return allowed.includes('*') || (targetModel !== '' && allowed.includes(targetModel));
  });
  if (filtered.length === 0) return '';

  filtered.sort((a, b) => {
    const defDiff = (b.isDefault ? 1 : 0) - (a.isDefault ? 1 : 0);
    if (defDiff !== 0) return defDiff;
    const slugA = String(a.slug || a.name || '');
    const slugB = String(b.slug || b.name || '');
    return slugA < slugB ? -1 : slugA > slugB ? 1 : 0;
  });

  const openTag = '<relic_skills>\n';
  const closeTag = '\n</relic_skills>';
  const budget = Math.max(0, maxChars - openTag.length - closeTag.length);
  if (budget === 0) return '';

  const blocks = [];
  let used = 0;
  for (const skill of filtered) {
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

  return blocks.length > 0 ? `${openTag}${blocks.join('\n\n')}${closeTag}` : '';
}
