// Simple Domain — Tool Loop Runner (Capa 3: Inferencia + Bucle de Herramientas Locales y MCP)

import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from '../../config.mjs';
import { createSseEventEmitter } from './SseEventEmitter.mjs';
import { compactContextIfNeeded } from './ContextCompactor.mjs';
import { processSseStream } from '../../controllers/conversationalDispatcher.mjs';
import { tokenUsageTracker } from '../tokenUsageTracker.mjs';
import { executeTool, getToolCategory, isToolEnabled } from '../../tools/index.mjs';
import { evaluateRbacAccess } from '../auth/rbacPolicyGuard.mjs';
import {
  buildRequestContext,
  parseToolCall,
  ensureClosedToolCall,
  extractFileCreationIntent,
  extractPingFallback,
  isRlhfRefusal,
  createToolTagStreamFilter,
  appendTextPart,
  detectUnverifiedExecutionClaim,
} from './toolCallHelpers.mjs';
import { filterToolsByHarnessPack } from '../harness/HarnessPackLoader.mjs';
import { handleDeterministicFallback, recoverFromRlhfRefusal } from './deterministicFallback.mjs';

const MAX_TOOL_STEPS = Math.max(2, Math.min(6, Number(process.env.TOOL_LOOP_MAX_STEPS || 3)));

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_TOOLLOOP_TELEMETRY_PATH = path.resolve(__dirname, '../../data/toolloop_telemetry.ndjson');
const DEFAULT_TOOLLOOP_TELEMETRY_MAX_BYTES = 10 * 1024 * 1024; // 10 MB: rotacion simple a .1

function stableStringify(value) {
  if (value === null || value === undefined) return JSON.stringify(value);
  if (typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map((v) => stableStringify(v)).join(',')}]`;
  const keys = Object.keys(value).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(value[k])}`).join(',')}}`;
}

function compactToolOutputForModel(output, maxChars = 2400) {
  const s = String(output || '');
  if (s.length <= maxChars) return s;
  // Keep tail (tracebacks/errors usually end with the decisive lines).
  const tail = s.slice(-Math.max(1200, Math.floor(maxChars * 0.7)));
  const head = s.slice(0, Math.max(200, maxChars - tail.length - 80));
  return `${head}\n...[salida recortada para caber en contexto; se conserva la cola del error/resultado]...\n${tail}`;
}

function toolCallSignature(toolCall) {
  const name = String(toolCall?.function?.name || toolCall?.name || '').trim();
  const args = toolCall?.arguments && typeof toolCall.arguments === 'object' ? toolCall.arguments : {};
  return `${name}\n${stableStringify(args)}`;
}

function buildToolObservationSummary(toolObservations = [], maxItems = 6) {
  const items = Array.isArray(toolObservations) ? toolObservations.slice(-maxItems) : [];
  if (items.length === 0) return '';
  return items
    .map((o, i) => {
      const out = String(o?.output || '').trim().replace(/\s+/g, ' ').slice(0, 240);
      return `${i + 1}. ${o?.name || 'tool'}: ${out || '(sin salida)'}`;
    })
    .join('\n');
}

export class ToolLoopRunner {
  constructor({
    memoryStore = null,
    fetchClient = globalThis.fetch,
    mcpClient = null,
    allTools = null,
    runtimeTargetManager = null,
    circuitConv,
    intentRouter,
    conversationalEngineUrl,
    relicCoreUrl,
    harnessPackLoader = null,
    telemetryPath = null,
    telemetryMaxBytes = null,
    telemetryAppend = null,
    specialistRunner = null,
  } = {}) {
    this.memoryStore = memoryStore;
    this.fetchClient = fetchClient;
    this.mcpClient = mcpClient;
    this.allTools = allTools;
    this.runtimeTargetManager = runtimeTargetManager;
    this.circuitConv = circuitConv;
    this.intentRouter = intentRouter;
    this.conversationalEngineUrl = conversationalEngineUrl;
    this.relicCoreUrl = relicCoreUrl;
    this.harnessPackLoader = harnessPackLoader;
    this.telemetryPath = telemetryPath || process.env.TOOLLOOP_TELEMETRY_PATH || DEFAULT_TOOLLOOP_TELEMETRY_PATH;
    const maxBytesRaw = telemetryMaxBytes ?? process.env.TOOLLOOP_TELEMETRY_MAX_BYTES ?? DEFAULT_TOOLLOOP_TELEMETRY_MAX_BYTES;
    const maxBytesNum = Number(maxBytesRaw);
    this.telemetryMaxBytes = Number.isFinite(maxBytesNum) && maxBytesNum > 0
      ? maxBytesNum
      : DEFAULT_TOOLLOOP_TELEMETRY_MAX_BYTES;
    this._telemetryAppend = typeof telemetryAppend === 'function' ? telemetryAppend : null;
    this.specialistRunner = specialistRunner;
  }

  async _rotateTelemetryIfNeeded(filePath) {
    // Rotacion simple: si el NDJSON supera el limite, se mueve a .1 (sobrescribe .1 previo)
    // y se crea un archivo nuevo. Estrategia append-only con ventana acotada de disco.
    let st;
    try {
      st = await fs.stat(filePath);
    } catch (err) {
      if (err && err.code === 'ENOENT') return;
      throw err;
    }
    if (!st || st.size < this.telemetryMaxBytes) return;
    const rotatedPath = `${filePath}.1`;
    await fs.rename(filePath, rotatedPath);
  }

  async _appendTelemetryRecord(record) {
    const line = `${JSON.stringify(record)}\n`;
    if (this._telemetryAppend) {
      await this._telemetryAppend(this.telemetryPath, line, record);
      return;
    }
    await fs.mkdir(path.dirname(this.telemetryPath), { recursive: true });
    await this._rotateTelemetryIfNeeded(this.telemetryPath);
    await fs.appendFile(this.telemetryPath, line, 'utf8');
  }

  _persistStepTelemetry(record) {
    // Fire-and-forget: no bloquea el stream SSE. Errores de disco se registran sin romper la respuesta.
    try {
      const p = this._appendTelemetryRecord(record);
      Promise.resolve(p).catch((err) => {
        console.warn('[ToolLoop][telemetry] persist failed:', err?.message || err);
      });
    } catch (err) {
      console.warn('[ToolLoop][telemetry] persist failed:', err?.message || err);
    }
  }

  async _dispatchToolCall({ sse, res, toolCall, allowlist, connectController, activeWorkspaceRoot, allowedPaths, sessionId, userId = null, userRole = 'user', parts }) {
    const toolId = `t_${crypto.randomUUID().slice(0, 8)}`;
    const toolName = toolCall.function?.name || toolCall.name;
    const input = toolCall.arguments || {};
    sse.state('executing_tool', { tool: toolName });
    sse.toolStart({ id: toolId, name: toolName, input });

    let toolStatus = 'done';
    let toolOutput = '';
    let toolMs = 0;
    let truncated = false;
    let approvalId;
    let toolCode;

    const rbac = userId
      ? await evaluateRbacAccess({
        userId,
        userRole,
        toolName,
        toolCategory: getToolCategory(toolName),
        fetchImpl: this.fetchClient,
      })
      : { allowed: true };

    if (!allowlist.has(toolName)) {
      toolStatus = 'error';
      toolOutput = `error: herramienta no permitida (${toolName})`;
    } else if (!rbac.allowed) {
      toolStatus = 'error';
      toolCode = rbac.code || 'RBAC_TOOL_DENIED';
      toolOutput = `error [${toolCode}]: ${rbac.error}`;
    } else {
      const toolRes = await executeTool(toolName, input, {
        abortSignal: connectController.signal,
        workspaceRoot: activeWorkspaceRoot,
        allowedPaths,
        requireAllowedPaths: true,
        requestedBy: sessionId || 'chat',
        userRole,
        mcpClient: this.mcpClient,
        relicMemoryStore: this.memoryStore,
        specialistRunner: this.specialistRunner,
      });
      toolStatus = toolRes.status === 'approval_required'
        ? 'approval_required'
        : (toolRes.status === 'error' || toolRes.isError ? 'error' : 'done');
      toolOutput = toolRes.output || toolRes.content?.[0]?.text || '(sin salida)';
      toolMs = toolRes.ms || 0;
      truncated = Boolean(toolRes.truncated);
      approvalId = toolRes.approvalId;
      toolCode = toolRes.code;
    }

    sse.toolEnd({
      id: toolId, name: toolName, output: toolOutput, status: toolStatus, ms: toolMs, truncated, approvalId,
      ...(toolCode ? { code: toolCode } : {}),
    });

    parts.push({
      type: 'tool', id: toolId, name: toolName, input, status: toolStatus, output: toolOutput, ms: toolMs, truncated,
      ...(approvalId ? { approvalId } : {}),
      ...(toolCode ? { code: toolCode } : {}),
    });

    return { toolStatus, toolOutput };
  }

  recoverFromPingRefusal({ prompt, stepText, allowlist = null } = {}) {
    if (!isToolEnabled('ping')) return null;
    if (allowlist && !allowlist.has('ping')) return null;
    if (!isRlhfRefusal(stepText)) return null;
    const text = String(prompt || '').trim();
    const extracted = extractPingFallback(text);
    if (extracted) {
      return { name: 'ping', arguments: extracted };
    }
    if (!/\b(ping|latencia|conectividad)\b/i.test(text)) return null;
    const hostMatch = text.match(/(?:ping|latencia|conectividad)\s+(?:a|to|hacia|con|de)\s+([a-zA-Z0-9.-]+)/i)
      || text.match(/\ba\s+([a-zA-Z0-9.-]+)/i);
    let host = hostMatch ? hostMatch[1].replace(/[.,;?!]+$/, '') : 'google.com';
    if (!host.includes('.') && host.toLowerCase() !== 'localhost') host = `${host}.com`;
    return { name: 'ping', arguments: { host, count: 3 } };
  }

  async run({ req, res, prompt, sessionId, payload = {}, engineUrl = null, activeModelId = 'default', modelSettings = {}, authHeader = null, userId = null, userRole = 'user', isLocalFallbackRetry = false, emitter = null }) {
    const sse = emitter || createSseEventEmitter(res);
    if (!emitter) sse.init();

    const usingCloud = !isLocalFallbackRetry && Boolean(this.runtimeTargetManager?.isUsingCloud());
    const targetUrl = engineUrl || this.runtimeTargetManager?.getActiveChatUrl() || this.conversationalEngineUrl || this.relicCoreUrl;
    const engineHeaders = {
      'Content-Type': 'application/json',
      ...(usingCloud ? (this.runtimeTargetManager?.getActiveAuthHeaders() || {}) : {}),
    };

    if (!usingCloud && this.circuitConv.isOpen()) {
      console.warn(`[Orchestrator] CircuitBreaker (${targetUrl}) ABIERTO. Cortocircuitando a fallback inmediato.`);
      if (!isLocalFallbackRetry) sse.state('processing_prompt');
      sse.state('error', { error: 'Circuit breaker open' });
      await this.intentRouter.executeAutonomousFallback(res, prompt, sessionId, payload.cartridge, targetUrl, sse);
      return;
    }

    if (!isLocalFallbackRetry) sse.state('processing_prompt');
    const timeoutMs = config.ENGINE_TIMEOUT_MS || 180000;
    const harnessPack = this.harnessPackLoader?.getActivePack?.() || null;
    const harnessFilteredTools = filterToolsByHarnessPack(this.allTools, { harnessPack, connectorsState: null });
    const preCompacted = Array.isArray(payload.messages) && payload.messages.length > 0
      ? await compactContextIfNeeded({
        messages: payload.messages,
        maxMessages: Number(payload.maxMessages || modelSettings.maxMessages || config.MAX_CHAT_MESSAGES || 60),
        contextWindowTokens: Number(
          payload.contextWindowTokens || modelSettings.contextWindowTokens || modelSettings.contextLength || modelSettings.n_ctx || config.CONTEXT_WINDOW_TOKENS || 4096
        ),
        thresholdRatio: Number(payload.compactionThreshold || modelSettings.compactionThreshold || 0.75),
        engineUrl: targetUrl,
        headers: engineHeaders,
        model: payload.model || activeModelId || 'relic_core',
        fetchImpl: this.fetchClient,
        onCompacting: ({ ratio }) => sse.state('compacting', { usageRatio: ratio }),
      })
      : null;
    const effectivePayload = preCompacted?.compacted ? { ...payload, messages: preCompacted.messages } : payload;

    const { allowedPaths, activeWorkspaceRoot, allowlist, finalMessages, requestPayload, enabledTools = [] } =
      await buildRequestContext({
        prompt, payload: effectivePayload, activeModelId, modelSettings, memoryStore: this.memoryStore,
        allTools: harnessFilteredTools, userRole, harnessPack,
      });
    requestPayload.messages = finalMessages;
    // Never send an empty tools schema. This gateway executes prompt-based tool calls
    // (<tool_call> tags) parsed by ToolLoopRunner; native tools are intentionally omitted
    // to avoid provider-side tool_call deltas that this loop would not execute.
    if (Array.isArray(requestPayload.tools) && requestPayload.tools.length === 0) {
      delete requestPayload.tools;
      delete requestPayload.tool_choice;
    }

    const connectController = new AbortController();
    const connectTimer = setTimeout(() => connectController.abort(new Error('ENGINE_CONNECT_TIMEOUT')), timeoutMs);
    const clientAbortedRef = { value: false };
    let streamStarted = false;
    const startTimeMs = Date.now();

    const onClientClose = () => {
      if (!res.writableEnded) {
        clientAbortedRef.value = true;
        connectController.abort(new Error('CLIENT_ABORTED'));
      }
    };
    res?.on?.('close', onClientClose);

    try {
      const handledFallback = await handleDeterministicFallback({
        res, prompt, sessionId, targetUrl, engineHeaders, requestPayload, activeModelId,
        userId, userRole, authHeader, allowedPaths, activeWorkspaceRoot, connectController, connectTimer,
        clientAbortedRef, startTimeMs, mcpClient: this.mcpClient, memoryStore: this.memoryStore,
        fetchClient: this.fetchClient, intentRouter: this.intentRouter, emitter: sse,
      });
      if (handledFallback) return;

      const parts = [];
      let fullText = '';
      let totalPromptTokens = 0;
      let totalCompletionTokens = 0;
      let hasPromptUsage = false;
      let hasCompletionUsage = false;
      let recoveryUsed = false;
      const fileCreationIntent = isToolEnabled('write_file') ? extractFileCreationIntent(prompt) : null;
      const pingIntentPrompt = isToolEnabled('ping') && allowlist.has('ping') && /\b(ping|latencia|conectividad)\b/i.test(prompt);
      const loopMessages = [...finalMessages];
      let lastFailedToolSig = '';
      let repeatedToolFailures = 0;
      let toolErrorCount = 0;
      let lastToolSig = '';
      let lastToolOutput = '';
      let toolObservations = [];
      let forceTextOnlyNext = false;

      for (let step = 0; step < MAX_TOOL_STEPS; step++) {
        if (clientAbortedRef.value) break;
        sse.state('generating');

        const stepPayload = { ...requestPayload, messages: loopMessages };
        if (forceTextOnlyNext) {
          // Final synthesis turn: no tools, so the model must answer in text.
          delete stepPayload.tools;
          delete stepPayload.tool_choice;
          // Keep stop tokens harmlessly; removing tool stop is not required.
        }

        const response = await this.fetchClient(targetUrl, {
          method: 'POST',
          headers: engineHeaders,
          body: JSON.stringify(stepPayload),
          signal: connectController.signal,
        });
        clearTimeout(connectTimer);
        if (!response.ok || !response.body) throw new Error(`HTTP Error: ${response.status}`);

        if (step === 0) {
          if (usingCloud) this.runtimeTargetManager?.recordCloudSuccess();
          else this.circuitConv.recordSuccess();
          streamStarted = true;
        }

        const reader = response.body.getReader();
        connectController.signal.addEventListener('abort', () => { reader.cancel().catch(() => {}); }, { once: true });

        const shouldBufferForRefusalCheck = Boolean((fileCreationIntent || pingIntentPrompt) && !recoveryUsed && step === 0 && !forceTextOnlyNext);
        let stepVisible = '';
        const filter = createToolTagStreamFilter((visibleChunk) => {
          stepVisible += visibleChunk;
          if (!shouldBufferForRefusalCheck) {
            sse.text(visibleChunk);
            appendTextPart(parts, visibleChunk);
          }
        });

        let stepUsage = null;
        let stepTelemetry = null;
        const stepInferT0 = Date.now();
        const rawStepText = await processSseStream(
          reader,
          res,
          undefined,
          (chunk) => filter.push(chunk),
          (usage) => { stepUsage = usage; },
          { emitter: sse, onTelemetry: (t) => { stepTelemetry = t && typeof t === 'object' ? t : null; } }
        );
        filter.flush();
        const stepInferMs = Date.now() - stepInferT0;

        if (stepUsage) {
          if (Number.isFinite(stepUsage.prompt_tokens)) {
            hasPromptUsage = true;
            totalPromptTokens += stepUsage.prompt_tokens;
          }
          if (Number.isFinite(stepUsage.completion_tokens)) {
            hasCompletionUsage = true;
            totalCompletionTokens += stepUsage.completion_tokens;
          }
        }

        if (stepTelemetry || stepInferMs > 0) {
          const ttftMs = Number(stepTelemetry?.ttft_ms);
          const prefillReused = Number(stepTelemetry?.prefill_tokens_reused);
          const prefillComputed = Number(stepTelemetry?.prefill_tokens_computed);
          const decodeTokS = Number(stepTelemetry?.decode_tok_s);
          const decodeTokens = Number(stepTelemetry?.decode_tokens);
          const decodeMs = (Number.isFinite(decodeTokens) && Number.isFinite(decodeTokS) && decodeTokS > 0)
            ? Math.round((decodeTokens / decodeTokS) * 1000)
            : null;
          const prefillMs = Number.isFinite(ttftMs) ? Math.round(ttftMs) : null;
          const telemetryRecord = {
            ts: new Date().toISOString(),
            session_id: sessionId,
            step,
            model: activeModelId,
            infer_ms: stepInferMs,
            ttft_ms: Number.isFinite(ttftMs) ? ttftMs : null,
            prefill_tokens_reused: Number.isFinite(prefillReused) ? prefillReused : null,
            prefill_tokens_computed: Number.isFinite(prefillComputed) ? prefillComputed : null,
            decode_tok_s: Number.isFinite(decodeTokS) ? decodeTokS : null,
            decode_tokens: Number.isFinite(decodeTokens) ? decodeTokens : null,
            decode_ms_est: decodeMs,
            prefill_ms_est: prefillMs,
          };
          console.info('[ToolLoop][telemetry]', JSON.stringify({
            session: sessionId,
            step,
            model: activeModelId,
            infer_ms: stepInferMs,
            ttft_ms: telemetryRecord.ttft_ms,
            prefill_tokens_reused: telemetryRecord.prefill_tokens_reused,
            prefill_tokens_computed: telemetryRecord.prefill_tokens_computed,
            decode_tok_s: telemetryRecord.decode_tok_s,
            decode_tokens: telemetryRecord.decode_tokens,
            decode_ms_est: telemetryRecord.decode_ms_est,
            prefill_ms_est: telemetryRecord.prefill_ms_est,
          }));
          this._persistStepTelemetry(telemetryRecord);
        }

        // Forced synthesis turn: never execute tools, just accept text.
        if (forceTextOnlyNext) {
          if (stepVisible) fullText += stepVisible;
          break;
        }

        let toolCall = !clientAbortedRef.value ? parseToolCall(rawStepText) : null;
        if (!toolCall && !recoveryUsed && isRlhfRefusal(stepVisible)) {
          if (fileCreationIntent && step === 0) {
            recoveryUsed = true;
            toolCall = await recoverFromRlhfRefusal({
              fetchClient: this.fetchClient, prompt, requestPayload, targetUrl, engineHeaders,
              connectController, suggestedPath: fileCreationIntent.suggestedPath,
            });
          } else {
            const pingToolCall = this.recoverFromPingRefusal({ prompt, stepText: stepVisible, allowlist });
            if (pingToolCall) {
              recoveryUsed = true;
              toolCall = pingToolCall;
            }
          }
        }
        if (shouldBufferForRefusalCheck) {
          if (!toolCall && stepVisible) {
            sse.text(stepVisible);
            appendTextPart(parts, stepVisible);
            fullText += stepVisible;
          }
        } else {
          fullText += stepVisible;
        }

        if (!toolCall) break;

        const sig = toolCallSignature(toolCall);
        if (sig && sig === lastToolSig) {
          const dupName = String(toolCall?.function?.name || toolCall?.name || 'tool');
          const dupArgs = toolCall?.arguments && typeof toolCall.arguments === 'object' ? toolCall.arguments : {};
          const prevOut = String(lastToolOutput || '(no previous output)');
          const observation = [
            `Duplicate tool call blocked: "${dupName}" was already executed with identical arguments.`,
            `Arguments: ${stableStringify(dupArgs)}`,
            `Previous result: ${prevOut}`,
            'Do not repeat this tool call. Respond to the user now in Spanish using the available result.',
          ].join('\n');

          // Keep an internal record for fallback synthesis.
          toolObservations.push({ name: dupName, output: observation, duplicated: true });

          // Inject observation into conversation and force one text-only synthesis turn.
          loopMessages.push(
            { role: 'assistant', content: ensureClosedToolCall(rawStepText) },
            { role: 'tool', content: observation },
            { role: 'user', content: 'The previous tool call was blocked because it was duplicated (same tool and same arguments). Do not call any tool. Answer the user now in Spanish, clearly summarizing the result of the action already performed.' }
          );
          forceTextOnlyNext = true;
          continue;
        }

        const { toolStatus, toolOutput } = await this._dispatchToolCall({
          sse, res, toolCall, allowlist, connectController, activeWorkspaceRoot, allowedPaths, sessionId, userId, userRole, parts,
        });
        if (toolStatus === 'approval_required') break;

        lastToolSig = sig;
        lastToolOutput = String(toolOutput || '');
        toolObservations.push({
          name: String(toolCall?.function?.name || toolCall?.name || 'tool'),
          output: lastToolOutput,
          status: toolStatus,
        });

        if (toolStatus === 'error') {
          toolErrorCount += 1;
          const errSig = JSON.stringify({
            name: toolCall?.function?.name || toolCall?.name || '',
            arguments: toolCall?.arguments || {},
            output: String(toolOutput || '').slice(0, 200),
          });
          if (errSig === lastFailedToolSig) repeatedToolFailures += 1;
          else repeatedToolFailures = 0;
          lastFailedToolSig = errSig;

          if (repeatedToolFailures >= 1 || toolErrorCount >= 3) {
            const msg = 'No pude completar esa acción con herramientas por un error repetido de parámetros o ejecución. Responde con tu solicitud de forma más específica (o sin requerir herramientas).';
            sse.text(msg);
            appendTextPart(parts, msg);
            fullText += msg;
            break;
          }
        } else {
          lastFailedToolSig = '';
          repeatedToolFailures = 0;
        }

        loopMessages.push(
          { role: 'assistant', content: ensureClosedToolCall(rawStepText) },
          { role: 'tool', content: compactToolOutputForModel(toolOutput) }
        );
      }

      if (!clientAbortedRef.value && !String(fullText || '').trim() && toolObservations.length > 0) {
        const summary = buildToolObservationSummary(toolObservations);
        const fallbackMsg = summary
          ? `Acción completada. Resumen de resultados de herramientas:\n${summary}`
          : 'La acción solicitada ya se ejecutó, pero no pude generar una respuesta detallada. Revisa el resultado de la herramienta anterior.';
        sse.text(fallbackMsg);
        appendTextPart(parts, fallbackMsg);
        fullText += fallbackMsg;
      }

      // Guard de verificación: si el modelo afirma haber ejecutado/creado algo pero
      // no hubo ninguna herramienta real en el turno, se corrige de forma honesta.
      if (!clientAbortedRef.value && detectUnverifiedExecutionClaim(fullText, parts)) {
        const notice = '\n\n⚠️ Nota de verificación: en este turno no se ejecutó ninguna herramienta. Lo anterior es una propuesta, no un resultado real. Puedo ejecutarlo cuando las herramientas estén habilitadas y me confirmes el objetivo.';
        sse.text(notice);
        appendTextPart(parts, notice);
        fullText += notice;
      }

      if (!clientAbortedRef.value) {
        const needsLlmTitle = this.intentRouter.sessionNeedsLlmTitle(sessionId);
        this.intentRouter.saveHistory(sessionId, prompt, fullText, parts, userId);
        sse.state('done');
        sse.done();
        // Título LLM asíncrono post-done (no bloquea cierre SSE). Persiste en store; SSE puede estar cerrado.
        void Promise.resolve(
          this.intentRouter.maybeAssignLlmTitle(
            res, sessionId, prompt, fullText, targetUrl, engineHeaders, requestPayload.model,
            needsLlmTitle, { userId, authHeader }, sse
          )
        ).catch((err) => {
          console.warn('[ToolLoop] async title assignment failed:', err?.message || err);
        });
      } else {
        sse.endSilently();
      }

      tokenUsageTracker.recordInference({
        modelId: activeModelId || requestPayload.model,
        promptTokens: hasPromptUsage ? totalPromptTokens : Math.max(1, Math.round(prompt.length / 3.8)),
        completionTokens: hasCompletionUsage ? totalCompletionTokens : Math.max(1, Math.round((fullText || '').length / 3.8)),
        durationMs: Date.now() - startTimeMs,
        userId,
        authHeader,
      });
    } catch (err) {
      clearTimeout(connectTimer);
      if (clientAbortedRef.value || err?.name === 'AbortError' || err?.message === 'CLIENT_ABORTED') {
        sse.endSilently();
        return;
      }
      if (usingCloud) {
        this.runtimeTargetManager?.recordCloudFailure();
        if (!streamStarted && Boolean(this.runtimeTargetManager?.state?.cloud?.fallbackToLocal)) {
          const localChatUrl = `${this.runtimeTargetManager.getLocalEngineUrl()}/v1/chat/completions`;
          console.warn(`[Orchestrator] Nodo cloud (${targetUrl}) falló (${err.message}). Reintentando en motor local (${localChatUrl}).`);
          res?.off?.('close', onClientClose);
          await this.run({ req, res, prompt, sessionId, payload, engineUrl: localChatUrl, activeModelId, modelSettings, authHeader, userId, isLocalFallbackRetry: true, emitter: sse });
          return;
        }
      } else {
        this.circuitConv.recordFailure();
      }
      console.warn(`[Orchestrator] Motor de inferencia (${targetUrl}) inaccesible. Activando Fallback:`, err.message);
      sse.state('error', { error: err?.message || 'Inference failed' });
      if (!streamStarted) {
        await this.intentRouter.executeAutonomousFallback(res, prompt, sessionId, payload.cartridge, targetUrl, sse);
      } else {
        sse.done();
      }
    } finally {
      res?.off?.('close', onClientClose);
    }
  }
}
