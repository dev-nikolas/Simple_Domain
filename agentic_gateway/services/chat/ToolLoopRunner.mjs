// Simple Domain — Tool Loop Runner (Capa 3: Inferencia + Bucle de Herramientas Locales y MCP)

import crypto from 'node:crypto';
import { config } from '../../config.mjs';
import {
  sendSSEText,
  sendSSEToolStart,
  sendSSEToolEnd,
  endSSEStream,
} from '../../views/sseView.mjs';
import { processSseStream } from '../../controllers/conversationalDispatcher.mjs';
import { tokenUsageTracker } from '../tokenUsageTracker.mjs';
import { executeTool, isToolEnabled } from '../../tools/index.mjs';
import {
  buildRequestContext,
  parseToolCall,
  ensureClosedToolCall,
  extractFileCreationIntent,
  isRlhfRefusal,
  createToolTagStreamFilter,
  appendTextPart,
} from './toolCallHelpers.mjs';
import { handleDeterministicFallback, recoverFromRlhfRefusal } from './deterministicFallback.mjs';

const MAX_TOOL_STEPS = 5;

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
  }

  async _dispatchToolCall({ res, toolCall, allowlist, connectController, activeWorkspaceRoot, allowedPaths, sessionId, parts }) {
    const toolId = `t_${crypto.randomUUID().slice(0, 8)}`;
    const input = toolCall.arguments || {};
    sendSSEToolStart(res, { id: toolId, name: toolCall.name, input });

    let toolStatus = 'done';
    let toolOutput = '';
    let toolMs = 0;
    let truncated = false;
    let approvalId;
    let toolCode;

    if (!allowlist.has(toolCall.name)) {
      toolStatus = 'error';
      toolOutput = `error: herramienta no permitida (${toolCall.name})`;
    } else {
      const toolRes = await executeTool(toolCall.name, input, {
        abortSignal: connectController.signal,
        workspaceRoot: activeWorkspaceRoot,
        allowedPaths,
        requestedBy: sessionId || 'chat',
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

    sendSSEToolEnd(res, {
      id: toolId, name: toolCall.name, output: toolOutput, status: toolStatus, ms: toolMs, truncated, approvalId,
      ...(toolCode ? { code: toolCode } : {}),
    });

    parts.push({
      type: 'tool', id: toolId, name: toolCall.name, input, status: toolStatus, output: toolOutput, ms: toolMs, truncated,
      ...(approvalId ? { approvalId } : {}),
      ...(toolCode ? { code: toolCode } : {}),
    });

    return { toolStatus, toolOutput };
  }

  async run({ req, res, prompt, sessionId, payload = {}, engineUrl = null, activeModelId = 'default', modelSettings = {}, authHeader = null, userId = null, isLocalFallbackRetry = false }) {
    const usingCloud = !isLocalFallbackRetry && Boolean(this.runtimeTargetManager?.isUsingCloud());
    const targetUrl = engineUrl || this.runtimeTargetManager?.getActiveChatUrl() || this.conversationalEngineUrl || this.relicCoreUrl;
    const engineHeaders = {
      'Content-Type': 'application/json',
      ...(usingCloud ? (this.runtimeTargetManager?.getActiveAuthHeaders() || {}) : {}),
    };

    if (!usingCloud && this.circuitConv.isOpen()) {
      console.warn(`[Orchestrator] CircuitBreaker (${targetUrl}) ABIERTO. Cortocircuitando a fallback inmediato.`);
      await this.intentRouter.executeAutonomousFallback(res, prompt, sessionId, payload.cartridge, targetUrl);
      return;
    }

    const timeoutMs = config.ENGINE_TIMEOUT_MS || 180000;
    const { allowedPaths, activeWorkspaceRoot, allowlist, finalMessages, requestPayload } =
      await buildRequestContext({
        prompt, payload, activeModelId, modelSettings, memoryStore: this.memoryStore, allTools: this.allTools,
      });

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
        userId, authHeader, allowedPaths, activeWorkspaceRoot, connectController, connectTimer,
        clientAbortedRef, startTimeMs, mcpClient: this.mcpClient, memoryStore: this.memoryStore,
        fetchClient: this.fetchClient, intentRouter: this.intentRouter,
      });
      if (handledFallback) return;

      const parts = [];
      let fullText = '';
      let totalPromptTokens = 0;
      let totalCompletionTokens = 0;
      let hasPromptUsage = false;
      let hasCompletionUsage = false;
      const fileCreationIntent = isToolEnabled('write_file') ? extractFileCreationIntent(prompt) : null;
      const loopMessages = [...finalMessages];

      for (let step = 0; step < MAX_TOOL_STEPS; step++) {
        if (clientAbortedRef.value) break;
        const response = await this.fetchClient(targetUrl, {
          method: 'POST',
          headers: engineHeaders,
          body: JSON.stringify({ ...requestPayload, messages: loopMessages }),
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

        const shouldBufferForRefusalCheck = Boolean(fileCreationIntent && step === 0);
        let stepVisible = '';
        const filter = createToolTagStreamFilter((visibleChunk) => {
          stepVisible += visibleChunk;
          if (!shouldBufferForRefusalCheck) {
            sendSSEText(res, visibleChunk);
            appendTextPart(parts, visibleChunk);
          }
        });

        let stepUsage = null;
        const rawStepText = await processSseStream(
          reader,
          res,
          undefined,
          (chunk) => filter.push(chunk),
          (usage) => { stepUsage = usage; }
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

        let toolCall = !clientAbortedRef.value ? parseToolCall(rawStepText) : null;
        if (shouldBufferForRefusalCheck) {
          if (!toolCall && isRlhfRefusal(stepVisible)) {
            toolCall = await recoverFromRlhfRefusal({
              fetchClient: this.fetchClient, prompt, requestPayload, targetUrl, engineHeaders,
              connectController, suggestedPath: fileCreationIntent.suggestedPath,
            });
          } else if (stepVisible) {
            sendSSEText(res, stepVisible);
            appendTextPart(parts, stepVisible);
            fullText += stepVisible;
          }
        } else {
          fullText += stepVisible;
        }

        if (!toolCall) break;

        const { toolStatus, toolOutput } = await this._dispatchToolCall({
          res, toolCall, allowlist, connectController, activeWorkspaceRoot, allowedPaths, sessionId, parts,
        });
        if (toolStatus === 'approval_required') break;

        loopMessages.push(
          { role: 'assistant', content: ensureClosedToolCall(rawStepText) },
          { role: 'tool', content: toolOutput }
        );
      }

      if (!clientAbortedRef.value) {
        const needsLlmTitle = this.intentRouter.sessionNeedsLlmTitle(sessionId);
        this.intentRouter.saveHistory(sessionId, prompt, fullText, parts);
        await this.intentRouter.maybeAssignLlmTitle(res, sessionId, prompt, fullText, targetUrl, engineHeaders, requestPayload.model, needsLlmTitle, { userId, authHeader });
        endSSEStream(res);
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
        if (!res.writableEnded) res.end();
        return;
      }
      if (usingCloud) {
        this.runtimeTargetManager?.recordCloudFailure();
        if (!streamStarted && Boolean(this.runtimeTargetManager?.state?.cloud?.fallbackToLocal)) {
          const localChatUrl = `${this.runtimeTargetManager.getLocalEngineUrl()}/v1/chat/completions`;
          console.warn(`[Orchestrator] Nodo cloud (${targetUrl}) falló (${err.message}). Reintentando en motor local (${localChatUrl}).`);
          res?.off?.('close', onClientClose);
          await this.run({ req, res, prompt, sessionId, payload, engineUrl: localChatUrl, activeModelId, modelSettings, authHeader, userId, isLocalFallbackRetry: true });
          return;
        }
      } else {
        this.circuitConv.recordFailure();
      }
      console.warn(`[Orchestrator] Motor de inferencia (${targetUrl}) inaccesible. Activando Fallback:`, err.message);
      if (!streamStarted) {
        await this.intentRouter.executeAutonomousFallback(res, prompt, sessionId, payload.cartridge, targetUrl);
      } else {
        endSSEStream(res);
      }
    } finally {
      res?.off?.('close', onClientClose);
    }
  }
}
