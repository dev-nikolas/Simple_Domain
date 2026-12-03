// Simple Domain — Chat Orchestrator Service (Opción A: Enrutador Cognitivo Tri-Capa)
// Principio de Responsabilidad Única (SRP):
// - Capa 1: Router Simbólico y Saludos (<1 ms, 0% CPU, sin tocar modelos)
// - Capa 2: Compilador Semántico RIR (JSON estricto, 64 tokens, puerto 8080)
// - Capa 3: Motor Conversacional SLM (puerto 8081) con contingencia local autónoma

import { config } from '../config.mjs';
import { initSSEStream, sendSSEDelta, endSSEStream } from '../views/sseView.mjs';
import { sendJson } from '../views/jsonView.mjs';
import { classifyQueryIntent, INTENT } from '../controllers/cognitiveRouter.mjs';
import { ModelPolicyGuard } from './chat/ModelPolicyGuard.mjs';
import { IntentRouter, CircuitBreaker, CHAT_BYPASS_REGEX, FAST_GREETING_MESSAGE } from './chat/IntentRouter.mjs';
import { ToolLoopRunner } from './chat/ToolLoopRunner.mjs';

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
    this.conversationalEngineUrl = deps.conversationalEngineUrl || config.CONVERSATIONAL_ENGINE_URL || 'http://127.0.0.1:8081/v1/chat/completions';
    this.relicCoreUrl = deps.relicCoreUrl || (config.RELIC_SERVER_URL ? `${config.RELIC_SERVER_URL}/v1/chat/completions` : 'http://127.0.0.1:8080/v1/chat/completions');
    this.fetchClient = deps.fetchClient || globalThis.fetch;

    this.circuitConv = new CircuitBreaker('conversational-8081');
    this.circuitCore = new CircuitBreaker('relic-core-8080');

    this.modelPolicyGuard = new ModelPolicyGuard({
      runtimeTargetManager: this.runtimeTargetManager,
      modelsService: this.modelsService,
      modelRegistryStore: this.modelRegistryStore,
      fetchClient: this.fetchClient,
    });

    this.intentRouter = new IntentRouter({
      sessionStore: this.sessionStore,
      memoryStore: this.memoryStore,
      relicCoreUrl: this.relicCoreUrl,
      fetchClient: this.fetchClient,
      circuitCore: this.circuitCore,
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

    const { authHeader, userId, activeModelId, effectiveSettings, enableRelicAgent } = authResult;
    const intent = classifyQueryIntent(prompt, cartridge);

    // CAPA 1: Router Simbólico & Cortocircuito de Saludos
    if (enableRelicAgent && (intent === INTENT.GREETING || CHAT_BYPASS_REGEX.test(prompt))) {
      initSSEStream(res);
      sendSSEDelta(res, FAST_GREETING_MESSAGE);
      endSSEStream(res);
      this.saveHistory(sessionId, prompt, FAST_GREETING_MESSAGE);
      return;
    }

    // CAPA 2: Compilador Semántico RIR para Microkernel (Puerto 8080)
    if (intent === INTENT.RIR_SLOTS) {
      initSSEStream(res);
      const rirTarget = this.runtimeTargetManager?.getActiveChatUrl() || relicEngineUrl;
      await this.routeToRelicCore(res, prompt, sessionId, payload, rirTarget, { userId, authHeader });
      return;
    }

    // CAPA 3: Inferencia Generativa & Conversacional (RELIC C99 Engine / Cloud)
    initSSEStream(res);
    const dynamicChatUrl = this.runtimeTargetManager?.getActiveChatUrl() || null;
    const targetUrl = dynamicChatUrl || conversationalEngineUrl || relicEngineUrl || this.conversationalEngineUrl || this.relicCoreUrl;
    await this.routeToConversationalEngine(req, res, prompt, sessionId, payload, targetUrl, activeModelId, effectiveSettings, false, { authHeader, userId });
  }

  async routeToConversationalEngine(req, res, prompt, sessionId, payload = {}, engineUrl = null, activeModelId = 'default', modelSettings = {}, _isLocalFallbackRetry = false, authCtx = null) {
    const { authHeader, userId } = authCtx || this._extractAuthContext(req, payload);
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
      isLocalFallbackRetry: _isLocalFallbackRetry,
    });
  }

  async routeToRelicCore(res, prompt, sessionId, payload = {}, engineUrl = null, authContext = {}) {
    return this.intentRouter.routeToRelicCore(res, prompt, sessionId, payload, engineUrl, authContext);
  }

  async executeAutonomousFallback(res, prompt, sessionId, cartridge = 'auto', targetUrl = null) {
    return this.intentRouter.executeAutonomousFallback(res, prompt, sessionId, cartridge, targetUrl);
  }

  sessionNeedsLlmTitle(sessionId) {
    return this.intentRouter.sessionNeedsLlmTitle(sessionId);
  }

  async maybeAssignLlmTitle(res, sessionId, prompt, responseText, targetUrl, headers, model, force = false, authContext = {}) {
    return this.intentRouter.maybeAssignLlmTitle(res, sessionId, prompt, responseText, targetUrl, headers, model, force, authContext);
  }

  saveHistory(sessionId, prompt, responseText, parts = null) {
    return this.intentRouter.saveHistory(sessionId, prompt, responseText, parts);
  }
}
