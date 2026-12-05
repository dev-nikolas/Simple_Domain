// Simple Domain — Bootstrap Controller
// Endpoint consolidado post-login: sessionsSummary + modelsOverview + engineStatus.

import { sendJson } from '../views/jsonView.mjs';
import { resolveSessionUser } from './sessionController.mjs';
import { getModelsOverviewData } from './modelsController.mjs';

function asErrorMessage(err) {
  if (!err) return 'Error desconocido';
  if (typeof err === 'string') return err;
  return err.message || String(err);
}

export async function handleBootstrap({
  req,
  res,
  sessionStore,
  modelsService,
  activeRuntimeManager,
}) {
  const authUser = await resolveSessionUser(req, res);
  if (!authUser) return;

  const tasks = {
    sessionsSummary: async () => {
      const list = await sessionStore.list(authUser.id);
      return Array.isArray(list) ? list : [];
    },
    modelsOverview: async () => {
      if (!modelsService || typeof modelsService.getOverview !== 'function') {
        return { installed: [], activeModelId: null, engine: { online: false } };
      }
      const { data } = await getModelsOverviewData(modelsService, req);
      return data;
    },
    engineStatus: async () => {
      if (!activeRuntimeManager || typeof activeRuntimeManager.getRuntimeStatus !== 'function') {
        return { ok: false, reason: 'RUNTIME_UNAVAILABLE' };
      }
      return await activeRuntimeManager.getRuntimeStatus();
    },
  };

  const entries = await Promise.allSettled(
    Object.entries(tasks).map(async ([key, fn]) => [key, await fn()])
  );

  const payload = {
    sessionsSummary: [],
    modelsOverview: null,
    engineStatus: null,
  };
  const errors = {};

  for (const entry of entries) {
    if (entry.status === 'fulfilled') {
      const [key, value] = entry.value;
      payload[key] = value;
    } else {
      // No debería ocurrir por la forma del map, pero por seguridad.
      errors.bootstrap = asErrorMessage(entry.reason);
    }
  }

  // Mapear rechazos por clave (Promise.allSettled sobre wrappers preserva orden).
  // Reconstruimos por índice para asociar errores a cada clave.
  const keys = Object.keys(tasks);
  entries.forEach((entry, idx) => {
    const key = keys[idx];
    if (entry.status === 'rejected') {
      errors[key] = asErrorMessage(entry.reason);
      if (key === 'sessionsSummary') payload.sessionsSummary = [];
      if (key === 'modelsOverview') payload.modelsOverview = { error: errors[key] };
      if (key === 'engineStatus') payload.engineStatus = { ok: false, error: errors[key] };
    }
  });

  if (Object.keys(errors).length > 0) {
    payload.errors = errors;
    payload.partial = true;
  } else {
    payload.partial = false;
  }

  return sendJson(res, 200, payload, req);
}
