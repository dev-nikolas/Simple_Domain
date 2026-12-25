// Simple Domain — Models Controller (REST + SSE Progress Streaming)
import crypto from 'node:crypto';
import { parseJsonBody } from '../utils/httpBodyParser.mjs';
import { sendJson, sendError, setCorsHeaders } from '../views/jsonView.mjs';
import { inspectHuggingFaceModel } from '../services/models/hfInspector.mjs';
import { getHfConfigStatus, saveHfToken, clearHfToken } from '../services/models/hfConfigService.mjs';
import { getResourceConfigStatus, saveResourceConfig, evaluateModelBudget } from '../services/models/resourceConfigService.mjs';
import { extractRuntimeLimitsSnapshot } from '../services/models/autoTuner.mjs';
import { detectHardwareProfile, runShortBenchmark } from '../services/models/hardwareProfiler.mjs';
import { buildTopologyCacheSuffix, enrichModelsOverviewWithTopology } from '../services/models/modelsOverviewEnricher.mjs';
import { config } from '../config.mjs';
import { cacheGetJson, cacheSetJson } from '../services/responseCache.mjs';

function getControlPlaneUrl() {
  return String(process.env.CONTROL_PLANE_URL || config.CONTROL_PLANE_URL || 'http://127.0.0.1:4100').replace(/\/+$/, '');
}

const adminAuthCache = new Map(); // tokenHash -> { role, expiresAt }
const ADMIN_AUTH_TTL_MS = 10_000;
const MAX_ADMIN_AUTH_CACHE = 1000;

function lruSet(map, key, value, maxEntries = MAX_ADMIN_AUTH_CACHE) {
  if (map.has(key)) map.delete(key);
  map.set(key, value);
  while (map.size > maxEntries) {
    const oldest = map.keys().next().value;
    if (oldest === undefined) break;
    map.delete(oldest);
  }
}

export async function requireAdminRole(req, res) {
  const authHeader = req?.headers?.authorization || '';
  if (!authHeader || !/^Bearer\s+\S+/i.test(authHeader)) {
    sendError(res, 401, 'Token de autorización requerido');
    return false;
  }
  const cpUrl = getControlPlaneUrl();
  const tokenHash = crypto.createHash('sha256').update(String(authHeader)).digest('hex').slice(0, 24);
  const cacheKey = `${cpUrl}:${tokenHash}`;
  const now = Date.now();
  const cached = adminAuthCache.get(cacheKey);
  if (cached && now < cached.expiresAt) {
    adminAuthCache.delete(cacheKey);
    adminAuthCache.set(cacheKey, cached);
    if (cached.role !== 'admin') {
      sendError(res, 403, 'Acceso denegado: se requiere rol admin');
      return false;
    }
    return true;
  }
  try {
    const resp = await fetch(`${cpUrl}/api/auth/me`, {
      method: 'GET',
      headers: { Authorization: authHeader, Connection: 'close' },
      signal: AbortSignal.timeout(5000),
    });
    if (!resp.ok) {
      try { await resp.body?.cancel?.(); } catch { /* ignore body cancel errors */ }
      if (resp.status === 401 || resp.status === 403) {
        adminAuthCache.delete(cacheKey);
        sendError(res, 401, 'Token inválido o expirado');
      } else {
        sendError(res, 503, 'Control Plane no disponible para verificar autenticación');
      }
      return false;
    }
    const data = await resp.json();
    const role = String(data?.user?.role || data?.role || '').toLowerCase();
    lruSet(adminAuthCache, cacheKey, { role, expiresAt: now + ADMIN_AUTH_TTL_MS }, MAX_ADMIN_AUTH_CACHE);
    if (role !== 'admin') {
      sendError(res, 403, 'Acceso denegado: se requiere rol admin');
      return false;
    }
    return true;
  } catch {
    // Fallo de red/timeout NO debe invalidar sesión del cliente.
    sendError(res, 503, 'No se pudo verificar la autenticación con Control Plane (timeout/red)');
    return false;
  }
}

export function handleInspectHfModel(req, res) {
  return parseJsonBody(req, res, 16 * 1024, async (body) => {
    if (!body) return;
    try {
      const info = await inspectHuggingFaceModel(body.source, { hfToken: body.hfToken });
      sendJson(res, 200, info);
    } catch (err) {
      sendError(res, err.httpStatus || 400, err.message || 'No se pudo inspeccionar el repositorio');
    }
  });
}

export async function handleGetHfConfig(res) {
  sendJson(res, 200, getHfConfigStatus());
}

export function handleUpdateHfConfig(req, res) {
  return parseJsonBody(req, res, 16 * 1024, async (body) => {
    if (!body) return;
    const token = String(body.hfToken || '').trim();
    if (!token) {
      sendError(res, 400, 'hfToken es requerido (o usa DELETE para borrar).');
      return;
    }
    if (token.length > 512) {
      sendError(res, 400, 'hfToken inválido.');
      return;
    }
    const status = saveHfToken(token);
    sendJson(res, 200, { ...status, message: 'Token de Hugging Face guardado.' });
  });
}

export async function handleClearHfConfig(res) {
  const status = clearHfToken();
  sendJson(res, 200, { ...status, message: 'Token de Hugging Face eliminado.' });
}

export async function handleGetResourceConfig(modelsService, res) {
  const status = getResourceConfigStatus();
  let runtime = null;
  try {
    if (modelsService?.engineClient?.getHealth) {
      const health = await modelsService.engineClient.getHealth();
      runtime = {
        online: Boolean(health?.online),
        resources: health?.resources || null,
        runtimeLimits: extractRuntimeLimitsSnapshot(health?.raw, status?.config),
        model_loaded: health?.raw?.model_loaded ?? null,
        warmed_up: health?.raw?.warmed_up ?? null,
        active_model: health?.raw?.active_model ?? null,
      };
    }
  } catch (err) {
    console.warn('[ModelsController] Engine health check skipped:', err?.message || err);
  }
  sendJson(res, 200, { ...status, runtime });
}

export function handleUpdateResourceConfig(req, res) {
  return parseJsonBody(req, res, 16 * 1024, async (body) => {
    if (!body) return;
    const result = saveResourceConfig(body);
    if (!result.ok) {
      sendJson(res, 400, { error: { code: 'INVALID_RESOURCE_CONFIG', message: 'Configuración inválida', details: result.errors } });
      return;
    }
    sendJson(res, 200, { ...getResourceConfigStatus(), message: 'Configuración de recursos guardada.' });
  });
}

export async function getModelsOverviewData(modelsService, req = null) {
  const authHeader = String(req?.headers?.authorization || '');
  const hasBearer = /^Bearer\s+\S+/i.test(authHeader);
  const authKey = hasBearer
    ? crypto.createHash('sha256').update(authHeader).digest('hex').slice(0, 16)
    : 'anon';
  const topoKey = buildTopologyCacheSuffix(req);
  const cacheKey = `gw:cache:models:overview:${topoKey}:${authKey}`;

  try {
    const cached = await cacheGetJson(cacheKey);
    if (cached) {
      return { data: cached, cacheHit: true };
    }
  } catch {
    // cache fail-open
  }

  const data = await modelsService.getOverview();
  if (hasBearer && Array.isArray(data?.installed)) {
    const cpUrl = getControlPlaneUrl();
    try {
      const meResp = await fetch(`${cpUrl}/api/auth/me`, {
        method: 'GET',
        headers: { Authorization: authHeader },
        signal: AbortSignal.timeout(2500),
      });
      if (meResp.ok) {
        const meData = await meResp.json();
        const role = String(meData?.user?.role || meData?.role || '').toLowerCase();
        if (role && role !== 'admin') {
          const pubResp = await fetch(`${cpUrl}/api/models/published`, {
            method: 'GET',
            headers: { Authorization: authHeader },
            signal: AbortSignal.timeout(2500),
          });
          if (pubResp.ok) {
            const pubData = await pubResp.json();
            const rawPub = Array.isArray(pubData)
              ? pubData
              : (pubData?.enabledModels ?? pubData?.models ?? []);
            const pubList = Array.isArray(rawPub) ? rawPub : [];
            const allowed = new Set(
              pubList
                .map((m) => (typeof m === 'string' ? m : m?.modelId || m?.id || m?.slug || ''))
                .map((s) => String(s).trim().toLowerCase())
                .filter(Boolean)
            );
            data.installed = data.installed.filter(
              (m) =>
                allowed.has(String(m?.id || '').toLowerCase()) ||
                allowed.has(String(m?.slug || '').toLowerCase())
            );
          }
        }
      }
    } catch {
      // Si Control Plane no está disponible, devolver catálogo local sin filtrar
    }
  }

  const enriched = enrichModelsOverviewWithTopology(data, req);

  await cacheSetJson(cacheKey, enriched, 10);
  return { data: enriched, cacheHit: false };
}

export async function handleGetModelsOverview(modelsService, res, req = null) {
  try {
    const { data, cacheHit } = await getModelsOverviewData(modelsService, req);
    if (typeof res.setHeader === 'function') res.setHeader('X-Cache', cacheHit ? 'HIT' : 'MISS');
    return sendJson(res, 200, data, req);
  } catch (err) {
    console.error('[ModelsController] Error consultando modelos:', err);
    return sendError(res, err.httpStatus || 500, err.message || 'Error consultando catálogo de modelos', req);
  }
}

async function precheckModelBudget({ source, repoId, estimatedRelicSizeMB = null, sizeBytes = null, force = false }) {
  const budget = evaluateModelBudget({ sizeBytes, estimatedRelicSizeMB });
  if (budget.ok) return { ok: true, budget };
  // block mode: hard stop (unless future override policy says otherwise)
  if (budget.blocked && !force) return { ok: false, budget, httpStatus: 409 };
  if (budget.blocked && force) return { ok: false, budget, httpStatus: 409, forcedButBlocked: true };
  // warn mode: no bloquear la operación; devolver warning para que la UI lo muestre.
  if (budget.warning) return { ok: true, budget, warning: true, forced: Boolean(force) };
  return { ok: true, budget, forced: Boolean(force) };
}

export function handleStartModelDownload(modelsService, req, res) {
  return parseJsonBody(req, res, 64 * 1024, async (body) => {
    if (!body) return;
    try {
      const source = String(body.source || '').trim();
      let estimate = { sizeBytes: null, estimatedRelicSizeMB: null };
      try {
        const info = await inspectHuggingFaceModel(source, { hfToken: body.hfToken });
        if (info && info.isHuggingFace) {
          // inspect returns files list; sum weight files if present
          const files = Array.isArray(info.files) ? info.files : [];
          const weights = files.filter((f) => /\.(gguf|safetensors|bin)$/i.test(String(f?.name || f?.path || f?.rfilename || '')) && Number(f?.size || f?.lfs?.size) > 0);
          const total = weights.reduce((acc, f) => acc + Number(f?.size || f?.lfs?.size || 0), 0);
          if (total > 0) estimate = { sizeBytes: total, estimatedRelicSizeMB: Math.ceil(total / (1024 * 1024)) };
        }
      } catch {
        // fallback to name-based estimate below
      }
      if (!estimate.sizeBytes) {
        const m = source.match(/(\d+(?:\.\d+)?)b\b/i);
        const b = m ? Number(m[1]) : 1.5;
        estimate.estimatedRelicSizeMB = Math.round(b * 620);
      }
      const pre = await precheckModelBudget({ source, sizeBytes: estimate.sizeBytes, estimatedRelicSizeMB: estimate.estimatedRelicSizeMB, force: Boolean(body.force) });
      if (!pre.ok) {
        const code = pre.budget.reasons[0]?.code || 'BUDGET_EXCEEDED';
        sendJson(res, pre.httpStatus, {
          error: { code, message: pre.budget.reasons.map(r => r.message).join(' '), reasons: pre.budget.reasons, budget: pre.budget },
        });
        return;
      }
      const job = await modelsService.startDownload(body.source, body.hfToken);
      sendJson(res, 202, { job, budget: pre.budget });
    } catch (err) {
      sendJson(res, err.httpStatus || 400, {
        error: {
          code: err.code || 'ERR_DOWNLOAD_START',
          message: err.message,
        },
      });
    }
  });
}

export function handleBrowseModels(modelsService, parsedUrl, res) {
  const relPath = parsedUrl.searchParams.get('path') || '';
  const rootDir = parsedUrl.searchParams.get('root') || '';
  return modelsService
    .browseModels(relPath, rootDir)
    .then((data) => sendJson(res, 200, data))
    .catch((err) => {
      sendJson(res, err.httpStatus || 400, {
        error: err.actionable || {
          code: err.code || 'ERR_BROWSE_FAILED',
          title: 'No se pudo listar el directorio',
          explanation: err.message,
          recoveryAction: { type: 'open_browser', label: 'Volver a la raíz models/' },
          technicalDetails: err.message,
        },
      });
    });
}

export function handleAnalyzeModelTarget(modelsService, req, res) {
  return parseJsonBody(req, res, 16 * 1024, async (body) => {
    if (!body) return;
    try {
      const analysis = await modelsService.analyzeTarget(body.targetPath || '', body.rootDir || '');
      sendJson(res, analysis.ok ? 200 : 422, analysis);
    } catch (err) {
      sendJson(res, err.httpStatus || 400, {
        ok: false,
        error: err.actionable || {
          code: err.code || 'ERR_ANALYZE_FAILED',
          title: 'Error analizando el destino',
          explanation: err.message,
          recoveryAction: { type: 'open_browser', label: 'Seleccionar otra carpeta' },
          technicalDetails: err.message,
        },
      });
    }
  });
}

export function handleStartModelConversion(modelsService, req, res) {
  return parseJsonBody(req, res, 16 * 1024, async (body) => {
    if (!body) return;
    try {
      const job = await modelsService.startConversion({
        modelId: body.modelId || body.stagingId,
        stagingId: body.stagingId,
        targetPath: body.targetPath || null,
        quant: body.quant || 'q4_0_4x4',
        fwht: body.fwht !== undefined ? Boolean(body.fwht) : true,
        removeStagingAfter: body.removeStagingAfter !== undefined ? Boolean(body.removeStagingAfter) : false,
        autoWarmup: Boolean(body.autoWarmup),
      });
      sendJson(res, 202, { job });
    } catch (err) {
      sendJson(res, err.httpStatus || 400, {
        error: err.actionable || {
          code: err.code || 'ERR_CONVERT_START',
          title: 'No se pudo iniciar la conversión',
          explanation: err.message,
          recoveryAction: { type: 'none', label: 'Cerrar' },
          technicalDetails: err.technicalDetails || err.message,
        },
      });
    }
  });
}

export function handleActivateModel(modelsService, req, res) {
  return parseJsonBody(req, res, 16 * 1024, async (body) => {
    if (!body) return;
    try {
      let estimate = { sizeBytes: null, estimatedRelicSizeMB: null };
      try {
        const overview = await modelsService.getOverview();
        const id = String(body.modelId || '');
        const found = (overview?.installed || []).find((m) => String(m?.id || '') === id || String(m?.modelId || '') === id || String(m?.slug || '') === id);
        if (found) {
          const bytes = Number(found.sizeBytes || found.size_bytes || 0);
          if (bytes > 0) estimate = { sizeBytes: bytes, estimatedRelicSizeMB: Math.ceil(bytes / (1024 * 1024)) };
          else if (Number(found.estimatedRelicSizeMB) > 0) estimate = { sizeBytes: null, estimatedRelicSizeMB: Number(found.estimatedRelicSizeMB) };
        }
      } catch (err) {
        console.warn('[ModelsController] Overview lookup failed, using heuristic estimate:', err?.message || err);
      }
      // fallback estimate from modelId name
      if (!estimate.sizeBytes && !estimate.estimatedRelicSizeMB) {
        const m = String(body.modelId || '').match(/(\d+(?:\.\d+)?)b\b/i);
        const b = m ? Number(m[1]) : 1.5;
        estimate.estimatedRelicSizeMB = Math.round(b * 620);
      }
      const pre = await precheckModelBudget({ source: body.modelId, sizeBytes: estimate.sizeBytes, estimatedRelicSizeMB: estimate.estimatedRelicSizeMB, force: Boolean(body.force) });
      if (!pre.ok) {
        const code = pre.budget.reasons[0]?.code || 'BUDGET_EXCEEDED';
        sendJson(res, pre.httpStatus, {
          error: { code, message: pre.budget.reasons.map(r => r.message).join(' '), reasons: pre.budget.reasons, budget: pre.budget },
        });
        return;
      }
      const result = await modelsService.activateModel({
        modelId: body.modelId,
        draftModelId: body.draftModelId || null,
      });
      sendJson(res, 200, { ...result, budget: pre.budget });
    } catch (err) {
      sendJson(res, err.httpStatus || 400, {
        error: {
          code: err.code || 'ERR_ACTIVATE_MODEL',
          message: err.message,
        },
      });
    }
  });
}

export function handleWarmupModel(modelsService, res) {
  return modelsService
    .warmupModel()
    .then((result) => sendJson(res, 200, result))
    .catch((err) => {
      sendJson(res, err.httpStatus || 500, {
        error: {
          code: err.code || 'ERR_WARMUP_FAILED',
          message: err.message,
        },
      });
    });
}

export async function handleRunBenchmark(modelsService, res) {
  try {
    const hardwareProfile = detectHardwareProfile();
    const result = await runShortBenchmark({
      engineClient: modelsService?.engineClient || null,
      hardwareProfile,
    });
    sendJson(res, 200, result);
  } catch (err) {
    console.error('[ModelsController] Error ejecutando benchmark:', err);
    sendError(res, err.httpStatus || 500, err.message || 'Error ejecutando benchmark de hardware');
  }
}

export function handleGetModelJob(modelsService, jobId, res) {
  const job = modelsService.getJob(jobId);
  if (!job) return sendError(res, 404, 'Trabajo no encontrado');
  return sendJson(res, 200, { job });
}

export async function handleCancelModelJob(modelsService, jobId, res) {
  try {
    const job = await modelsService.cancelJob(jobId);
    sendJson(res, 200, { job });
  } catch (err) {
    sendError(res, err.httpStatus || 400, err.message);
  }
}

export async function handleGetModelSettings(modelsService, slug, res) {
  const safeSlug = String(slug || '').trim().toLowerCase();
  const cacheKey = `gw:cache:models:settings:${safeSlug}`;
  try {
    const cached = await cacheGetJson(cacheKey);
    if (cached) {
      if (typeof res.setHeader === 'function') res.setHeader('X-Cache', 'HIT');
      return sendJson(res, 200, cached);
    }
    const settings = await modelsService.getModelSettings(slug);
    await cacheSetJson(cacheKey, settings, 30);
    if (typeof res.setHeader === 'function') res.setHeader('X-Cache', 'MISS');
    return sendJson(res, 200, settings);
  } catch (err) {
    return sendError(res, err.httpStatus || 400, err.message);
  }
}

export function handleUpdateModelSettings(modelsService, slug, req, res) {
  return parseJsonBody(req, res, 16 * 1024, async (body) => {
    if (!body) return;
    try {
      const settings = await modelsService.updateModelSettings(slug, body);
      const safeSlug = String(slug || '').trim().toLowerCase();
      await cacheSetJson(`gw:cache:models:settings:${safeSlug}`, settings, 30);
      await cacheSetJson(`gw:cache:models:overview:anon`, null, 1).catch(() => {}); // no-op-ish
      sendJson(res, 200, settings);
    } catch (err) {
      sendError(res, err.httpStatus || 400, err.message);
    }
  });
}

export async function handleDeleteInstalledModel(modelsService, rawModelId, res) {
  try {
    const modelId = decodeURIComponent(rawModelId || '');
    const out = await modelsService.deleteInstalledModel(modelId);
    sendJson(res, 200, out);
  } catch (err) {
    sendError(res, err.httpStatus || 400, err.message);
  }
}

export async function handleDeleteModelSource(modelsService, modelId, res) {
  try {
    const out = await modelsService.deleteModelSource(modelId);
    sendJson(res, 200, out);
  } catch (err) {
    sendError(res, err.httpStatus || 400, err.message);
  }
}

export async function handleDeleteStaging(modelsService, stagingId, res) {
  return handleDeleteModelSource(modelsService, stagingId, res);
}

export function handleStreamModelJob(modelsService, jobId, req, res) {
  const initial = modelsService.getJob(jobId);
  if (!initial) return sendError(res, 404, 'Trabajo no encontrado');

  setCorsHeaders(res, req);
  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
  });

  let closed = false;
  const unsubscribe = modelsService.subscribeJob(jobId, (snap) => {
    if (closed) return;
    res.write(`data: ${JSON.stringify(snap)}\n\n`);
    if (snap.status === 'completed' || snap.status === 'failed' || snap.status === 'cancelled') {
      closed = true;
      setImmediate(() => {
        unsubscribe?.();
        res.end();
      });
    }
  });

  req.on('close', () => {
    closed = true;
    unsubscribe?.();
  });
}
