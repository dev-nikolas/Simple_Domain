#!/usr/bin/env node
// Smoke E2E de producto — Simple_Domain / RELIC
// Verifica: GET /health (opcional), GET /v1/bootstrap, GET /v1/models, POST /v1/chat/completions (SSE).
// Sin dependencias externas. Node ESM.

const BASE_URL = String(process.env.BASE_URL || 'http://127.0.0.1:3001').replace(/\/+$/, '');
const TOKEN = process.env.TOKEN || process.env.SMOKE_TOKEN || '';
const USER_ID = process.env.USER_ID || process.env.SMOKE_USER_ID || '';
const TIMEOUT_MS = Math.max(1000, Number(process.env.TIMEOUT_MS || 15000));
const CHAT_MODEL = process.env.SMOKE_CHAT_MODEL || '';
const CHAT_PROMPT = process.env.SMOKE_CHAT_PROMPT || 'Responde solo con: OK';
const SKIP_CHAT = process.env.SMOKE_SKIP_CHAT === '1';
const SKIP_HEALTH = process.env.SMOKE_SKIP_HEALTH === '1';
const ALLOW_CHAT_HTTP_ERROR = process.env.SMOKE_ALLOW_CHAT_HTTP_ERROR === '1';
const VERBOSE = process.env.SMOKE_VERBOSE === '1';

if (process.env.SMOKE_INSECURE_TLS === '1') {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('SMOKE_INSECURE_TLS no está permitido en producción.');
  }
  console.warn('[smoke] WARN: TLS verification desactivada solo para entorno de desarrollo.');
  process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
}

function log(msg) { console.log(`[smoke] ${msg}`); }
function vlog(msg) { if (VERBOSE) console.log(`[smoke:dbg] ${msg}`); }
function fail(msg) { console.error(`[smoke:FAIL] ${msg}`); process.exitCode = 1; }

function headers(extra = {}) {
  const h = { Accept: 'application/json', ...extra };
  if (TOKEN) h.Authorization = TOKEN.startsWith('Bearer ') ? TOKEN : `Bearer ${TOKEN}`;
  if (USER_ID) h['x-user-id'] = USER_ID;
  return h;
}

async function fetchJson(path, opts = {}) {
  const url = `${BASE_URL}${path}`;
  const signal = opts.signal
    ? AbortSignal.any([opts.signal, AbortSignal.timeout(TIMEOUT_MS)])
    : AbortSignal.timeout(TIMEOUT_MS);
  const res = await fetch(url, { ...opts, signal, headers: headers(opts.headers) });
  const text = await res.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch { /* non-json */ }
  return { res, text, json, url };
}

async function checkHealth() {
  if (SKIP_HEALTH) {
    log('(0) GET /health -> SKIP (SMOKE_SKIP_HEALTH=1)');
    return;
  }
  log(`(0) GET /health -> ${BASE_URL}/health`);
  const { res, json, text, url } = await fetchJson('/health');
  assert(res.status === 200, `health status ${res.status} (esperado 200). url=${url} body=${text.slice(0, 400)}`);
  assert(isObject(json), `health no devolvió JSON objeto: ${text.slice(0, 300)}`);
  log(`  OK health (status=${json.status || 'ok'})`);
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

function isObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

async function checkBootstrap() {
  log(`(a) GET /v1/bootstrap -> ${BASE_URL}/v1/bootstrap`);
  const { res, json, text, url } = await fetchJson('/v1/bootstrap');
  assert(res.status === 200, `bootstrap status ${res.status} (esperado 200). url=${url} body=${text.slice(0, 400)}`);
  assert(isObject(json), `bootstrap no devolvió JSON objeto: ${text.slice(0, 300)}`);
  assert(Array.isArray(json.sessionsSummary), 'bootstrap.sessionsSummary debe ser array');
  assert(isObject(json.modelsOverview), 'bootstrap.modelsOverview debe ser objeto (no null)');
  assert(isObject(json.engineStatus), 'bootstrap.engineStatus debe ser objeto (no null)');
  if (json.partial) log(`  WARN bootstrap parcial=true errors=${JSON.stringify(json.errors || {})}`);
  log(`  OK bootstrap (sessions=${json.sessionsSummary.length}, partial=${Boolean(json.partial)})`);
  return json;
}

function pickModel(modelsPayload, bootstrapPayload) {
  if (CHAT_MODEL) return CHAT_MODEL;
  const cands = [];
  const mo = modelsPayload && (modelsPayload.modelsOverview || modelsPayload);
  const bo = bootstrapPayload && bootstrapPayload.modelsOverview;
  for (const src of [mo, bo]) {
    if (!src || typeof src !== 'object') continue;
    if (typeof src.activeModelId === 'string' && src.activeModelId) cands.push(src.activeModelId);
    if (typeof src.activeModel === 'string' && src.activeModel) cands.push(src.activeModel);
    const installed = Array.isArray(src.installed) ? src.installed : (Array.isArray(src.models) ? src.models : []);
    for (const m of installed) {
      const id = typeof m === 'string' ? m : (m?.id || m?.modelId || m?.name);
      if (id) cands.push(String(id));
    }
  }
  return cands.find(Boolean) || '';
}

async function checkModels() {
  log(`(b) GET /v1/models -> ${BASE_URL}/v1/models`);
  const { res, json, text, url } = await fetchJson('/v1/models');
  assert(res.status === 200, `models status ${res.status} (esperado 200). url=${url} body=${text.slice(0, 400)}`);
  assert(json !== null && typeof json === 'object', `models no devolvió JSON: ${text.slice(0, 300)}`);
  // Acepta forma overview {installed,activeModelId,engine,...} o array.
  if (Array.isArray(json)) {
    log(`  OK models (array length=${json.length})`);
    return { installed: json };
  }
  const hasInstalled = Array.isArray(json.installed) || Array.isArray(json.models);
  const hasEngine = isObject(json.engine) || 'activeModelId' in json || 'activeModel' in json;
  assert(hasInstalled || hasEngine, `models JSON sin forma reconocible (keys=${Object.keys(json).slice(0, 8).join(',')})`);
  const installed = Array.isArray(json.installed) ? json.installed : (Array.isArray(json.models) ? json.models : []);
  log(`  OK models (installed=${installed.length}, active=${json.activeModelId || json.activeModel || 'n/a'})`);
  return json;
}

function parseSseFrames(buffer) {
  const frames = [];
  // SSE: events separated by blank line; collect data: lines.
  const blocks = buffer.replace(/\r\n/g, '\n').split(/\n\n/);
  for (const block of blocks) {
    const lines = block.split('\n').map((l) => l.trimEnd());
    const dataLines = lines.filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trimStart());
    if (dataLines.length === 0) continue;
    const data = dataLines.join('\n');
    const eventLine = lines.find((l) => l.startsWith('event:'));
    const event = eventLine ? eventLine.slice(6).trim() : null;
    frames.push({ event, data });
  }
  return frames;
}

function validateSseFrame(frame) {
  if (frame.data === '[DONE]') return { kind: 'done-marker' };
  let payload;
  try { payload = JSON.parse(frame.data); } catch {
    throw new Error(`SSE data no es JSON ni [DONE]: ${frame.data.slice(0, 200)}`);
  }
  assert(isObject(payload), `SSE payload no es objeto: ${frame.data.slice(0, 200)}`);
  // Contrato mínimo: evento conocido o shape reconocible.
  const knownKeys = ['state', 'delta', 'text', 'error', 'done', 'session_title', 'tool_start', 'tool_end', 'choices', 'sessionId', 'title'];
  const hasKnown = knownKeys.some((k) => Object.prototype.hasOwnProperty.call(payload, k));
  const namedEvent = ['state', 'text', 'tool_start', 'tool_end', 'session_title', 'done', 'error'].includes(frame.event);
  assert(hasKnown || namedEvent, `SSE frame sin shape reconocible: event=${frame.event} keys=${Object.keys(payload).join(',')}`);
  return { kind: frame.event || 'data', payload };
}

async function checkChat(modelsPayload, bootstrapPayload) {
  if (SKIP_CHAT) {
    log('(c) POST /v1/chat/completions -> SKIP (SMOKE_SKIP_CHAT=1)');
    return;
  }
  const model = pickModel(modelsPayload, bootstrapPayload);
  log(`(c) POST /v1/chat/completions -> ${BASE_URL}/v1/chat/completions (model=${model || '(vacío)'})`);
  const body = {
    model: model || 'default',
    stream: true,
    messages: [{ role: 'user', content: CHAT_PROMPT }],
    max_tokens: 32,
  };
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  const res = await fetch(`${BASE_URL}/v1/chat/completions`, {
    method: 'POST',
    signal,
    headers: headers({ 'Content-Type': 'application/json', Accept: 'text/event-stream' }),
    body: JSON.stringify(body),
  });

  const ct = String(res.headers.get('content-type') || '');
  vlog(`chat status=${res.status} content-type=${ct}`);

  if (res.status !== 200) {
    const errText = await res.text().catch(() => '');
    const msg = `chat status ${res.status} (esperado 200). body=${errText.slice(0, 500)}`;
    if (ALLOW_CHAT_HTTP_ERROR) { log(`  WARN ${msg}`); return; }
    throw new Error(msg);
  }

  assert(ct.includes('text/event-stream'), `chat content-type no es SSE: ${ct}`);

  // Leer stream y validar frames.
  let raw = '';
  let frames = [];
  let sawDone = false;
  let sawKnown = false;
  const reader = res.body && res.body.getReader ? res.body.getReader() : null;
  const decoder = new TextDecoder();
  if (!reader) {
    raw = await res.text();
  } else {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      raw += decoder.decode(value, { stream: true });
      frames = parseSseFrames(raw);
      // Validar frames completos vistos hasta ahora (idempotente por tamaño)
      sawDone = frames.some((f) => f.data === '[DONE]' || f.event === 'done');
      if (sawDone) {
        try { await reader.cancel(); } catch { /* noop */ }
        break;
      }
      // límite de seguridad
      if (raw.length > 256 * 1024) break;
    }
  }

  frames = parseSseFrames(raw);
  vlog(`chat raw bytes=${raw.length} frames=${frames.length}`);
  assert(frames.length > 0, `chat no emitió eventos SSE. raw=${raw.slice(0, 400)}`);

  const kinds = new Set();
  for (const frame of frames) {
    const v = validateSseFrame(frame);
    kinds.add(v.kind);
    if (['state', 'text', 'error', 'done', 'done-marker', 'session_title', 'tool_start', 'tool_end', 'data'].includes(v.kind)) sawKnown = true;
  }
  assert(sawKnown, `chat SSE sin eventos reconocibles. kinds=${[...kinds].join(',')}`);
  log(`  OK chat SSE (frames=${frames.length}, kinds=${[...kinds].join(',')}, done=${sawDone})`);
}

async function main() {
  log(`BASE_URL=${BASE_URL}`);
  log(`TOKEN=${TOKEN ? '(set)' : '(not set)'} USER_ID=${USER_ID || '(none)'} TIMEOUT_MS=${TIMEOUT_MS}`);
  if (!TOKEN) log('WARN: sin TOKEN; endpoints protegidos pueden responder 401.');

  const results = { health: 'skipped', bootstrap: null, models: null, chat: 'skipped' };
  try {
    await checkHealth();
    if (!SKIP_HEALTH) results.health = 'ok';
  } catch (err) {
    fail(`health: ${err.message}`);
  }
  try {
    results.bootstrap = await checkBootstrap();
  } catch (err) {
    fail(`bootstrap: ${err.message}`);
  }
  try {
    results.models = await checkModels();
  } catch (err) {
    fail(`models: ${err.message}`);
  }
  try {
    await checkChat(results.models, results.bootstrap);
    if (!SKIP_CHAT) results.chat = 'ok';
  } catch (err) {
    fail(`chat: ${err.message}`);
  }

  if (process.exitCode && process.exitCode !== 0) {
    console.error('[smoke] RESULTADO: FAIL');
    process.exit(process.exitCode);
  }
  log('RESULTADO: OK');
}

main().catch((err) => {
  fail(err?.stack || err?.message || String(err));
  process.exit(1);
});
