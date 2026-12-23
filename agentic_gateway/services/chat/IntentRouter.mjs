// Simple Domain — Intent Router (Capas 1 y 2 + Fallback Autónomo + Títulos LLM)

import { config } from '../../config.mjs';
import { createSseEventEmitter } from './SseEventEmitter.mjs';
import { generateChatTitle } from '../chatTitleService.mjs';
import { processSseStream } from '../../controllers/conversationalDispatcher.mjs';
import { buildRirSlotPrompt, getRirInferenceParams, extractRirJson } from '../../controllers/rirSlotCompiler.mjs';
import { dispatchLocalAutonomousChat } from '../../controllers/localCognitiveDispatcher.mjs';
import { tokenUsageTracker } from '../tokenUsageTracker.mjs';
import { SpecialistSelector } from './SpecialistSelector.mjs';

export const CHAT_BYPASS_REGEX = /^(hola|buenos|buenas|hey|saludos|que tal|como estas|quien eres|explicame|resumen)[?!.\s]*$/i;
export const FAST_GREETING_MESSAGE = '¡Hola! Soy RELIC. El motor neuro-simbólico está listo y en línea. ¿En qué te ayudo hoy?';

const MAX_FAILURES = 3;
const CIRCUIT_OPEN_MS = 15000;

export class CircuitBreaker {
  constructor(name = 'default') {
    this.name = name;
    this.failures = 0;
    this.openUntil = 0;
  }

  isOpen() {
    if (this.failures >= MAX_FAILURES) {
      if (Date.now() > this.openUntil) {
        this.failures = 0;
        return false;
      }
      return true;
    }
    return false;
  }

  recordFailure() {
    this.failures++;
    if (this.failures >= MAX_FAILURES) {
      this.openUntil = Date.now() + CIRCUIT_OPEN_MS;
      console.warn(`[CircuitBreaker:${this.name}] Circuito ABIERTO. Cuarentena de ${CIRCUIT_OPEN_MS}ms activada.`);
    }
  }

  recordSuccess() {
    this.failures = 0;
  }
}

export class IntentRouter {
  constructor({
    sessionStore,
    memoryStore,
    relicCoreUrl,
    fetchClient = globalThis.fetch,
    circuitCore = new CircuitBreaker('relic-core-8080'),
    specialistSelector = null,
    specialistSelectorOptions = null,
  } = {}) {
    this.sessionStore = sessionStore;
    this.memoryStore = memoryStore;
    this.relicCoreUrl = relicCoreUrl || (config.RELIC_SERVER_URL ? `${config.RELIC_SERVER_URL}/v1/chat/completions` : 'http://127.0.0.1:8080/v1/chat/completions');
    this.fetchClient = fetchClient;
    this.circuitCore = circuitCore;
    this.specialistSelector = specialistSelector || new SpecialistSelector(specialistSelectorOptions || {});
    this.lastSwarmDecision = null;
  }

  _ensureEmitter(res, emitter = null) {
    if (emitter) return emitter;
    // Reuse the per-response emitter to avoid interleaved writers/timers.
    const existing = res?.__sseEmitter;
    if (existing) {
      if (!existing.closed && !res?.headersSent) existing.init();
      return existing;
    }
    const sse = createSseEventEmitter(res);
    // Si ya hay headers enviados, no reinicializamos; si no, iniciamos.
    if (!res?.headersSent) sse.init();
    return sse;
  }

  /**
   * C-Policy (ligera): decide Nivel A (MoC in-model) vs Nivel B (delegate_specialist_task).
   * No fuerza delegación; solo anota/decide cuando aplique.
   */
  decideSwarmPolicy(input = {}, ctx = {}) {
    const decision = this.specialistSelector.decide(input, ctx);
    this.lastSwarmDecision = decision;
    return decision;
  }

  annotateSwarmPolicy(prompt, payload = {}, ctx = {}) {
    try {
      const input = {
        text: typeof prompt === 'string' ? prompt : '',
        prompt: typeof prompt === 'string' ? prompt : '',
        context_notes: typeof payload?.context_notes === 'string' ? payload.context_notes : '',
        doc_refs: Array.isArray(payload?.doc_refs) ? payload.doc_refs : [],
        snippets: Array.isArray(payload?.snippets) ? payload.snippets : [],
        domain: payload?.domain || payload?.intent || '',
        intent: payload?.intent || '',
        cache_policy: payload?.cache_policy || ctx?.cachePolicy || 'default',
      };
      return this.decideSwarmPolicy(input, ctx);
    } catch {
      return null;
    }
  }

  async routeToRelicCore(res, prompt, sessionId, payload = {}, engineUrl = null, authContext = {}, emitter = null) {
    const sse = this._ensureEmitter(res, emitter);
    let rawModelOutput = '';
    let upstreamUsage = null;
    const startTimeMs = Date.now();
    let engineCalled = false;

    if (!this.circuitCore.isOpen()) {
      const targetUrl = engineUrl || this.relicCoreUrl;
      const rirPrompt = buildRirSlotPrompt(prompt);
      const rirParams = getRirInferenceParams();

      const rirPayload = {
        model: 'relic_core_h1',
        messages: [
          { role: 'system', content: 'Extract intent and slots to JSON. Format: {"action":"...","slots":{...}}' },
          { role: 'user', content: rirPrompt },
        ],
        cartridge: 'rir',
        temperature: rirParams.temperature,
        max_tokens: rirParams.max_tokens || 64,
        stop: rirParams.stop || ['<|box_end|>', '\n}'],
        stream: false,
      };

      try {
        const rirTimeoutMs = Number(process.env.RIR_TIMEOUT_MS || config.RIR_TIMEOUT_MS || 5000);
        const response = await this.fetchClient(targetUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(rirPayload),
          signal: AbortSignal.timeout(Number.isFinite(rirTimeoutMs) && rirTimeoutMs > 0 ? rirTimeoutMs : 5000),
        });

        if (!response.ok) {
          throw new Error(`Microkernel HTTP ${response.status}`);
        }

        this.circuitCore.recordSuccess();
        engineCalled = true;
        const contentType = response.headers.get('content-type') || '';
        if (contentType.includes('application/json')) {
          const json = await response.json();
          rawModelOutput = json.choices?.[0]?.message?.content || '';
          if (json.usage) upstreamUsage = json.usage;
        } else if (response.body) {
          rawModelOutput = await processSseStream(
            response.body.getReader(),
            null,
            undefined,
            null,
            (usage) => { upstreamUsage = usage; },
            { emitter: null }
          );
        }
      } catch (err) {
        this.circuitCore.recordFailure();
        console.warn('[Orchestrator] Microkernel 8080 inaccesible para RIR:', err.message);
      }
    } else {
      console.warn('[Orchestrator] CircuitBreaker (8080) ABIERTO. Extrayendo RIR localmente sin llamada de red.');
    }

    const structured = extractRirJson(rawModelOutput || prompt);
    // C-Policy: anotación ligera (no fuerza delegación, no altera flujo).
    this.annotateSwarmPolicy(prompt, { ...(payload || {}), intent: structured?.action || payload?.intent || '' });
    const outputText = '```json\n' + JSON.stringify(structured, null, 2) + '\n```';
    sse.delta(outputText);
    sse.state('done');
    sse.done();
    const userId = authContext.userId || payload.userId || payload.user_id || null;
    this.saveHistory(sessionId, prompt, outputText, null, userId);

    if (engineCalled) {
      const authHeader = authContext.authHeader || null;
      const promptTokens = Number.isFinite(upstreamUsage?.prompt_tokens)
        ? upstreamUsage.prompt_tokens
        : Math.max(1, Math.round(String(prompt || '').length / 3.8));
      const completionTokens = Number.isFinite(upstreamUsage?.completion_tokens)
        ? upstreamUsage.completion_tokens
        : Math.max(1, Math.round(String(rawModelOutput || outputText || '').length / 3.8));
      tokenUsageTracker.recordInference({
        modelId: 'relic_core_h1',
        promptTokens,
        completionTokens,
        durationMs: Date.now() - startTimeMs,
        userId,
        authHeader,
      });
    }
  }

  async executeAutonomousFallback(res, prompt, sessionId, cartridge = 'auto', targetUrl = null, emitter = null) {
    const sse = this._ensureEmitter(res, emitter);
    await dispatchLocalAutonomousChat({
      res,
      prompt,
      cartridge,
      sessionId,
      sessionStore: this.sessionStore,
      relicMemoryStore: this.memoryStore,
      targetUrl,
      emitter: sse,
    });
  }

  sessionNeedsLlmTitle(sessionId, ownerId = null) {
    if (!sessionId || !this.sessionStore || typeof this.sessionStore.get !== 'function') return false;
    const session = ownerId ? this.sessionStore.get(sessionId, ownerId) : this.sessionStore.get(sessionId);
    if (!session || typeof session.then === 'function') return false;
    return Boolean(!session.title || session.title === 'Nueva Conversación');
  }

  async maybeAssignLlmTitle(res, sessionId, prompt, responseText, targetUrl, headers, model, force = false, authContext = {}, emitter = null) {
    if (!sessionId || !this.sessionStore || typeof this.sessionStore.get !== 'function') return;
    const ownerId = authContext?.userId || null;
    const session = ownerId
      ? await this.sessionStore.get(sessionId, ownerId)
      : await this.sessionStore.get(sessionId);
    if (!session || (!force && session.title && session.title !== 'Nueva Conversación')) return;
    const titleStartMs = Date.now();
    const title = await generateChatTitle({
      prompt,
      assistantReply: responseText,
      targetUrl,
      headers,
      model,
      fetchClient: this.fetchClient,
    });
    if (targetUrl && typeof this.fetchClient === 'function') {
      tokenUsageTracker.recordInference({
        modelId: model || 'relic_core',
        promptTokens: Math.max(1, Math.round((String(prompt || '').slice(0, 180).length + String(responseText || '').slice(0, 180).length) / 3.8)),
        completionTokens: Math.max(1, Math.round(String(title || '').length / 3.8)),
        durationMs: Date.now() - titleStartMs,
        userId: ownerId,
        authHeader: authContext.authHeader || null,
      });
    }
    if (title && typeof this.sessionStore.updateTitle === 'function') {
      await this.sessionStore.updateTitle(sessionId, title, ownerId);
      const sse = emitter || res?.__sseEmitter || null;
      if (sse) {
        // Unified emitter: no-op if stream already done/closed.
        sse.sessionTitle({ sessionId, title });
      } else if (res && !res.writableEnded && !res.destroyed) {
        // Compat fallback (no emitter in context): emit one-shot without creating a buffered second emitter.
        const compat = createSseEventEmitter(res);
        compat.sessionTitle({ sessionId, title });
      }
    }
  }

  saveHistory(sessionId, prompt, responseText, parts = null, ownerId = null) {
    const hasParts = Array.isArray(parts) && parts.length > 0;
    if (sessionId && this.sessionStore && ((responseText && responseText.trim()) || hasParts)) {
      this.sessionStore.addMessage(sessionId, { role: 'user', content: prompt }, ownerId);
      this.sessionStore.addMessage(sessionId, {
        role: 'assistant',
        content: responseText || '',
        ...(hasParts ? { parts } : {}),
      }, ownerId);
    }
  }
}
