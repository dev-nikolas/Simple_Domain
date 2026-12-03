// Simple Domain — Rutas de Coordinación Multiagente Secuencial (Fase 6)

import { sendError, sendJson } from '../views/jsonView.mjs';
import { parseJsonBody } from '../utils/httpBodyParser.mjs';
import { resolveSessionUser } from '../controllers/sessionController.mjs';
import {
  SequentialCoordinator,
  DEFAULT_MAX_TOKENS,
  DEFAULT_STEP_TIMEOUT_MS,
} from '../services/agents/SequentialCoordinator.mjs';
import { tokenUsageTracker } from '../services/tokenUsageTracker.mjs';

export async function handleAgentRoutes({
  pathname,
  req,
  res,
  activeRuntimeManager,
  allTools,
  executeTool,
}) {
  if (pathname !== '/v1/agents/sequential' || req.method !== 'POST') {
    return false;
  }

  const authUser = await resolveSessionUser(req, res);
  if (!authUser) return true;

  await parseJsonBody(req, res, 64 * 1024, async (body) => {
    if (!body || typeof body !== 'object') return;

    const roles = Array.isArray(body.roles) ? body.roles : body.steps;
    if (!Array.isArray(roles) || roles.length === 0) {
      return sendError(res, 400, 'Se requiere un arreglo no vacío en "roles".', req);
    }

    const requestedMaxTokens = Number(body.maxTokensLimit);
    const maxTokensLimit = Number.isFinite(requestedMaxTokens) && requestedMaxTokens > 0
      ? Math.min(DEFAULT_MAX_TOKENS, Math.floor(requestedMaxTokens))
      : DEFAULT_MAX_TOKENS;

    const requestedTimeout = Number(body.stepTimeoutMs);
    const stepTimeoutMs = Number.isFinite(requestedTimeout) && requestedTimeout > 0
      ? Math.min(DEFAULT_STEP_TIMEOUT_MS, Math.floor(requestedTimeout))
      : DEFAULT_STEP_TIMEOUT_MS;

    const coordinator = new SequentialCoordinator({
      runtimeTargetManager: activeRuntimeManager,
      allTools,
      executeTool,
      model: typeof body.model === 'string' && body.model.trim() ? body.model.trim() : 'relic_core',
      maxTokensLimit,
      stepTimeoutMs,
    });

    try {
      const result = await coordinator.run(roles);
      if (result.totalTokensUsed > 0) {
        tokenUsageTracker.recordInference({
          modelId: typeof body.model === 'string' && body.model.trim() ? body.model.trim() : 'relic_core',
          promptTokens: 0,
          completionTokens: result.totalTokensUsed,
          durationMs: result.totalDurationMs,
          userId: authUser.id,
          authHeader: req?.headers?.authorization || null,
        });
      }
      return sendJson(res, 200, { ok: true, ...result }, req);
    } catch (err) {
      return sendError(
        res,
        err?.httpStatus || 502,
        err?.message || 'Error en coordinación secuencial de agentes',
        req
      );
    }
  });

  return true;
}
