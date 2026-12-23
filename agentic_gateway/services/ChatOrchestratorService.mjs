// Simple Domain — Chat Orchestrator Service (Opción A: Enrutador Cognitivo Tri-Capa)
// Principio de Responsabilidad Única (SRP):
// - Capa 1: Router Simbólico y Saludos (<1 ms, 0% CPU, sin tocar modelos)
// - Capa 2: Compilador Semántico RIR (JSON estricto, 64 tokens, puerto 8080)
// - Capa 3: Motor Conversacional SLM (puerto 8081) con contingencia local autónoma

import crypto from 'node:crypto';
import { config } from '../config.mjs';
import { sendJson } from '../views/jsonView.mjs';
import { classifyQueryIntent, INTENT } from '../controllers/cognitiveRouter.mjs';
import { ModelPolicyGuard } from './chat/ModelPolicyGuard.mjs';
import { IntentRouter, CircuitBreaker, CHAT_BYPASS_REGEX, FAST_GREETING_MESSAGE } from './chat/IntentRouter.mjs';
import { ToolLoopRunner } from './chat/ToolLoopRunner.mjs';
import { createSseEventEmitter } from './chat/SseEventEmitter.mjs';
import { SpecialistRunner } from './chat/SpecialistRunner.mjs';
import { streamCloudChat } from './providers/cloudChatStreamer.mjs';

export class ChatOrchestratorService {
  constructor(sessionStoreOrDeps, maybeMemoryStore, options = {}) {
    const isDepsObj = sessionStoreOrDeps && typeof sessionStoreOrDeps === 'object' && ('sessionStore' in sessionStoreOrDeps);
    const deps = isDepsObj ? sessionStoreOrDeps : { ...options, sessionStore: sessionStoreOrDeps, memoryStore: maybeMemoryStore };

    this.sessionStore = deps.sessionStore;
    this.memoryStore = deps.memoryStore;
    this.runtimeTargetManager = deps.runtimeTargetManager || null;
    this.modelsService = deps.modelsService || null;
    this.modelRegistryStore = deps.modelRegistryStore || null;
    this.mcpClient = deps.mcpClient || null;
    this.allTools = deps.allTools || null;
    this.harnessPackLoader = deps.harnessPackLoader || null;
    this.conversationalEngineUrl = deps.conversationalEngineUrl || config.CONVERSATIONAL_ENGINE_URL || 'http://127.0.0.1:8081/v1/chat/completions';
    this.relicCoreUrl = deps.relicCoreUrl || (config.RELIC_SERVER_URL ? `${config.RELIC_SERVER_URL}/v1/chat/completions` : 'http://127.0.0.1:8080/v1/chat/completions');
    this.fetchClient = deps.fetchClient || globalThis.fetch;

    this.circuitConv = new CircuitBreaker('conversational-8081');
    this.circuitCore = new CircuitBreaker('relic-core-8080');
    this._activeDispatches = 0;

    this.modelPolicyGuard = new ModelPolicyGuard({
      runtimeTargetManager: this.runtimeTargetManager,
      modelsService: this.modelsService,
      modelRegistryStore: this.modelRegistryStore,
      fetchClient: this.fetchClient,
      harnessPackLoader: this.harnessPackLoader,
    });

    this.intentRouter = new IntentRouter({
      sessionStore: this.sessionStore,
      memoryStore: this.memoryStore,
      relicCoreUrl: this.relicCoreUrl,
      fetchClient: this.fetchClient,
      circuitCore: this.circuitCore,
    });

    this.specialistRunner = new SpecialistRunner({
      fetchClient: this.fetchClient,
      runtimeTargetManager: this.runtimeTargetManager,
      modelRegistryStore: this.modelRegistryStore,
      allTools: this.allTools,
      mcpClient: this.mcpClient,
      defaultModel: null,
    });

    this.toolLoopRunner = new ToolLoopRunner({
      memoryStore: this.memoryStore,
      fetchClient: this.fetchClient,
      mcpClient: this.mcpClient,
      allTools: this.allTools,
      runtimeTargetManager: this.runtimeTargetManager,
      circuitConv: this.circuitConv,
      intentRouter: this.intentRouter,
      conversationalEngineUrl: this.conversationalEngineUrl,
      relicCoreUrl: this.relicCoreUrl,
      harnessPackLoader: this.harnessPackLoader,
      specialistRunner: this.specialistRunner,
    });
  }

  _extractAuthContext(req, payload = {}) {
    return this.modelPolicyGuard.extractAuthContext(req, payload);
  }

  async _fetchUserConfig(authHeader) {
    return this.modelPolicyGuard.fetchUserConfig(authHeader);
  }

  async _fetchPublishedModels(authHeader) {
    return this.modelPolicyGuard.fetchPublishedModels(authHeader);
  }

  async _resolveActiveModelState() {
    return this.modelPolicyGuard.resolveActiveModelState();
  }

  _isModelInEnabledList(candidates, enabledModels) {
    return this.modelPolicyGuard.isModelInEnabledList(candidates, enabledModels);
  }

  /**
   * Verifica la cuota cloud en Control Plane antes de ejecutar inferencia.
   */
  async checkCloudQuota({ authHeader, maxTokens } = {}) {
    return this.modelPolicyGuard.checkCloudQuota({ authHeader, maxTokens });
  }

  async dispatch({ req, res, payload, relicEngineUrl, conversationalEngineUrl }) {
    const messages = Array.isArray(payload.messages) ? payload.messages : [];
    const lastUser = messages.filter((m) => m.role === 'user').pop();
    const prompt = (payload.prompt || lastUser?.content || '').trim();
    const sessionId = payload.sessionId || payload.session_id;
    const cartridge = payload.cartridge || 'auto';

    const authResult = await this.modelPolicyGuard.authorizeAndResolveSettings({ req, payload });
    if (!authResult.allowed) {
      sendJson(res, authResult.status || 409, { error: authResult.error }, req);
      return;
    }

    const { authHeader, userId, userRole, activeModelId, targetOrigin, targetProvider, targetCredentialId, effectiveSettings, enableRelicAgent } = authResult;
    const maxTokens = payload.max_tokens !== undefined
      ? Number(payload.max_tokens)
      : (payload.maxTokens !== undefined
        ? Number(payload.maxTokens)
        : (effectiveSettings?.maxTokens !== undefined ? Number(effectiveSettings.maxTokens) : 512));

    let activeReservation = null;
    if (authHeader && typeof this.modelPolicyGuard.callChatPreflight === 'function') {
      const candidateRef = payload?.quotaReferenceId || `chat_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
      const preflight = await this.modelPolicyGuard.callChatPreflight({
        authHeader,
        maxTokens,
        reserve: true,
        referenceId: candidateRef,
      });
      if (preflight) {
        const qStatus = Number(preflight.quotaStatusCode || (preflight.ok ? 200 : 402));
        if (!preflight.ok || qStatus >= 400) {
          sendJson(res, qStatus, { error: preflight.quota?.error || 'Límite de tokens agotado.' }, req);
          return;
        }
        const q = preflight.quota || {};
        if (q.referenceId && !q.unlimited && !q.exempt) {
          activeReservation = {
            authHeader,
            referenceId: String(q.referenceId),
            reservedTokens: Math.max(0, Number(q.reserved) || 0),
          };
        }
      } else {
        const quotaResult = await this.checkCloudQuota({ authHeader, maxTokens, modelId: activeModelId || payload?.model || 'default' });
        if (!quotaResult.allowed) {
          sendJson(res, quotaResult.status || 402, { error: quotaResult.error }, req);
          return;
        }
      }
    } else {
      const quotaResult = await this.checkCloudQuota({ authHeader, maxTokens, modelId: activeModelId || payload?.model || 'default' });
      if (!quotaResult.allowed) {
        sendJson(res, quotaResult.status || 402, { error: quotaResult.error }, req);
        return;
      }
    }
    const intent = classifyQueryIntent(prompt, cartridge);
    const position = this._activeDispatches;
    this._activeDispatches += 1;
    let completedNormally = false;
    let reportedActualTokens = null;

    try {
      if (targetOrigin === 'cloud') {
        const cloudOut = await streamCloudChat({
          req,
          res,
          prompt,
          sessionId,
          payload,
          provider: targetProvider,
          credentialId: targetCredentialId,
          userId: userId || 'local_device_user',
          authHeader,
          saveHistory: (sid, p, txt) => this.saveHistory(sid, p, txt),
          fetchImpl: this.fetchClient,
        });
        if (cloudOut && Number.isFinite(Number(cloudOut?.usage?.total_tokens))) {
          reportedActualTokens = Math.max(0, Number(cloudOut.usage.total_tokens));
        }
        completedNormally = !req?.aborted && !res?.destroyed;
        return;
      }

      // CAPA 1: Router Simbólico & Cortocircuito de Saludos
      if (enableRelicAgent && (intent === INTENT.GREETING || CHAT_BYPASS_REGEX.test(prompt))) {
        const sse = createSseEventEmitter(res);
        sse.init();
        sse.state('queued', { position });
        sse.state('processing_prompt');
        sse.state('generating');
        sse.delta(FAST_GREETING_MESSAGE);
        sse.state('done');
        sse.done();
        this.saveHistory(sessionId, prompt, FAST_GREETING_MESSAGE);
        reportedActualTokens = 0;
        completedNormally = true;
        return;
      }

      // CAPA 2: Compilador Semántico RIR para Microkernel (Puerto 8080)
      if (intent === INTENT.RIR_SLOTS) {
        const sse = createSseEventEmitter(res);
        sse.init();
        sse.state('queued', { position });
        sse.state('processing_prompt');
        sse.state('generating');
        const rirTarget = this.runtimeTargetManager?.getActiveChatUrl() || relicEngineUrl;
        await this.routeToRelicCore(res, prompt, sessionId, payload, rirTarget, { userId, authHeader }, sse);
        completedNormally = !req?.aborted && !res?.destroyed;
        return;
      }

      // CAPA 3: Inferencia Generativa & Conversacional (RELIC C99 Engine / Cloud)
      const sse = createSseEventEmitter(res);
      sse.init();
      sse.state('queued', { position });
      const dynamicChatUrl = this.runtimeTargetManager?.getActiveChatUrl() || null;
      const targetUrl = dynamicChatUrl || conversationalEngineUrl || relicEngineUrl || this.conversationalEngineUrl || this.relicCoreUrl;
      const loopOut = await this.routeToConversationalEngine(req, res, prompt, sessionId, payload, targetUrl, activeModelId, effectiveSettings, false, { authHeader, userId, userRole }, sse);
      if (loopOut && Number.isFinite(Number(loopOut?.usage?.total_tokens))) {
        reportedActualTokens = Math.max(0, Number(loopOut.usage.total_tokens));
      }
      completedNormally = !req?.aborted && !res?.destroyed;
    } finally {
      this._activeDispatches = Math.max(0, this._activeDispatches - 1);
      if (activeReservation && typeof this.modelPolicyGuard.settleQuotaReservation === 'function') {
        const actualTokens = reportedActualTokens !== null
          ? reportedActualTokens
          : (completedNormally ? activeReservation.reservedTokens : 0);
        try {
          await this.modelPolicyGuard.settleQuotaReservation({
            authHeader: activeReservation.authHeader,
            referenceId: activeReservation.referenceId,
            actualTokens,
          });
        } catch {
          // Best-effort settlement; expired reservations are released by the backend reaper.
        }
      }
    }
  }

  async routeToConversationalEngine(req, res, prompt, sessionId, payload = {}, engineUrl = null, activeModelId = 'default', modelSettings = {}, _isLocalFallbackRetry = false, authCtx = null, emitter = null) {
    const { authHeader, userId, userRole = 'user' } = authCtx || this._extractAuthContext(req, payload);
    return this.toolLoopRunner.run({
      req,
      res,
      prompt,
      sessionId,
      payload,
      engineUrl,
      activeModelId,
      modelSettings,
      authHeader,
      userId,
      userRole,
      isLocalFallbackRetry: _isLocalFallbackRetry,
      emitter,
    });
  }

  async routeToRelicCore(res, prompt, sessionId, payload = {}, engineUrl = null, authContext = {}, emitter = null) {
    return this.intentRouter.routeToRelicCore(res, prompt, sessionId, payload, engineUrl, authContext, emitter);
  }

  async executeAutonomousFallback(res, prompt, sessionId, cartridge = 'auto', targetUrl = null, emitter = null) {
    return this.intentRouter.executeAutonomousFallback(res, prompt, sessionId, cartridge, targetUrl, emitter);
  }

  sessionNeedsLlmTitle(sessionId) {
    return this.intentRouter.sessionNeedsLlmTitle(sessionId);
  }

  async maybeAssignLlmTitle(res, sessionId, prompt, responseText, targetUrl, headers, model, force = false, authContext = {}, emitter = null) {
    return this.intentRouter.maybeAssignLlmTitle(res, sessionId, prompt, responseText, targetUrl, headers, model, force, authContext, emitter);
  }

  saveHistory(sessionId, prompt, responseText, parts = null) {
    return this.intentRouter.saveHistory(sessionId, prompt, responseText, parts);
  }
}
