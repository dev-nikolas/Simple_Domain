#!/usr/bin/env node
// Promueve un Harness Pack escribiendo active.json de forma atómica (temp + rename).
// No usa symlinks (compat volumen compartido :ro / control_plane + agentic_gateway).
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';

function arg(name, def = null) {
  const i = process.argv.indexOf(`--${name}`);
  if (i === -1) return def;
  return process.argv[i + 1] ?? def;
}
function has(name) { return process.argv.includes(`--${name}`); }

import { estimateTokens as estimateHarnessTokens } from '../agentic_gateway/services/harness/HarnessPackLoader.mjs';

function estimateTokens(text) { return estimateHarnessTokens(text); }

async function readJson(p) { return JSON.parse(await fs.readFile(p, 'utf8')); }
async function exists(p) { try { await fs.access(p); return true; } catch { return false; } }

async function collectMdFiles(dir) {
  const out = [];
  let entries = [];
  try { entries = await fs.readdir(dir, { withFileTypes: true }); } catch { return out; }
  entries.sort((a,b)=>a.name.localeCompare(b.name));
  for (const e of entries) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...await collectMdFiles(full));
    else if (e.isFile() && e.name.toLowerCase().endsWith('.md')) out.push(full);
  }
  return out;
}

async function main() {
  const packsDir = path.resolve(arg('packs-dir', path.resolve(process.cwd(), 'agentic_gateway/harness_packs')));
  const packDirRel = arg('pack');
  if (!packDirRel) throw new Error('Uso: node scripts/harness_promote_pack.mjs --pack <dir> [--packs-dir <dir>] [--skip-eval-check]');

  const packDir = path.resolve(packsDir, packDirRel);
  const relFromPacks = path.relative(packsDir, packDir);
  if (!relFromPacks || relFromPacks.startsWith('..') || path.isAbsolute(relFromPacks)) {
    throw new Error(`--pack inválido (path traversal no permitido): ${packDirRel}`);
  }
  const manifestPath = path.join(packDir, 'manifest.json');
  const manifest = await readJson(manifestPath);
  if (manifest.schema !== 'harness_pack.v1') throw new Error(`schema inválido: ${manifest.schema}`);

  const systemPrompt = await exists(path.join(packDir, 'system_prompt.md')) ? await fs.readFile(path.join(packDir, 'system_prompt.md'), 'utf8') : '';
  const toolGuidance = await exists(path.join(packDir, 'tool_guidance.md')) ? await fs.readFile(path.join(packDir, 'tool_guidance.md'), 'utf8') : '';
  const skills = [];
  for (const f of await collectMdFiles(path.join(packDir, 'skills'))) {
    skills.push(await fs.readFile(f, 'utf8'));
  }
  const immutableText = [systemPrompt, toolGuidance, ...skills].map(s => String(s||'').trim()).filter(Boolean).join('\n\n');
  const packSha256 = crypto.createHash('sha256').update(immutableText, 'utf8').digest('hex');

  const evalReportPath = path.join(packDir, 'eval_report.json');
  const evalReport = await exists(evalReportPath) ? await readJson(evalReportPath) : null;
  if (!has('skip-eval-check')) {
    if (!evalReport) throw new Error('Falta eval_report.json (gate requerido). Usa --skip-eval-check solo en dev.');
    if (evalReport.status !== 'pass') {
      throw new Error(`eval_report.status=${String(evalReport.status)}: solo se puede promover cuando status === 'pass'.`);
    }
    if (String(evalReport.pack_id || '') !== String(manifest.id || '')) {
      throw new Error(`eval_report.pack_id (${evalReport.pack_id}) no coincide con manifest.id (${manifest.id}).`);
    }
    const evalVersion = evalReport.pack_version ?? evalReport.version;
    if (String(evalVersion ?? '') !== String(manifest.version ?? '')) {
      throw new Error(`eval_report.pack_version (${evalVersion}) no coincide con manifest.version (${manifest.version}).`);
    }
    const evalSha = evalReport.pack_sha256 ?? evalReport.sha256;
    if (!evalSha || String(evalSha) !== packSha256) {
      throw new Error(`eval_report.sha256 (${evalSha || 'ausente'}) no coincide con sha256 del pack (${packSha256}).`);
    }
  }

  const tokenEstimate = estimateTokens(immutableText);
  const maxPackTokens = Number(manifest.max_pack_tokens || 1500);
  if (tokenEstimate > maxPackTokens) {
    throw new Error(`Pack excede max_pack_tokens (${tokenEstimate} > ${maxPackTokens})`);
  }

  const pointer = {
    schema: 'harness_pack_pointer.v1',
    version: String(manifest.version),
    pack_dir: packDirRel,
    pack_id: manifest.id,
    promoted_at: new Date().toISOString(),
    promoted_by: process.env.USER || process.env.USERNAME || 'unknown',
    sha256: packSha256,
    token_estimate: tokenEstimate,
    max_pack_tokens: maxPackTokens,
  };

  const activePath = path.join(packsDir, 'active.json');
  // Temp en el MISMO directorio/volumen que active.json para evitar EXDEV en Docker mounts.
  const tmpPath = path.join(packsDir, `.active.json.tmp.${process.pid}.${Date.now()}`);
  await fs.mkdir(packsDir, { recursive: true });
  await fs.writeFile(tmpPath, JSON.stringify(pointer, null, 2) + '\n', 'utf8');
  await fs.rename(tmpPath, activePath); // atómico en mismo FS

  let seeded = null;
  if (has('seed-skills')) {
    // Siembra idempotente: usa endpoint CP que hace UPSERT por slug (owner_user_id NULL) con is_default=TRUE.
    // No toca user_skill_overrides (tabla separada) -> satisface rectificación 1.
    const cpUrl = arg('control-plane-url', process.env.CONTROL_PLANE_URL || 'http://127.0.0.1:4100');
    const secret = process.env.CONTROL_PLANE_INTERNAL_SECRET || process.env.CONTROL_PLANE_SECRET || process.env.CONTROL_PLANE_SERVICE_TOKEN || '';
    const skillsDir = path.join(packDir, 'skills');
    const files = await collectMdFiles(skillsDir);
    const skills = [];
    for (const f of files) {
      const raw = await fs.readFile(f, 'utf8');
      const rel = path.relative(skillsDir, f);
      const slug = rel.replace(/\\/g,'/').replace(/\/SKILL\.md$/i,'').replace(/\.md$/i,'');
      const lines = raw.split(/\r?\n/);
      let name = slug; let description = '';
      for (const line of lines) { const t=line.trim(); if(!t) continue; if(t.startsWith('#')) { if(name===slug) name=t.replace(/^#+\s*/,'').replace(/^Skill:\s*/i,'').trim()||slug; continue; } if(!description && !t.startsWith('```') && !t.startsWith('---')) { description=t.slice(0,240); break; } }
      skills.push({ slug, name, description: description||name, instructionsMd: raw.trim(), allowedModels: ['*'], isDefault: true, packId: manifest.id, packVersion: manifest.version });
    }
    if (skills.length > 0) {
      const resp = await fetch(`${String(cpUrl).replace(/\/+$/,'')}/api/internal/skills/seed`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(secret ? { 'x-service-token': secret } : {}) },
        body: JSON.stringify({ skills, source: 'harness_pack', packId: manifest.id, packVersion: manifest.version }),
        signal: AbortSignal.timeout(8000),
      });
      seeded = { ok: resp.ok, status: resp.status, count: skills.length };
      if (!resp.ok) console.warn('[promote] seed skills falló HTTP', resp.status);
    } else {
      seeded = { ok: true, status: 0, count: 0 };
    }
  }

  console.log(JSON.stringify({ ok: true, active: activePath, pointer, seeded }, null, 2));
  console.log('\nNOTA: skills sembradas como is_default=true via UPSERT por slug; user_skill_overrides queda intacto (tabla separada).');
}

main().catch((err) => {
  console.error('[harness_promote_pack] ERROR:', err.message || err);
  process.exit(1);
});
