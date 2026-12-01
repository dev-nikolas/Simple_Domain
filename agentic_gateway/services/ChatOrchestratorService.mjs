// Simple Domain — Chat Orchestrator Service (Opción A: Enrutador Cognitivo Tri-Capa)
// Principio de Responsabilidad Única (SRP):
// - Capa 1: Router Simbólico y Saludos (<1 ms, 0% CPU, sin tocar modelos)
// - Capa 2: Compilador Semántico RIR (JSON estricto, 64 tokens, puerto 8080)
// - Capa 3: Motor Conversacional SLM (puerto 8081) con contingencia local autónoma

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { config } from '../config.mjs';
import { initSSEStream, sendSSEDelta, endSSEStream } from '../views/sseView.mjs';
import { processSseStream } from '../controllers/conversationalDispatcher.mjs';
import { classifyQueryIntent, INTENT } from '../controllers/cognitiveRouter.mjs';
import { buildRirSlotPrompt, getRirInferenceParams, extractRirJson } from '../controllers/rirSlotCompiler.mjs';
import { dispatchLocalAutonomousChat } from '../controllers/localCognitiveDispatcher.mjs';
import { tokenUsageTracker } from './tokenUsageTracker.mjs';
import { CartridgeService } from './cartridges/cartridgeService.mjs';
import { executeShellTool, isShellEnabled } from '../tools/shellExecutor.mjs';

function buildShellToolPrompt() {
  const osLabel = process.platform === 'win32'
    ? 'Windows (usa sintaxis cmd/PowerShell, ej. ping -n 3 google.com, dir)'
    : 'Linux (usa sintaxis bash, ej. ping -c 3 google.com, ls)';
  return [
    `SO: ${osLabel}.`,
    'Tienes acceso a consola local mediante <tool_call>{"name":"relic_shell_exec","args":{"command":"COMANDO"}}</tool_call>.',
    'Puedes ejecutar cualquier comando de consola necesario; si el usuario pide ejecutar uno, responde ÚNICAMENTE con <tool_call>...</tool_call>.',
  ].join(' ');
}

function parseFirstToolCall(text) {
  const m = String(text || '').match(/<tool_call>\s*(\{[\s\S]*?\})\s*<\/tool_call>/i);
  if (!m) return null;
  try {
    const parsed = JSON.parse(m[1]);
    if (parsed && typeof parsed.name === 'string') return parsed;
  } catch {
    return null;
  }
  return null;
}

function extractImperativeShellCommand(prompt) {
  const text = String(prompt || '').trim();
  if (!text) return null;
  // Nunca disparar en preguntas teóricas ("¿qué hace...?", "explícame...", "cómo funciona...")
  if (/^(¿|\?|qu[eé]\s+(es|hace|significa)|expl[ií]came|c[oó]mo\s+funciona|para\s+qu[eé]\s+sirve)/i.test(text)) {
    return null;
  }
  const hasImperative = /\b(haz|realiza|ejecuta|corre|lanza|manda|usa|muestra|corre|run)\b/i.test(text);
  if (!hasImperative) return null;

  // 1) Ping imperativo: "realiza ping 3 veces a google" / "haz un ping a 8.8.8.8"
  if (/\bping\b/i.test(text)) {
    const countMatch = text.match(/\b(\d{1,2})\s*(?:veces|paquetes|pings)\b/i);
    const count = countMatch ? Math.max(1, Math.min(10, Number(countMatch[1]))) : 3;
    const hostMatch = text.match(/\ba\s+([a-zA-Z0-9.-]+)/i);
    let host = hostMatch ? hostMatch[1].replace(/[.,;?!]+$/, '') : 'google.com';
    if (!host.includes('.') && host.toLowerCase() !== 'localhost') host = `${host}.com`;
    const flag = process.platform === 'win32' ? '-n' : '-c';
    return `ping ${flag} ${count} ${host}`;
  }

  // 2) curl imperativo: "usa curl http://..."
  const curlMatch = text.match(/\bcurl\s+(https?:\/\/[^\s]+)/i);
  if (curlMatch) return `curl ${curlMatch[1]}`;

  // 3) git status/log/diff imperativo
  const gitMatch = text.match(/\b(git\s+(?:status|log|diff|branch)(?:\s+[^\n;]+)?)/i);
  if (gitMatch) return gitMatch[1].trim();

  // 4) "ejecuta <comando>" explícito
  const execMatch = text.match(/^(?:ejecuta|corre|run)\s+(?:el\s+comando\s+)?[`"]?([^`"\n]+)[`"]?$/i);
  if (execMatch) return execMatch[1].trim();

  return null;
}

function sendSseToolEvent(res, toolEvent) {
  if (!res || res.writableEnded) return;
  res.write(`data: ${JSON.stringify({ tool_event: toolEvent })}\n\n`);
}

const DEFAULT_NEUTRAL_SYSTEM_PROMPT =
  'Eres un asistente técnico claro, preciso y honesto. Responde en el idioma del usuario de forma directa y útil. Si no conoces un dato, dilo con claridad sin inventar nombres, cifras ni instituciones.';

const RELIC_AGENT_SYSTEM_PROMPT =
  'Eres RELIC, un motor neuro-simbólico local. Responde en el idioma del usuario de forma clara, precisa y técnica.';

// Heurística rápida para detectar saludos o charlas que no requieren RIR/Herramientas
const CHAT_BYPASS_REGEX = /^(hola|buenos|buenas|hey|saludos|que tal|como estas|quien eres|explicame|resumen)[?!.\s]*$/i;
const FAST_GREETING_MESSAGE = "¡Hola! Soy RELIC. El motor neuro-simbólico está listo y en línea. ¿En qué te ayudo hoy?";

function loadActiveModelContext() {
  try {
    const modelsDir = path.resolve(
      process.env.RELIC_MODELS_DIR || path.join(config.RELIC_PROJECT_ROOT || path.resolve(process.cwd(), '..', 'RELIC-project'), 'models')
    );
    const registryPath = path.join(modelsDir, 'registry.json');
    if (!fs.existsSync(registryPath)) return { modelId: 'default', settings: {} };
    const reg = JSON.parse(fs.readFileSync(registryPath, 'utf8'));
    const activeModelId = reg?.activeModelId || 'default';
    const relFromModels = String(activeModelId).replace(/^models[\\/]/i, '');
    const slug = relFromModels.split(/[\\/]/)[0];
    const settingsPath = slug ? path.join(modelsDir, slug, 'settings.json') : null;
    if (settingsPath && fs.existsSync(settingsPath)) {
      const settings = JSON.parse(fs.readFileSync(settingsPath, 'utf8'));
      return { modelId: activeModelId, settings: settings && typeof settings === 'object' ? settings : {} };
    }
    return { modelId: activeModelId, settings: {} };
  } catch {
    return { modelId: 'default', settings: {} };
  }
}

const MAX_FAILURES = 3;
const CIRCUIT_OPEN_MS = 15000; // 15 segundos de cuarentena

class CircuitBreaker {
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

export class ChatOrchestratorService {
  constructor(sessionStoreOrDeps, maybeMemoryStore, options = {}) {
    if (sessionStoreOrDeps && typeof sessionStoreOrDeps === 'object' && ('sessionStore' in sessionStoreOrDeps)) {
      this.sessionStore = sessionStoreOrDeps.sessionStore;
      this.memoryStore = sessionStoreOrDeps.memoryStore;
      this.runtimeTargetManager = sessionStoreOrDeps.runtimeTargetManager || null;
      this.conversationalEngineUrl = sessionStoreOrDeps.conversationalEngineUrl || config.CONVERSATIONAL_ENGINE_URL || 'http://127.0.0.1:8081/v1/chat/completions';
      this.relicCoreUrl = sessionStoreOrDeps.relicCoreUrl || config.RELIC_CORE_URL || 'http://127.0.0.1:8080/v1/chat/completions';
      this.fetchClient = sessionStoreOrDeps.fetchClient || globalThis.fetch;
    } else {
      this.sessionStore = sessionStoreOrDeps;
      this.memoryStore = maybeMemoryStore;
      this.runtimeTargetManager = options.runtimeTargetManager || null;
      this.conversationalEngineUrl = options.conversationalEngineUrl || config.CONVERSATIONAL_ENGINE_URL || 'http://127.0.0.1:8081/v1/chat/completions';
      this.relicCoreUrl = options.relicCoreUrl || config.RELIC_CORE_URL || 'http://127.0.0.1:8080/v1/chat/completions';
      this.fetchClient = options.fetchClient || globalThis.fetch;
    }
    this.circuitConv = new CircuitBreaker('conversational-8081');
    this.circuitCore = new CircuitBreaker('relic-core-8080');
  }

  async dispatch({ req, res, payload, relicEngineUrl, conversationalEngineUrl }) {
    const messages = Array.isArray(payload.messages) ? payload.messages : [];
    const lastUser = messages.filter((m) => m.role === 'user').pop();
    const prompt = (payload.prompt || lastUser?.content || '').trim();
    const sessionId = payload.sessionId || payload.session_id;
    const cartridge = payload.cartridge || 'auto';
    const { modelId: activeModelId, settings: modelSettings } = loadActiveModelContext();
    const enableRelicAgent =
      payload.enableRelicAgent !== undefined
        ? Boolean(payload.enableRelicAgent)
        : Boolean(modelSettings.enableRelicAgent);

    // ──────────────────────────────────────────────────────────────────────────
    // CAPA 1: Router Simbólico & Cortocircuito de Saludos (solo si agente RELIC está activo)
    // ──────────────────────────────────────────────────────────────────────────
    const intent = classifyQueryIntent(prompt, cartridge);

    if (enableRelicAgent && (intent === INTENT.GREETING || CHAT_BYPASS_REGEX.test(prompt))) {
      initSSEStream(res);
      sendSSEDelta(res, FAST_GREETING_MESSAGE);
      endSSEStream(res);
      this.saveHistory(sessionId, prompt, FAST_GREETING_MESSAGE);
      return;
    }

    // ──────────────────────────────────────────────────────────────────────────
    // CAPA 2: Compilador Semántico RIR para Microkernel (Puerto 8080, Cero CoT)
    // ──────────────────────────────────────────────────────────────────────────
    if (intent === INTENT.RIR_SLOTS) {
      initSSEStream(res);
      const rirTarget = this.runtimeTargetManager?.getActiveChatUrl() || relicEngineUrl;
      await this.routeToRelicCore(res, prompt, sessionId, payload, rirTarget);
      return;
    }

    // ──────────────────────────────────────────────────────────────────────────
    // CAPA 3: Inferencia Generativa & Conversacional (RELIC C99 Engine / Cloud)
    // ──────────────────────────────────────────────────────────────────────────
    initSSEStream(res);
    const dynamicChatUrl = this.runtimeTargetManager?.getActiveChatUrl() || null;
    const targetUrl = dynamicChatUrl || conversationalEngineUrl || relicEngineUrl || this.conversationalEngineUrl || this.relicCoreUrl;
    await this.routeToConversationalEngine(req, res, prompt, sessionId, payload, targetUrl, activeModelId, modelSettings);
  }

  async routeToConversationalEngine(req, res, prompt, sessionId, payload = {}, engineUrl = null, activeModelId = 'default', modelSettings = {}, _isLocalFallbackRetry = false) {
    const usingCloud = !_isLocalFallbackRetry && Boolean(this.runtimeTargetManager?.isUsingCloud());
    const targetUrl = engineUrl || this.runtimeTargetManager?.getActiveChatUrl() || this.conversationalEngineUrl || this.relicCoreUrl;
    const engineHeaders = {
      'Content-Type': 'application/json',
      ...(usingCloud ? (this.runtimeTargetManager?.getActiveAuthHeaders() || {}) : {}),
    };
    if (!usingCloud && this.circuitConv.isOpen()) {
      console.warn(`[Orchestrator] CircuitBreaker (${targetUrl}) ABIERTO. Cortocircuitando a fallback inmediato.`);
      await this.executeAutonomousFallback(res, prompt, sessionId, payload.cartridge, targetUrl);
      return;
    }

    const timeoutMs = config.ENGINE_TIMEOUT_MS || 180000;

    const rawMessages = Array.isArray(payload.messages) && payload.messages.length > 0
      ? payload.messages
      : [{ role: "user", content: prompt }];
    const hasSystem = rawMessages.some((m) => m.role === 'system' && String(m.content || '').trim().length > 0);
    let defaultSys = (modelSettings.systemPrompt && String(modelSettings.systemPrompt).trim())
      || (modelSettings.enableRelicAgent ? RELIC_AGENT_SYSTEM_PROMPT : DEFAULT_NEUTRAL_SYSTEM_PROMPT);

    if (Array.isArray(modelSettings.cartridges) && modelSettings.cartridges.length > 0) {
      try {
        const cartSvc = new CartridgeService();
        const { combinedRolePrompt, contextBlock } = await cartSvc.buildGlobalContext(modelSettings.cartridges, prompt);
        if (combinedRolePrompt) defaultSys += `\n\n${combinedRolePrompt}`;
        if (contextBlock) defaultSys += `\n\nContexto de Cartuchos:\n${contextBlock}`;
      } catch {
        // No bloquear inferencia si falla lectura de cartuchos
      }
    }

    if (isShellEnabled()) {
      defaultSys += `\n\n${buildShellToolPrompt()}`;
    }

    const finalMessages = hasSystem
      ? rawMessages
      : [{ role: 'system', content: defaultSys }, ...rawMessages];

    const requestPayload = {
      model: payload.model || activeModelId || "relic_core",
      messages: finalMessages,
      cartridge: payload.cartridge || 'auto',
      stream: true,
      temperature: payload.temperature !== undefined
        ? payload.temperature
        : (modelSettings.temperature !== undefined ? Number(modelSettings.temperature) : 0.3),
      max_tokens: payload.max_tokens !== undefined
        ? payload.max_tokens
        : (modelSettings.maxTokens !== undefined ? Number(modelSettings.maxTokens) : 512),
    };

    const connectController = new AbortController();
    const connectTimer = setTimeout(() => connectController.abort(new Error("ENGINE_CONNECT_TIMEOUT")), timeoutMs);
    let clientAborted = false;
    let streamStarted = false;
    const startTimeMs = Date.now();

    const onClientClose = () => {
      if (!res.writableEnded) {
        clientAborted = true;
        connectController.abort(new Error("CLIENT_ABORTED"));
      }
    };
    // Solo escuchar res.on('close'): en Node.js, req.on('close') se dispara al terminar de leer el body POST
    res?.on?.('close', onClientClose);

    try {
      // Atajo determinista imperativo (evita que modelos 1.5B fallen al emitir <tool_call>)
      const imperativeCmd = isShellEnabled() ? extractImperativeShellCommand(prompt) : null;
      if (imperativeCmd) {
        const callId = `call_${crypto.randomUUID().slice(0, 8)}`;
        sendSseToolEvent(res, { callId, toolName: 'relic_shell_exec', status: 'running', args: { command: imperativeCmd }, result: '' });
        const toolOut = await executeShellTool(imperativeCmd, {
          abortSignal: connectController.signal,
          onOutput: (liveText) => {
            sendSseToolEvent(res, { callId, toolName: 'relic_shell_exec', status: 'running', args: { command: imperativeCmd }, result: liveText });
          },
        });
        const finalOut = toolOut.status === 'completed' || toolOut.status === 'error'
          ? (toolOut.stdout || toolOut.stderr || '(sin salida)')
          : (toolOut.reason || toolOut.error);
        sendSseToolEvent(res, {
          callId,
          toolName: 'relic_shell_exec',
          status: toolOut.status,
          approvalId: toolOut.approvalId,
          args: { command: imperativeCmd },
          result: finalOut,
          durationMs: toolOut.durationMs || 0,
        });

        let summaryText = '';
        if ((toolOut.status === 'completed' || toolOut.status === 'error') && !clientAborted) {
          const summaryPayload = {
            ...requestPayload,
            messages: [
              { role: 'system', content: 'Ya se ejecutó el comando; resume este resultado de forma clara y concisa en el idioma del usuario sin volver a emitir <tool_call>.' },
              { role: 'user', content: prompt },
              { role: 'assistant', content: `Resultado del comando "${imperativeCmd}":\n${finalOut}` },
              { role: 'user', content: 'Informa el resultado anterior al usuario.' },
            ],
          };
          const res2 = await this.fetchClient(targetUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(summaryPayload),
            signal: connectController.signal,
          });
          if (res2.ok && res2.body) {
            const reader2 = res2.body.getReader();
            connectController.signal.addEventListener('abort', () => { reader2.cancel().catch(() => {}); }, { once: true });
            summaryText = await processSseStream(reader2, res);
          }
        }
        clearTimeout(connectTimer);
        if (!clientAborted) {
          endSSEStream(res);
          this.saveHistory(sessionId, prompt, summaryText || finalOut);
        }
        return;
      }

      const response = await this.fetchClient(targetUrl, {
        method: 'POST',
        headers: engineHeaders,
        body: JSON.stringify(requestPayload),
        signal: connectController.signal,
      });
      clearTimeout(connectTimer);

      if (!response.ok || !response.body) {
        throw new Error(`HTTP Error: ${response.status}`);
      }

      if (usingCloud) {
        this.runtimeTargetManager?.recordCloudSuccess();
      } else {
        this.circuitConv.recordSuccess();
      }
      streamStarted = true;
      const reader = response.body.getReader();
      const abortReader = () => { reader.cancel().catch(() => {}); };
      connectController.signal.addEventListener('abort', abortReader, { once: true });

      let fullText = await processSseStream(reader, res);

      // Si el modelo emitió <tool_call>, ejecutar la herramienta y hacer segunda vuelta sin intercepción
      const toolCall = !clientAborted && isShellEnabled() ? parseFirstToolCall(fullText) : null;
      if (toolCall && toolCall.name === 'relic_shell_exec' && toolCall.args?.command) {
        const callId = `call_${crypto.randomUUID().slice(0, 8)}`;
        const cmd = String(toolCall.args.command);
        sendSseToolEvent(res, { callId, toolName: 'relic_shell_exec', status: 'running', args: { command: cmd }, result: '' });
        const toolOut = await executeShellTool(cmd, {
          abortSignal: connectController.signal,
          onOutput: (liveText) => {
            sendSseToolEvent(res, { callId, toolName: 'relic_shell_exec', status: 'running', args: { command: cmd }, result: liveText });
          },
        });
        sendSseToolEvent(res, {
          callId,
          toolName: 'relic_shell_exec',
          status: toolOut.status,
          approvalId: toolOut.approvalId,
          args: { command: cmd },
          result: toolOut.status === 'completed' || toolOut.status === 'error'
            ? (toolOut.stdout || toolOut.stderr || '(sin salida)')
            : (toolOut.reason || toolOut.error),
          durationMs: toolOut.durationMs || 0,
        });

        if (toolOut.status === 'completed' || toolOut.status === 'error') {
          const summaryPayload = {
            ...requestPayload,
            messages: [
              { role: 'system', content: 'Ya se ejecutó el comando; resume este resultado de forma clara en el idioma del usuario sin volver a emitir <tool_call>.' },
              { role: 'user', content: prompt },
              { role: 'assistant', content: `Resultado del comando "${cmd}":\n${toolOut.stdout || toolOut.stderr || '(sin salida)'}` },
              { role: 'user', content: 'Resume el resultado anterior para el usuario.' },
            ],
          };
          const res2 = await this.fetchClient(targetUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(summaryPayload),
            signal: connectController.signal,
          });
          if (res2.ok && res2.body) {
            const reader2 = res2.body.getReader();
            connectController.signal.addEventListener('abort', () => { reader2.cancel().catch(() => {}); }, { once: true });
            fullText = await processSseStream(reader2, res);
          }
        }
      }

      if (!clientAborted) {
        endSSEStream(res);
        this.saveHistory(sessionId, prompt, fullText);
      }

      // Registrar telemetría de tokens indexada por modelId (+ envío autenticado a Control Plane)
      const elapsedMs = Date.now() - startTimeMs;
      const estPromptTokens = Math.max(1, Math.round(prompt.length / 3.8));
      const estCompletionTokens = Math.max(1, Math.round((fullText || '').length / 3.8));
      const userId = payload.userId || payload.user_id || req?.headers?.['x-user-id'] || null;
      const authHeader = req?.headers?.authorization || null;
      tokenUsageTracker.recordInference({
        modelId: activeModelId || requestPayload.model,
        promptTokens: estPromptTokens,
        completionTokens: estCompletionTokens,
        durationMs: elapsedMs,
        userId,
        authHeader,
      });
    } catch (err) {
      clearTimeout(connectTimer);
      if (clientAborted || err?.name === 'AbortError' || err?.message === 'CLIENT_ABORTED') {
        if (!res.writableEnded) res.end();
        return;
      }
      if (usingCloud) {
        this.runtimeTargetManager?.recordCloudFailure();
        const canFallbackLocal = !streamStarted && Boolean(this.runtimeTargetManager?.state?.cloud?.fallbackToLocal);
        if (canFallbackLocal) {
          const localChatUrl = `${this.runtimeTargetManager.getLocalEngineUrl()}/v1/chat/completions`;
          console.warn(`[Orchestrator] Nodo cloud (${targetUrl}) falló (${err.message}). Reintentando en motor local (${localChatUrl}).`);
          res?.off?.('close', onClientClose);
          await this.routeToConversationalEngine(req, res, prompt, sessionId, payload, localChatUrl, activeModelId, modelSettings, true);
          return;
        }
      } else {
        this.circuitConv.recordFailure();
      }
      console.warn(`[Orchestrator] Motor de inferencia (${targetUrl}) inaccesible. Activando Fallback:`, err.message);
      if (!streamStarted) {
        await this.executeAutonomousFallback(res, prompt, sessionId, payload.cartridge, targetUrl);
      } else {
        endSSEStream(res);
      }
    } finally {
      res?.off?.('close', onClientClose);
    }
  }

  async routeToRelicCore(res, prompt, sessionId, payload = {}, engineUrl = null) {
    let rawModelOutput = '';

    if (!this.circuitCore.isOpen()) {
      const targetUrl = engineUrl || this.relicCoreUrl;
      const rirPrompt = buildRirSlotPrompt(prompt);
      const rirParams = getRirInferenceParams();

      const rirPayload = {
        model: "relic_core_h1",
        messages: [
          { role: "system", content: "Extract intent and slots to JSON. Format: {\"action\":\"...\",\"slots\":{...}}" },
          { role: "user", content: rirPrompt }
        ],
        cartridge: 'rir',
        temperature: rirParams.temperature,
        max_tokens: rirParams.max_tokens || 64, // Límite estricto para evitar quemar CPU
        stop: rirParams.stop || ["<|box_end|>", "\n}"],
        stream: false
      };

      try {
        const response = await this.fetchClient(targetUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(rirPayload),
          signal: AbortSignal.timeout(config.ENGINE_TIMEOUT_MS || 5000),
        });

        if (!response.ok) {
          throw new Error(`Microkernel HTTP ${response.status}`);
        }

        this.circuitCore.recordSuccess();
        const contentType = response.headers.get('content-type') || '';
        if (contentType.includes('application/json')) {
          const json = await response.json();
          rawModelOutput = json.choices?.[0]?.message?.content || '';
        } else if (response.body) {
          rawModelOutput = await processSseStream(response.body.getReader(), null);
        }
      } catch (err) {
        this.circuitCore.recordFailure();
        console.warn("[Orchestrator] Microkernel 8080 inaccesible para RIR:", err.message);
      }
    } else {
      console.warn("[Orchestrator] CircuitBreaker (8080) ABIERTO. Extrayendo RIR localmente sin llamada de red.");
    }

    const structured = extractRirJson(rawModelOutput || prompt);
    const outputText = "```json\n" + JSON.stringify(structured, null, 2) + "\n```";
    sendSSEDelta(res, outputText);
    endSSEStream(res);
    this.saveHistory(sessionId, prompt, outputText);
  }

  async executeAutonomousFallback(res, prompt, sessionId, cartridge = 'auto', targetUrl = null) {
    await dispatchLocalAutonomousChat({
      res,
      prompt,
      cartridge,
      sessionId,
      sessionStore: this.sessionStore,
      relicMemoryStore: this.memoryStore,
      targetUrl,
    });
  }

  saveHistory(sessionId, prompt, responseText) {
    if (sessionId && this.sessionStore && responseText && responseText.trim()) {
      this.sessionStore.addMessage(sessionId, { role: 'user', content: prompt });
      this.sessionStore.addMessage(sessionId, { role: 'assistant', content: responseText });
    }
  }
}
