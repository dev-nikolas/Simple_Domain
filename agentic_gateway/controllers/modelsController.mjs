// Simple Domain — Models Controller (REST + SSE Progress Streaming)
import { parseJsonBody } from '../utils/httpBodyParser.mjs';
import { sendJson, sendError } from '../views/jsonView.mjs';
import { inspectHuggingFaceModel } from '../services/models/hfInspector.mjs';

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

export function handleGetModelsOverview(modelsService, res) {
  return modelsService
    .getOverview()
    .then((data) => sendJson(res, 200, data))
    .catch((err) => {
      console.error('[ModelsController] Error consultando modelos:', err);
      sendError(res, err.httpStatus || 500, err.message || 'Error consultando catálogo de modelos');
    });
}

export function handleStartModelDownload(modelsService, req, res) {
  return parseJsonBody(req, res, 16 * 1024, async (body) => {
    if (!body) return;
    try {
      const job = await modelsService.startDownload(body.source, body.hfToken);
      sendJson(res, 202, { job });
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
      const result = await modelsService.activateModel({
        modelId: body.modelId,
        draftModelId: body.draftModelId || null,
      });
      sendJson(res, 200, result);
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
  try {
    const settings = await modelsService.getModelSettings(slug);
    sendJson(res, 200, settings);
  } catch (err) {
    sendError(res, err.httpStatus || 400, err.message);
  }
}

export function handleUpdateModelSettings(modelsService, slug, req, res) {
  return parseJsonBody(req, res, 16 * 1024, async (body) => {
    if (!body) return;
    try {
      const settings = await modelsService.updateModelSettings(slug, body);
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

  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'Access-Control-Allow-Origin': '*',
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
