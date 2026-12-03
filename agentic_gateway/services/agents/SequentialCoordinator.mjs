// Simple Domain — Sequential Multiagent Coordinator (Fase 6)
// Ejecuta roles de forma estrictamente secuencial sobre el mismo motor de inferencia
// para evitar contextos concurrentes o múltiples KV caches en RAM modesta.

import { config } from '../../config.mjs';
import { parseToolCall } from '../chat/toolCallHelpers.mjs';

export const MAX_ROLES_PER_RUN = 4;
export const DEFAULT_STEP_TIMEOUT_MS = 30000;
export const DEFAULT_MAX_TOKENS = 512;
export const DEFAULT_HANDOFF_MAX_CHARS = 1200;

function createCoordinatorError(message, httpStatus = 400, code = 'SEQUENTIAL_AGENT_ERROR') {
  const err = new Error(message);
  err.httpStatus = httpStatus;
  err.code = code;
  return err;
}

function normalizeChatUrl(rawUrl) {
  const trimmed = String(rawUrl || '').trim().replace(/\/+$/, '');
  if (!trimmed || /\/v1\/chat\/completions$/i.test(trimmed)) return trimmed;
  try {
    const parsed = new URL(trimmed);
    return !parsed.pathname || parsed.pathname === '/' ? `${trimmed}/v1/chat/completions` : trimmed;
  } catch (err) {
    console.warn('[SequentialCoordinator] URL de motor no estándar:', err?.message || err);
    return trimmed;
  }
}

function compactSummaryText(rawText, maxChars = DEFAULT_HANDOFF_MAX_CHARS) {
  const cleaned = String(rawText || '')
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  if (!cleaned) return '(sin salida)';
  const limit = Math.max(120, Number(maxChars) || DEFAULT_HANDOFF_MAX_CHARS);
  return cleaned.length <= limit ? cleaned : `${cleaned.slice(0, limit - 3).trimEnd()}...`;
}

function resolveAllowedTools(allowedTools, allTools) {
  if (!Array.isArray(allowedTools) || allowedTools.length === 0) return { names: [], schemas: [] };
  const names = [...new Set(allowedTools.map((t) => String(t || '').trim()).filter(Boolean))];
  const allowedSet = new Set(names);
  const schemas = [];
  if (Array.isArray(allTools)) {
    for (const item of allTools) {
      const fn = item?.function || item;
      if (fn?.name && allowedSet.has(fn.name)) schemas.push({ type: 'function', function: fn });
    }
  }
  return { names, schemas };
}

function buildStepMessages({ role, systemPrompt, task, previousHandoff, allowedToolNames }) {
  const baseSys = String(systemPrompt || '').trim()
    || `Eres el agente "${role}". Responde de forma concisa, técnica y directa.`;
  const toolsHint = allowedToolNames.length > 0
    ? `\nHerramientas permitidas exclusivamente para este rol: ${allowedToolNames.join(', ')}.`
    : '\nNo ejecutes herramientas externas; responde únicamente con el análisis o resultado solicitado.';
  const userContent = previousHandoff
    ? `Handoff compacto del paso previo (${previousHandoff.role}):\n${previousHandoff.summary}\n\nTarea actual:\n${task}`
    : task;
  return [{ role: 'system', content: `${baseSys}${toolsHint}` }, { role: 'user', content: userContent }];
}

function resolveStepTokens(data, messages, replyText) {
  const usage = data?.usage;
  if (usage && Number.isFinite(Number(usage.total_tokens))) {
    return Math.max(0, Math.round(Number(usage.total_tokens)));
  }
  const p = Number(usage?.prompt_tokens);
  const c = Number(usage?.completion_tokens);
  if (Number.isFinite(p) || Number.isFinite(c)) {
    return Math.max(0, Math.round((Number.isFinite(p) ? p : 0) + (Number.isFinite(c) ? c : 0)));
  }
  const promptChars = messages.reduce((sum, m) => sum + String(m?.content || '').length, 0);
  return Math.max(1, Math.ceil((promptChars + String(replyText || '').length) / 3.8));
}

/** Coordina roles especializados de forma estrictamente secuencial sobre un único motor. */
export class SequentialCoordinator {
  constructor(opts = {}) {
    this.engineUrl = opts.engineUrl || null;
    this.runtimeTargetManager = opts.runtimeTargetManager || null;
    this.fetchClient = opts.fetchClient || globalThis.fetch;
    this.model = opts.model || 'relic_core';
    this.maxRoles = Math.min(MAX_ROLES_PER_RUN, Math.max(1, Number(opts.maxRoles) || MAX_ROLES_PER_RUN));
    this.stepTimeoutMs = Math.max(50, Number(opts.stepTimeoutMs) || DEFAULT_STEP_TIMEOUT_MS);
    this.maxTokensLimit = Math.max(1, Number(opts.maxTokensLimit) || DEFAULT_MAX_TOKENS);
    this.handoffMaxChars = Math.max(120, Number(opts.handoffMaxChars) || DEFAULT_HANDOFF_MAX_CHARS);
    this.allTools = opts.allTools || null;
    this.executeTool = opts.executeTool || null;
    this.headers = opts.headers || null;
  }

  _validateSteps(steps, maxRolesAllowed) {
    if (!Array.isArray(steps) || steps.length === 0) {
      throw createCoordinatorError('Se requiere al menos un rol en "roles".', 400, 'EMPTY_ROLES');
    }
    if (steps.length > maxRolesAllowed) {
      throw createCoordinatorError(`Máximo ${maxRolesAllowed} roles permitidos por ejecución secuencial.`, 400, 'MAX_ROLES_EXCEEDED');
    }
    return steps.map((step, idx) => {
      if (!step || typeof step !== 'object') throw createCoordinatorError(`El rol en índice ${idx} debe ser un objeto.`, 400, 'INVALID_ROLE');
      const role = String(step.role || '').trim();
      const task = String(step.task || '').trim();
      if (!role || !task) throw createCoordinatorError(`Cada rol requiere "role" y "task" no vacíos (índice ${idx}).`, 400, 'INVALID_ROLE');
      return { role, systemPrompt: typeof step.systemPrompt === 'string' ? step.systemPrompt : '', task, allowedTools: Array.isArray(step.allowedTools) ? step.allowedTools : [], maxTokens: step.maxTokens };
    });
  }

  async _invokeEngine({ targetUrl, headers, payload, timeoutMs }) {
    const controller = new AbortController();
    let timer = null;
    try {
      const timeoutPromise = new Promise((_, reject) => {
        timer = setTimeout(() => {
          const err = createCoordinatorError(`Timeout de paso excedido (${timeoutMs}ms).`, 504, 'STEP_TIMEOUT');
          controller.abort(err);
          reject(err);
        }, timeoutMs);
      });
      const response = await Promise.race([
        this.fetchClient(targetUrl, { method: 'POST', headers, body: JSON.stringify(payload), signal: controller.signal }),
        timeoutPromise,
      ]);
      if (!response || !response.ok) {
        throw createCoordinatorError(`Motor de inferencia respondió HTTP ${response?.status || 502}.`, 502, 'ENGINE_HTTP_ERROR');
      }
      return await response.json();
    } catch (err) {
      if (err?.code === 'STEP_TIMEOUT' || err?.name === 'AbortError') {
        throw createCoordinatorError(`Timeout de paso excedido (${timeoutMs}ms).`, 504, 'STEP_TIMEOUT');
      }
      if (err?.httpStatus) throw err;
      throw createCoordinatorError(`Error invocando motor de inferencia: ${err?.message || err}`, 502, 'ENGINE_FETCH_ERROR');
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async _executeStep({ step, previousHandoff, targetUrl, headers, model, stepTimeoutMs, maxTokensLimit, handoffMaxChars }) {
    const stepStartMs = Date.now();
    const { names: allowedToolNames, schemas: toolSchemas } = resolveAllowedTools(step.allowedTools, this.allTools);
    const messages = buildStepMessages({
      role: step.role, systemPrompt: step.systemPrompt, task: step.task, previousHandoff, allowedToolNames,
    });
    const requestedMax = Number(step.maxTokens);
    const cappedMaxTokens = Number.isFinite(requestedMax) && requestedMax > 0
      ? Math.min(Math.floor(requestedMax), maxTokensLimit)
      : maxTokensLimit;
    const payload = {
      model, stream: false, temperature: 0.2, max_tokens: cappedMaxTokens, messages,
      ...(toolSchemas.length > 0 ? { tools: toolSchemas } : {}),
    };

    const data = await this._invokeEngine({ targetUrl, headers, payload, timeoutMs: stepTimeoutMs });
    let rawContent = String(data?.choices?.[0]?.message?.content || '');
    let totalTokens = resolveStepTokens(data, messages, rawContent);

    if (allowedToolNames.length > 0 && typeof this.executeTool === 'function') {
      const toolCall = parseToolCall(rawContent);
      const toolName = toolCall?.function?.name || toolCall?.name;
      if (toolName && new Set(allowedToolNames).has(toolName)) {
        const remainingMs = Math.max(50, stepTimeoutMs - (Date.now() - stepStartMs));
        const toolRes = await this.executeTool(toolName, toolCall.arguments || {}, {});
        const toolOutput = String(toolRes?.output || toolRes?.content?.[0]?.text || '').slice(0, handoffMaxChars);
        const followUpMessages = [...messages, { role: 'assistant', content: rawContent }, { role: 'tool', content: toolOutput }];
        const followUp = await this._invokeEngine({ targetUrl, headers, payload: { ...payload, messages: followUpMessages }, timeoutMs: remainingMs });
        rawContent = String(followUp?.choices?.[0]?.message?.content || rawContent);
        totalTokens += resolveStepTokens(followUp, followUpMessages, rawContent);
      }
    }

    return { role: step.role, summary: compactSummaryText(rawContent, handoffMaxChars), tokensUsed: totalTokens, durationMs: Math.max(1, Date.now() - stepStartMs) };
  }

  /** Ejecuta la lista ordenada de roles estrictamente uno tras otro. */
  async run(stepsOrInput, runOptions = {}) {
    const isArray = Array.isArray(stepsOrInput);
    const rawSteps = isArray ? stepsOrInput : (stepsOrInput?.roles || stepsOrInput?.steps || []);
    const opts = isArray ? (runOptions || {}) : { ...(stepsOrInput || {}), ...(runOptions || {}) };
    const maxRolesAllowed = Math.min(MAX_ROLES_PER_RUN, Math.max(1, Number(opts.maxRoles || this.maxRoles) || MAX_ROLES_PER_RUN));
    const steps = this._validateSteps(rawSteps, maxRolesAllowed);

    const rawUrl = opts.engineUrl || this.engineUrl || this.runtimeTargetManager?.getActiveChatUrl?.()
      || config.CONVERSATIONAL_ENGINE_URL || config.RELIC_CORE_URL;
    const targetUrl = normalizeChatUrl(rawUrl);
    if (!targetUrl) throw createCoordinatorError('No hay engineUrl activo configurado.', 503, 'ENGINE_UNAVAILABLE');

    const reqHeaders = {
      'Content-Type': 'application/json',
      ...(this.runtimeTargetManager?.isUsingCloud?.() ? (this.runtimeTargetManager.getActiveAuthHeaders?.() || {}) : {}),
      ...(this.headers || {}), ...(opts.headers || {}),
    };
    const stepTimeoutMs = Math.max(50, Number(opts.stepTimeoutMs || this.stepTimeoutMs) || DEFAULT_STEP_TIMEOUT_MS);
    const maxTokensLimit = Math.max(1, Number(opts.maxTokensLimit || this.maxTokensLimit) || DEFAULT_MAX_TOKENS);
    const handoffMaxChars = Math.max(120, Number(opts.handoffMaxChars || this.handoffMaxChars) || DEFAULT_HANDOFF_MAX_CHARS);
    const activeModel = String(opts.model || this.model || 'relic_core').trim() || 'relic_core';

    const results = [];
    let previousHandoff = null;
    let totalTokensUsed = 0;
    const runStartMs = Date.now();

    // Ejecución estrictamente secuencial (sin concurrencia ni Promise.all)
    for (const step of steps) {
      const stepResult = await this._executeStep({
        step, previousHandoff, targetUrl, headers: reqHeaders, model: activeModel,
        stepTimeoutMs, maxTokensLimit, handoffMaxChars,
      });
      results.push(stepResult);
      totalTokensUsed += stepResult.tokensUsed;
      previousHandoff = { role: stepResult.role, summary: stepResult.summary };
    }

    return {
      steps: results,
      finalSummary: results[results.length - 1]?.summary || '',
      totalTokensUsed,
      totalDurationMs: Math.max(1, Date.now() - runStartMs),
      rolesExecuted: results.length,
    };
  }
}
