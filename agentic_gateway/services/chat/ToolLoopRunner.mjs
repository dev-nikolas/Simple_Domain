// Simple Domain — Tool Loop Runner (Capa 3: Inferencia + Bucle de Herramientas Locales y MCP)

import crypto from 'node:crypto';
import { config } from '../../config.mjs';
import { createSseEventEmitter } from './SseEventEmitter.mjs';
import { compactContextIfNeeded } from './ContextCompactor.mjs';
import { processSseStream } from '../../controllers/conversationalDispatcher.mjs';
import { tokenUsageTracker } from '../tokenUsageTracker.mjs';
import { executeTool, isToolEnabled } from '../../tools/index.mjs';
import {
  buildRequestContext,
  parseToolCall,
  ensureClosedToolCall,
  extractFileCreationIntent,
  extractPingFallback,
  isRlhfRefusal,
  createToolTagStreamFilter,
  appendTextPart,
} from './toolCallHelpers.mjs';
import { filterToolsByHarnessPack } from '../harness/HarnessPackLoader.mjs';
import { handleDeterministicFallback, recoverFromRlhfRefusal } from './deterministicFallback.mjs';

const MAX_TOOL_STEPS = 5;

function stableStringify(value) {
  if (value === null || value === undefined) return JSON.stringify(value);
  if (typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map((v) => stableStringify(v)).join(',')}]`;
  const keys = Object.keys(value).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(value[k])}`).join(',')}}`;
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
  }

  async _dispatchToolCall({ sse, res, toolCall, allowlist, connectController, activeWorkspaceRoot, allowedPaths, sessionId, userRole = 'user', parts }) {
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

    if (!allowlist.has(toolName)) {
      toolStatus = 'error';
      toolOutput = `error: herramienta no permitida (${toolName})`;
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
    const { allowedPaths, activeWorkspaceRoot, allowlist, finalMessages, requestPayload, enabledTools = [] } =
      await buildRequestContext({
        prompt, payload, activeModelId, modelSettings, memoryStore: this.memoryStore,
        allTools: harnessFilteredTools, userRole, harnessPack,
      });
    const { messages: compactedMessages } = await compactContextIfNeeded({
      messages: finalMessages,
      maxMessages: Number(payload.maxMessages || modelSettings.maxMessages || config.MAX_CHAT_MESSAGES || 60),
      contextWindowTokens: Number(
        payload.contextWindowTokens || modelSettings.contextWindowTokens || modelSettings.contextLength || modelSettings.n_ctx || config.CONTEXT_WINDOW_TOKENS || 4096
      ),
      thresholdRatio: Number(payload.compactionThreshold || modelSettings.compactionThreshold || 0.75),
      engineUrl: targetUrl,
      headers: engineHeaders,
      model: requestPayload.model,
      fetchImpl: this.fetchClient,
      onCompacting: ({ ratio }) => sse.state('compacting', { usageRatio: ratio }),
    });
    requestPayload.messages = compactedMessages;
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
      const loopMessages = [...compactedMessages];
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
        const rawStepText = await processSseStream(
          reader,
          res,
          undefined,
          (chunk) => filter.push(chunk),
          (usage) => { stepUsage = usage; },
          { emitter: sse }
        );
        filter.flush();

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
          sse, res, toolCall, allowlist, connectController, activeWorkspaceRoot, allowedPaths, sessionId, userRole, parts,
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
          { role: 'tool', content: toolOutput }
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

      if (!clientAbortedRef.value) {
        const needsLlmTitle = this.intentRouter.sessionNeedsLlmTitle(sessionId);
        this.intentRouter.saveHistory(sessionId, prompt, fullText, parts);
        await this.intentRouter.maybeAssignLlmTitle(res, sessionId, prompt, fullText, targetUrl, engineHeaders, requestPayload.model, needsLlmTitle, { userId, authHeader }, sse);
        sse.state('done');
        sse.done();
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
