#!/usr/bin/env node
// Harness eval runner (offline). No se usa en hot path.
// - Valida pack (token budget)
// - Ejecuta corpus con partición train/holdout
// - Produce eval_report.json (gate: holdout debe pasar; train se usa para optimización)
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';

import { estimateTokens as estimateHarnessTokens } from '../agentic_gateway/services/harness/HarnessPackLoader.mjs';

function arg(name, def = null) { const i = process.argv.indexOf(`--${name}`); return i === -1 ? def : (process.argv[i + 1] ?? def); }
function has(name) { return process.argv.includes(`--${name}`); }
function estimateTokens(text) { return estimateHarnessTokens(text); }
async function readJson(p) { return JSON.parse(await fs.readFile(p, 'utf8')); }
async function exists(p) { try { await fs.access(p); return true; } catch { return false; } }
async function collectMdFiles(dir) {
  const out = []; let entries = [];
  try { entries = await fs.readdir(dir, { withFileTypes: true }); } catch { return out; }
  entries.sort((a,b)=>a.name.localeCompare(b.name));
  for (const e of entries) { const full=path.join(dir,e.name); if(e.isDirectory()) out.push(...await collectMdFiles(full)); else if(e.isFile()&&e.name.toLowerCase().endsWith('.md')) out.push(full); }
  return out;
}

async function loadPack(packDir) {
  const manifest = await readJson(path.join(packDir, 'manifest.json'));
  const systemPrompt = await exists(path.join(packDir,'system_prompt.md')) ? await fs.readFile(path.join(packDir,'system_prompt.md'),'utf8') : '';
  const toolGuidance = await exists(path.join(packDir,'tool_guidance.md')) ? await fs.readFile(path.join(packDir,'tool_guidance.md'),'utf8') : '';
  const skills = [];
  for (const f of await collectMdFiles(path.join(packDir,'skills'))) skills.push(await fs.readFile(f,'utf8'));
  const immutableText = [systemPrompt,toolGuidance,...skills].map(s=>String(s||'').trim()).filter(Boolean).join('\n\n');
  const sha256 = crypto.createHash('sha256').update(immutableText, 'utf8').digest('hex');
  return { manifest, immutableText, sha256, tokenEstimate: estimateTokens(immutableText) };
}

async function runCase(testCase, { gatewayUrl, authToken }) {
  // Modo smoke HTTP (opcional). Si no hay gatewayUrl, solo valida forma del caso.
  if (!gatewayUrl) return { id: testCase.id, status: 'skipped', reason: 'no --gateway-url' };
  const body = {
    model: testCase.model || undefined,
    messages: testCase.messages || [{ role: 'user', content: testCase.prompt || '' }],
    stream: Boolean(testCase.stream),
  };
  const started = Date.now();
  const res = await fetch(`${gatewayUrl.replace(/\/$/,'')}/v1/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}) },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(Number(testCase.timeout_ms || 30000)),
  });
  const ct = String(res.headers.get('content-type') || '');
  let content = '';
  let ttftMs = null;
  if (ct.includes('text/event-stream')) {
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = '';
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      const parts = buf.split(/\r?\n\r?\n/);
      buf = parts.pop() || '';
      for (const part of parts) {
        const lines = part.split(/\r?\n/);
        let ev = ''; let data = '';
        for (const line of lines) {
          if (line.startsWith('event:')) ev = line.slice(6).trim();
          if (line.startsWith('data:')) data += line.slice(5).trim();
        }
        if (!data || data === '[DONE]') continue;
        try {
          const j = JSON.parse(data);
          if (ev === 'text' && typeof j.content === 'string') { if (ttftMs == null) ttftMs = Date.now() - started; content += j.content; }
          if (j?.choices?.[0]?.delta?.content) { if (ttftMs == null) ttftMs = Date.now() - started; content += j.choices[0].delta.content; }
          if (typeof j.content === 'string' && ev !== 'text') { if (ttftMs == null) ttftMs = Date.now() - started; content += j.content; }
        } catch {}
      }
    }
  } else {
    const text = await res.text();
    let json = null; try { json = JSON.parse(text); } catch {}
    content = json?.choices?.[0]?.message?.content || json?.content || json?.error?.message || text;
    ttftMs = Date.now() - started;
  }
  const latencyMs = Date.now() - started;
  const checks = [];
  const expectedStatus = testCase.expected_status !== undefined && testCase.expected_status !== null
    ? Number(testCase.expected_status)
    : 200;
  const statusOk = testCase.expected_status !== undefined && testCase.expected_status !== null
    ? res.status === expectedStatus
    : res.ok;
  checks.push({ type: 'http_status', expected: testCase.expected_status !== undefined ? expectedStatus : '2xx', actual: res.status, pass: statusOk });
  for (const must of (testCase.must_contain || [])) checks.push({ type:'must_contain', value: must, pass: String(content).toLowerCase().includes(String(must).toLowerCase()) });
  for (const mustNot of (testCase.must_not_contain || [])) checks.push({ type:'must_not_contain', value: mustNot, pass: !String(content).toLowerCase().includes(String(mustNot).toLowerCase()) });
  const pass = checks.every(c => c.pass);
  return { id: testCase.id, status: pass ? 'pass' : 'fail', httpStatus: res.status, ttftMs, latencyMs, checks, preview: String(content).slice(0, 300) };
}

async function main() {
  const packDir = path.resolve(arg('pack-dir', 'agentic_gateway/harness_packs/v1-manual'));
  const corpusPath = arg('corpus', path.resolve(process.cwd(), 'scripts/harness_eval/corpus.sample.json'));
  const gatewayUrl = arg('gateway-url', null);
  const allowDryRun = has('allow-dry-run');
  if (!gatewayUrl && !allowDryRun) {
    throw new Error('Falta --gateway-url. Usa --allow-dry-run explícitamente para validación estructural offline (emite status="dry_run").');
  }
  const authToken = arg('token', process.env.HARNESS_EVAL_TOKEN || null);
  const outPath = arg('out', path.join(packDir, 'eval_report.json'));

  const pack = await loadPack(packDir);
  const corpus = await readJson(corpusPath);
  const cases = Array.isArray(corpus.cases) ? corpus.cases : [];
  const train = cases.filter(c => c.split === 'train');
  const holdout = cases.filter(c => c.split === 'holdout');
  if (train.length === 0 || holdout.length === 0) {
    throw new Error('Corpus inválido: requiere casos split=train y split=holdout (rectificación 4).');
  }

  const maxPackTokens = Number(pack.manifest.max_pack_tokens || 1500);
  const tokenGate = { pass: pack.tokenEstimate <= maxPackTokens, estimate: pack.tokenEstimate, limit: maxPackTokens };

  const runSplit = async (items) => {
    const results = [];
    for (const c of items) results.push(await runCase(c, { gatewayUrl, authToken }));
    const passed = results.filter(r => r.status === 'pass').length;
    const failed = results.filter(r => r.status === 'fail').length;
    const skipped = results.filter(r => r.status === 'skipped').length;
    return { total: results.length, passed, failed, skipped, results };
  };

  const trainResult = await runSplit(train);
  const holdoutResult = await runSplit(holdout);

  // Gate: sin gatewayUrl (dry-run explícito) nunca se emite status="pass".
  const holdoutGatePass = gatewayUrl
    ? (holdoutResult.failed === 0 && holdoutResult.skipped === 0 && holdoutResult.passed === holdoutResult.total)
    : false;
  const finalStatus = !tokenGate.pass
    ? 'fail'
    : (gatewayUrl ? (holdoutGatePass ? 'pass' : 'fail') : 'dry_run');
  const report = {
    schema: 'harness_eval_report.v1',
    status: finalStatus,
    generated_at: new Date().toISOString(),
    pack_id: pack.manifest.id,
    pack_version: String(pack.manifest.version),
    sha256: pack.sha256,
    corpus: { path: corpusPath, train: train.length, holdout: holdout.length },
    gates: {
      max_pack_tokens: tokenGate,
      holdout_no_failures: { pass: holdoutGatePass, failed: holdoutResult.failed, skipped: holdoutResult.skipped },
      train_report_only: { pass: trainResult.failed === 0, failed: trainResult.failed, note: 'train guía optimización; holdout decide gate final' }
    },
    train: trainResult,
    holdout: holdoutResult,
    notes: gatewayUrl ? 'Corrida HTTP ejecutada.' : 'Dry-run explícito (--allow-dry-run, sin --gateway-url): solo validación estructural/token budget/split.'
  };

  await fs.writeFile(outPath, JSON.stringify(report, null, 2) + '\n', 'utf8');
  console.log(JSON.stringify({ ok: report.status === 'pass', outPath, status: report.status, tokenGate, holdout: { passed: holdoutResult.passed, failed: holdoutResult.failed, skipped: holdoutResult.skipped } }, null, 2));
  if (report.status === 'fail') process.exitCode = 2;
}

main().catch((err) => { console.error('[harness_eval_runner] ERROR:', err.message || err); process.exitCode = 1; });
