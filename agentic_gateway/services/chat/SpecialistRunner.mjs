import crypto from 'node:crypto';
import os from 'node:os';
import { executeTool, getEnabledChatTools } from '../../tools/index.mjs';
import { parseToolCall, ensureClosedToolCall } from './toolCallHelpers.mjs';

const DEFAULT_MAX_STEPS = 4;
const HARD_MAX_STEPS = 8;
const DEFAULT_TIMEOUT_MS = 45_000;
const MAX_TIMEOUT_MS = 120_000;
const DEFAULT_MAX_OUTPUT_CHARS = 1200;
const HARD_MAX_OUTPUT_CHARS = 1200;
const MAX_RECEIPT_BYTES = 8 * 1024;
const DELEGATE_TOOL_NAME = 'delegate_specialist_task';

const MUTATING_TOOLS = new Set([
  'write_file',
  'create_folder',
  'edit_file',
  'run_code',
  'relic_shell_exec',
  'ssh',
  'port_scan',
  'github_clone_repo',
  'github_download_file',
  'create_document',
  'relic_fs_modify',
  'relic_memorize',
]);

function clampInt(value, fallback, min, max) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.trunc(n)));
}

function safeString(value, max = 4000) {
  const s = typeof value === 'string' ? value : (value == null ? '' : String(value));
  if (s.length <= max) return s;
  return `${s.slice(0, Math.max(0, max - 1))}…`;
}

function normalizeStringArray(value, maxItems = 20, maxItemChars = 2000) {
  if (!Array.isArray(value)) return [];
  return value
    .map((v) => safeString(v, maxItemChars).trim())
    .filter(Boolean)
    .slice(0, maxItems);
}

function truncateText(text, maxChars) {
  const s = String(text || '');
  if (s.length <= maxChars) return { text: s, truncated: false };
  return { text: `${s.slice(0, Math.max(0, maxChars - 1))}…`, truncated: true };
}

function byteLenUtf8(str) {
  return Buffer.byteLength(String(str || ''), 'utf8');
}

function normalizeBaseUrl(rawUrl, fallback = '') {
  const cleaned = String(rawUrl || fallback)
    .trim()
    .replace(/\/v1\/chat\/completions\/?$/i, '')
    .replace(/\/+$/, '');
  return cleaned || fallback;
}

function stableStringify(value) {
  if (value === null || value === undefined) return JSON.stringify(value);
  if (typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map((v) => stableStringify(v)).join(',')}]`;
  const keys = Object.keys(value).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(value[k])}`).join(',')}}`;
}

class AsyncMutex {
  constructor({ maxWaiters = 16, waitTimeoutMs = 30_000 } = {}) {
    this.maxWaiters = maxWaiters;
    this.waitTimeoutMs = waitTimeoutMs;
    this._locked = false;
    this._waiters = [];
  }

  _makeReleaser() {
    let released = false;
    return () => {
      if (released) return;
      released = true;
      this._locked = false;
      while (this._waiters.length > 0) {
        const next = this._waiters.shift();
        if (next.settled) continue;
        next.settled = true;
        clearTimeout(next.timer);
        this._locked = true;
        next.resolve(this._makeReleaser());
        return;
      }
    };
  }

  async lock(timeoutMs = this.waitTimeoutMs) {
    if (!this._locked) {
      this._locked = true;
      return this._makeReleaser();
    }
    if (this._waiters.length >= this.maxWaiters) {
      const err = new Error('SPECIALIST_QUEUE_FULL: cola FIFO local saturada.');
      err.code = 'SPECIALIST_QUEUE_FULL';
      throw err;
    }
    return new Promise((resolve, reject) => {
      const waiter = { settled: false, timer: null, resolve, reject };
      waiter.timer = setTimeout(() => {
        if (waiter.settled) return;
        waiter.settled = true;
        const idx = this._waiters.indexOf(waiter);
        if (idx >= 0) this._waiters.splice(idx, 1);
        const err = new Error('SPECIALIST_LOCK_TIMEOUT: espera en cola FIFO excedida.');
        err.code = 'SPECIALIST_LOCK_TIMEOUT';
        reject(err);
      }, timeoutMs);
      waiter.timer.unref?.();
      this._waiters.push(waiter);
    });
  }
}

const localEngineMutex = new AsyncMutex();

export class SpecialistRunner {
  constructor({
    fetchClient = globalThis.fetch,
    runtimeTargetManager = null,
    modelRegistryStore = null,
    allTools = null,
    mcpClient = null,
    defaultModel = 'default',
  } = {}) {
    this.fetchClient = fetchClient;
    this.runtimeTargetManager = runtimeTargetManager;
    this.modelRegistryStore = modelRegistryStore;
    this.allTools = allTools;
    this.mcpClient = mcpClient;
    this.defaultModel = defaultModel;
  }

  _isLocalTarget(url) {
    const local = normalizeBaseUrl(this.runtimeTargetManager?.getLocalEngineUrl?.() || process.env.RELIC_SERVER_URL || 'http://127.0.0.1:8080');
    const target = normalizeBaseUrl(url);
    return target === local || /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/i.test(target);
  }

  _pickRemoteFallbackUrl() {
    if (!this.runtimeTargetManager) return null;
    const endpoints = typeof this.runtimeTargetManager.getCloudEndpoints === 'function'
      ? this.runtimeTargetManager.getCloudEndpoints()
      : [];
    const healthy = endpoints.filter((u) => {
      if (typeof this.runtimeTargetManager._isNodeCircuitOpen === 'function') {
        return !this.runtimeTargetManager._isNodeCircuitOpen(u);
      }
      return true;
    });
    const pool = healthy.length > 0 ? healthy : endpoints;
    return pool[0] || null;
  }

  async _resolveMinRamMb(requestedModel = null) {
    try {
      if (!this.modelRegistryStore?.readRegistry) return 0;
      const reg = await this.modelRegistryStore.readRegistry();
      const modelId = requestedModel || reg?.activeModelId || reg?.activeDraftModelId || null;
      const candidates = [];
      if (Array.isArray(reg?.models)) candidates.push(...reg.models);
      if (Array.isArray(reg?.installed)) candidates.push(...reg.installed);
      if (reg?.activeModel && typeof reg.activeModel === 'object') candidates.push(reg.activeModel);
      for (const m of candidates) {
        if (!m || typeof m !== 'object') continue;
        const id = m.id || m.modelId || m.slug || m.path;
        if (modelId && id && String(id) !== String(modelId)) continue;
        const minRam = Number(m.min_ram_mb ?? m.minRamMb ?? m.min_ram_MB ?? 0);
        if (Number.isFinite(minRam) && minRam > 0) return minRam;
      }
      // fallback: registry-level hint
      const regMin = Number(reg?.min_ram_mb ?? reg?.minRamMb ?? 0);
      return Number.isFinite(regMin) && regMin > 0 ? regMin : 0;
    } catch {
      return 0;
    }
  }

  _checkRamBudget(minRamMb) {
    const min = Number(minRamMb);
    if (!Number.isFinite(min) || min <= 0) return { ok: true, minRamMb: 0, freeMb: Math.round(os.freemem() / (1024 * 1024)) };
    const freeMb = os.freemem() / (1024 * 1024);
    return { ok: freeMb >= min, minRamMb: Math.round(min), freeMb: Math.round(freeMb) };
  }

  _buildAllowlist({ userRole = 'user', constraints = {}, readOnly = true } = {}) {
    const enabled = getEnabledChatTools(this.allTools, { userRole });
    const enabledNames = new Set(enabled.map((t) => (t.function || t).name).filter(Boolean));
    // Never allow recursion
    enabledNames.delete(DELEGATE_TOOL_NAME);

    const requested = Array.isArray(constraints.allowed_tools)
      ? constraints.allowed_tools.map((x) => String(x || '').trim()).filter(Boolean)
      : null;

    let finalNames;
    if (requested && requested.length > 0) {
      finalNames = requested.filter((n) => enabledNames.has(n));
    } else {
      finalNames = [...enabledNames];
    }

    if (readOnly) {
      finalNames = finalNames.filter((n) => !MUTATING_TOOLS.has(n));
    }

    // enforce no recursion even if someone passed weird value
    finalNames = finalNames.filter((n) => n !== DELEGATE_TOOL_NAME);
    return new Set(finalNames);
  }

  _buildSystemPrompt({ domain, constraints, outputSchema }) {
    const lang = safeString(constraints?.language || 'es', 16) || 'es';
    const schemaHint = outputSchema && typeof outputSchema === 'object'
      ? `\nEsquema de salida esperado (guía): ${safeString(JSON.stringify(outputSchema), 1200)}`
      : '';
    return [
      'Eres un subagente especialista aislado. Resuelves SOLO la subtarea asignada.',
      `Dominio: ${safeString(domain || 'general', 80)}.`,
      `Responde en idioma: ${lang}.`,
      'No tienes memoria del chat principal. No inventes datos. Usa solo el contexto proporcionado y resultados reales de herramientas.',
      'Si usas herramientas, hazlo de forma mínima y determinista. No delegues a otros especialistas.',
      'Devuelve un resultado claro y compacto, con evidencia cuando corresponda.',
      schemaHint,
    ].filter(Boolean).join('\n');
  }

  _buildUserMessage({ goal, inputs, constraints }) {
    const parts = [];
    parts.push(`Objetivo:\n${safeString(goal || '', 4000)}`);
    const ctxNotes = safeString(inputs?.context_notes || '', 3000);
    if (ctxNotes) parts.push(`Contexto:\n${ctxNotes}`);
    const docRefs = normalizeStringArray(inputs?.doc_refs, 20, 500);
    if (docRefs.length > 0) parts.push(`Referencias de documentos:\n- ${docRefs.join('\n- ')}`);
    const snippets = normalizeStringArray(inputs?.snippets, 12, 1500);
    if (snippets.length > 0) {
      parts.push(`Snippets:\n${snippets.map((s, i) => `[${i + 1}] ${s}`).join('\n')}`);
    }
    const maxOut = clampInt(constraints?.max_output_chars, DEFAULT_MAX_OUTPUT_CHARS, 200, HARD_MAX_OUTPUT_CHARS);
    parts.push(`Restricciones de salida: resumen <= 1200 chars, payload total <= 8KB, max_output_chars=${maxOut}.`);
    parts.push('Devuelve SOLO un objeto JSON con forma: {"summary":"...","deliverables":[],"evidence":[],"notes"?: "..."}');
    return parts.join('\n\n');
  }

  _parseSpecialistJson(text) {
    const raw = String(text || '').trim();
    if (!raw) return null;
    const m = raw.match(/\{[\s\S]*\}/);
    if (!m) return null;
    try {
      const obj = JSON.parse(m[0]);
      return obj && typeof obj === 'object' ? obj : null;
    } catch {
      return null;
    }
  }
  _normalizeReceipt({ taskId, status, summary, deliverables = [], evidence = [], metrics = {}, error = null, truncated = false }) {
    const maxSummary = HARD_MAX_OUTPUT_CHARS;
    const summaryTrunc = truncateText(String(summary || ''), maxSummary);
    let receipt = {
      task_id: taskId,
      status: status === 'completed' ? 'completed' : 'failed',
      summary: summaryTrunc.text,
      deliverables: Array.isArray(deliverables) ? deliverables : [],
      evidence: Array.isArray(evidence) ? evidence : [],
      metrics: metrics && typeof metrics === 'object' ? metrics : {},
      ...(error ? { error: safeString(error, 500) } : {}),
      ...((summaryTrunc.truncated || truncated) ? { truncated: true } : {}),
    };

    // Enforce total payload <= 8KB by shrinking deliverables/evidence/summary.
    const shrink = () => {
      let json = JSON.stringify(receipt);
      if (byteLenUtf8(json) <= MAX_RECEIPT_BYTES) return json;

      // Drop evidence details first
      if (receipt.evidence.length > 0) {
        receipt.evidence = receipt.evidence.slice(0, 3).map((e) => {
          if (typeof e === 'string') return safeString(e, 200);
          if (e && typeof e === 'object') {
            const out = {};
            for (const [k, v] of Object.entries(e).slice(0, 6)) out[k] = safeString(typeof v === 'string' ? v : JSON.stringify(v), 200);
            return out;
          }
          return safeString(String(e), 200);
        });
        receipt.truncated = true;
        json = JSON.stringify(receipt);
        if (byteLenUtf8(json) <= MAX_RECEIPT_BYTES) return json;
      }

      // Shrink deliverables
      if (receipt.deliverables.length > 0) {
        receipt.deliverables = receipt.deliverables.slice(0, 3).map((d) => {
          if (typeof d === 'string') return safeString(d, 200);
          if (d && typeof d === 'object') {
            const out = {};
            for (const [k, v] of Object.entries(d).slice(0, 6)) out[k] = safeString(typeof v === 'string' ? v : JSON.stringify(v), 200);
            return out;
          }
          return safeString(String(d), 200);
        });
        receipt.truncated = true;
        json = JSON.stringify(receipt);
        if (byteLenUtf8(json) <= MAX_RECEIPT_BYTES) return json;
      }

      // Shrink summary progressively
      for (const lim of [800, 500, 300, 160]) {
        receipt.summary = truncateText(receipt.summary, lim).text;
        receipt.truncated = true;
        json = JSON.stringify(receipt);
        if (byteLenUtf8(json) <= MAX_RECEIPT_BYTES) return json;
      }

      // Last resort
      receipt.deliverables = [];
      receipt.evidence = [];
      receipt.summary = truncateText(receipt.summary, 120).text;
      receipt.truncated = true;
      return JSON.stringify(receipt);
    };

    shrink();
    // final guard
    let finalJson = JSON.stringify(receipt);
    if (byteLenUtf8(finalJson) > MAX_RECEIPT_BYTES) {
      receipt = {
        task_id: taskId,
        status: receipt.status,
        summary: truncateText(receipt.summary, 100).text,
        deliverables: [],
        evidence: [],
        metrics: { truncated: true },
        truncated: true,
        ...(error ? { error: safeString(error, 120) } : {}),
      };
      finalJson = JSON.stringify(receipt);
    }
    return receipt;
  }

  async run(input = {}, ctx = {}) {
    const startedAt = Date.now();
    const taskId = safeString(input.task_id || `tsk_${crypto.randomUUID().slice(0, 10)}`, 80) || `tsk_${crypto.randomUUID().slice(0, 10)}`;
    const goal = safeString(input.goal, 4000).trim();
    const domain = safeString(input.domain || 'general', 80).trim() || 'general';
    const constraints = (input.constraints && typeof input.constraints === 'object') ? input.constraints : {};
    const inputs = (input.inputs && typeof input.inputs === 'object') ? input.inputs : {};
    const readOnly = constraints.read_only !== false; // default true
    const maxSteps = clampInt(input.max_steps, DEFAULT_MAX_STEPS, 1, HARD_MAX_STEPS);
    const timeoutMs = clampInt(input.budget?.timeout_ms, DEFAULT_TIMEOUT_MS, 1000, MAX_TIMEOUT_MS);
    const maxTokens = clampInt(input.budget?.max_tokens, 512, 64, 2048);
    const requestedModel = safeString(input?.model || ctx?.model || '', 200) || null;

    if (!goal) {
      return this._normalizeReceipt({
        taskId, status: 'failed', summary: 'Falta goal para delegación.',
        error: 'INVALID_INPUT: goal is required', metrics: { duration_ms: Date.now() - startedAt },
      });
    }

    const allowlist = this._buildAllowlist({ userRole: ctx.userRole || 'user', constraints, readOnly });
    const allowlistArr = [...allowlist];

    // Resolve target: prefer local engine for execution; Guard 5 applies to local.
    const localBase = normalizeBaseUrl(this.runtimeTargetManager?.getLocalEngineUrl?.() || process.env.RELIC_SERVER_URL || 'http://127.0.0.1:8080');
    const localChatUrl = `${localBase}/v1/chat/completions`;
    let targetChatUrl = localChatUrl;
    let targetIsLocal = true;
    let fallbackReason = null;

    const minRamMb = await this._resolveMinRamMb(requestedModel);
    const ramCheck = this._checkRamBudget(minRamMb);
    if (!ramCheck.ok) {
      const remote = this._pickRemoteFallbackUrl();
      if (remote) {
        targetChatUrl = `${normalizeBaseUrl(remote)}/v1/chat/completions`;
        targetIsLocal = false;
        fallbackReason = `min_ram_mb_exceeded:${ramCheck.minRamMb}>${ramCheck.freeMb}`;
      } else {
        return this._normalizeReceipt({
          taskId,
          status: 'failed',
          summary: 'RAM insuficiente para ejecutar el especialista en motor local y no hay endpoint remoto de fallback.',
          error: `LOCAL_RAM_BUDGET_EXCEEDED:min_ram_mb=${ramCheck.minRamMb},free_mb=${ramCheck.freeMb}`,
          metrics: { duration_ms: Date.now() - startedAt, min_ram_mb: ramCheck.minRamMb, free_mb: ramCheck.freeMb, read_only: readOnly },
        });
      }
    }

    const systemPrompt = this._buildSystemPrompt({ domain, constraints, outputSchema: input.output_schema });
    const userMessage = this._buildUserMessage({ goal, inputs, constraints });
    const messages = [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userMessage },
    ];

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(new Error('SPECIALIST_TIMEOUT')), timeoutMs);

    const metrics = {
      task_id: taskId,
      steps: 0,
      tool_calls: 0,
      duration_ms: 0,
      read_only: readOnly,
      local_engine: targetIsLocal,
      allowlist_size: allowlistArr.length,
      fallback_reason: fallbackReason,
      min_ram_mb: ramCheck.minRamMb,
      free_mb: ramCheck.freeMb,
    };

    const executeWithLocalLock = async (fn) => {
      if (!targetIsLocal) return fn();
      const release = await localEngineMutex.lock(timeoutMs);
      try {
        return await fn();
      } finally {
        release();
      }
    };

    try {
      const result = await executeWithLocalLock(async () => {
        return this._runLoop({
          taskId,
          messages,
          allowlist,
          maxSteps,
          maxTokens,
          targetChatUrl,
          targetIsLocal,
          controller,
          ctx,
          readOnly,
          metrics,
          requestedModel,
        });
      });
      clearTimeout(timer);
      metrics.duration_ms = Date.now() - startedAt;
      return this._normalizeReceipt({ ...result, taskId, metrics });
    } catch (err) {
      clearTimeout(timer);
      metrics.duration_ms = Date.now() - startedAt;
      const isTimeout = err?.name === 'AbortError' || /TIMEOUT/i.test(String(err?.message || ''));
      return this._normalizeReceipt({
        taskId,
        status: 'failed',
        summary: isTimeout ? 'La subtarea delegada excedió el tiempo límite.' : 'La subtarea delegada falló durante la ejecución.',
        error: isTimeout ? 'SPECIALIST_TIMEOUT' : safeString(err?.message || String(err), 400),
        metrics,
      });
    }
  }
  async _runLoop({ taskId, messages, allowlist, maxSteps, maxTokens, targetChatUrl, targetIsLocal, controller, ctx, readOnly, metrics, requestedModel }) {
    const toolObservations = [];
    let lastToolSig = '';
    const evidence = [];
    const deliverables = [];

    for (let step = 0; step < maxSteps; step++) {
      metrics.steps = step + 1;
      const payload = {
        model: requestedModel || this.defaultModel || 'default',
        messages,
        stream: false,
        temperature: 0.2,
        max_tokens: maxTokens,
      };

      const headers = {
        'Content-Type': 'application/json',
        ...(targetIsLocal ? { 'X-Relic-Cache-Policy': 'no-insert' } : (this.runtimeTargetManager?.getCloudAuthHeaders?.() || {})),
      };

      const resp = await this.fetchClient(targetChatUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
        signal: controller.signal,
      });

      if (!resp.ok) {
        const bodyText = await resp.text().catch(() => '');
        throw new Error(`ENGINE_HTTP_${resp.status}:${safeString(bodyText, 200)}`);
      }

      const json = await resp.json();
      const content = String(json?.choices?.[0]?.message?.content || json?.choices?.[0]?.text || '').trim();
      const toolCall = parseToolCall(content);

      if (!toolCall) {
        // Final answer
        const parsed = this._parseSpecialistJson(content);
        const rawSummary = String(parsed?.summary || content || 'Subtarea completada sin salida textual.');
        const parsedDeliverables = Array.isArray(parsed?.deliverables) ? parsed.deliverables : [];
        const parsedEvidence = Array.isArray(parsed?.evidence) ? parsed.evidence : [];
        const mergedEvidence = [...evidence, ...parsedEvidence].slice(0, 8);
        const mergedDeliverables = [...deliverables, ...parsedDeliverables].slice(0, 8);
        if (toolObservations.length > 0 && mergedDeliverables.length === 0) {
          mergedDeliverables.push({ type: 'tool_observations', count: toolObservations.length });
        }
        return {
          status: 'completed',
          summary: rawSummary,
          deliverables: mergedDeliverables,
          evidence: mergedEvidence,
          truncated: rawSummary.length > HARD_MAX_OUTPUT_CHARS,
        };
      }

      const toolName = String(toolCall.function?.name || toolCall.name || '').trim();
      const args = (toolCall.arguments && typeof toolCall.arguments === 'object') ? toolCall.arguments : {};

      // Guard: recursion prohibition
      if (toolName === DELEGATE_TOOL_NAME) {
        metrics.tool_calls += 1;
        evidence.push({ type: 'blocked_tool', name: toolName, reason: 'recursive_delegation_blocked' });
        messages.push(
          { role: 'assistant', content: ensureClosedToolCall(content) },
          { role: 'tool', content: 'Error: recursive delegation is not allowed (delegate_specialist_task blocked).' },
          { role: 'user', content: 'No delegues de nuevo. Responde directamente con el mejor resultado posible en JSON.' }
        );
        continue;
      }

      // Allowlist enforcement
      if (!allowlist.has(toolName)) {
        metrics.tool_calls += 1;
        evidence.push({ type: 'blocked_tool', name: toolName, reason: 'not_in_allowlist_or_read_only' });
        messages.push(
          { role: 'assistant', content: ensureClosedToolCall(content) },
          { role: 'tool', content: `Error: tool not allowed in specialist context (${toolName}).` },
          { role: 'user', content: 'Esa herramienta no está permitida. Continúa sin ella y responde en JSON.' }
        );
        continue;
      }

      // Read-only guard (defense in depth)
      if (readOnly && MUTATING_TOOLS.has(toolName)) {
        metrics.tool_calls += 1;
        evidence.push({ type: 'blocked_tool', name: toolName, reason: 'read_only' });
        messages.push(
          { role: 'assistant', content: ensureClosedToolCall(content) },
          { role: 'tool', content: `Error: tool blocked by read_only constraint (${toolName}).` },
          { role: 'user', content: 'La subtarea es read_only. No uses herramientas mutantes. Responde en JSON.' }
        );
        continue;
      }

      const sig = `${toolName}\n${stableStringify(args)}`;
      if (sig === lastToolSig) {
        messages.push(
          { role: 'assistant', content: ensureClosedToolCall(content) },
          { role: 'tool', content: `Duplicate tool call blocked for ${toolName}. Use the previous result and answer now.` },
          { role: 'user', content: 'No repitas la misma llamada. Responde ahora en JSON.' }
        );
        continue;
      }

      metrics.tool_calls += 1;
      lastToolSig = sig;

      const toolRes = await executeTool(toolName, args, {
        abortSignal: controller.signal,
        workspaceRoot: ctx.activeWorkspaceRoot || process.cwd(),
        allowedPaths: Array.isArray(ctx.allowedPaths) ? ctx.allowedPaths : [],
        requireAllowedPaths: true,
        requestedBy: `delegate:${taskId}`,
        userRole: ctx.userRole || 'user',
        mcpClient: this.mcpClient,
        relicMemoryStore: null, // NO memoria usuario
        specialistRunner: null,  // no recursion
      });

      const toolStatus = toolRes.status === 'error' || toolRes.isError ? 'error' : 'done';
      const toolOutput = safeString(toolRes.output || toolRes.content?.[0]?.text || '(sin salida)', 2000);
      toolObservations.push({ name: toolName, status: toolStatus, output: toolOutput });
      evidence.push({ type: 'tool', name: toolName, status: toolStatus, ms: toolRes.ms || 0, truncated: Boolean(toolRes.truncated) });

      if (toolStatus === 'error' && (toolRes.code === 'ERR_FORBIDDEN_TOOL' || toolRes.statusCode === 403)) {
        // hard stop on permission issues
        messages.push(
          { role: 'assistant', content: ensureClosedToolCall(content) },
          { role: 'tool', content: toolOutput },
        );
        continue;
      }

      messages.push(
        { role: 'assistant', content: ensureClosedToolCall(content) },
        { role: 'tool', content: toolOutput },
      );
    }

    // max steps exhausted
    const summary = toolObservations.length > 0
      ? `Subtarea incompleta: se alcanzó max_steps=${maxSteps}. Última observación: ${safeString(toolObservations[toolObservations.length - 1]?.output || '', 300)}`
      : `Subtarea incompleta: se alcanzó max_steps=${maxSteps} sin resultado final.`;
    return {
      status: 'failed',
      summary,
      deliverables: toolObservations.length > 0 ? [{ type: 'partial_tool_observations', count: toolObservations.length }] : [],
      evidence,
      error: 'MAX_STEPS_EXCEEDED',
    };
  }
}
