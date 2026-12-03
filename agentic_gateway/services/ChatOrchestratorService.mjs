// Simple Domain — Chat Orchestrator Service (Opción A: Enrutador Cognitivo Tri-Capa)
// Principio de Responsabilidad Única (SRP):
// - Capa 1: Router Simbólico y Saludos (<1 ms, 0% CPU, sin tocar modelos)
// - Capa 2: Compilador Semántico RIR (JSON estricto, 64 tokens, puerto 8080)
// - Capa 3: Motor Conversacional SLM (puerto 8081) con contingencia local autónoma

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { config } from '../config.mjs';
import {
  initSSEStream,
  sendSSEDelta,
  sendSSEText,
  sendSSEToolStart,
  sendSSEToolEnd,
  sendSSESessionTitle,
  endSSEStream,
} from '../views/sseView.mjs';
import { generateChatTitle } from './chatTitleService.mjs';
import { processSseStream } from '../controllers/conversationalDispatcher.mjs';
import { classifyQueryIntent, INTENT } from '../controllers/cognitiveRouter.mjs';
import { buildRirSlotPrompt, getRirInferenceParams, extractRirJson } from '../controllers/rirSlotCompiler.mjs';
import { dispatchLocalAutonomousChat } from '../controllers/localCognitiveDispatcher.mjs';
import { tokenUsageTracker } from './tokenUsageTracker.mjs';
import { CartridgeService } from './cartridges/cartridgeService.mjs';
import {
  executeTool,
  getEnabledChatTools,
  isToolEnabled,
} from '../tools/index.mjs';

const MAX_TOOL_STEPS = 5;

function buildToolsSystemPrompt(enabledTools) {
  if (!Array.isArray(enabledTools) || enabledTools.length === 0) return '';
  const list = enabledTools
    .map((t) => {
      const fn = t.function || t;
      const params = Object.keys(fn.parameters?.properties || {}).join(', ');
      return `- ${fn.name}(${params}): ${fn.description}`;
    })
    .join('\n');
  return [
    'Eres un agente local con acceso REAL a archivos, carpetas y terminal mediante herramientas. NUNCA digas que eres solo un asistente de texto ni que no tienes acceso a la terminal o archivos. NO inventes resultados; llama la herramienta inmediatamente:',
    list,
    'Formato estricto de llamada: <tool_call>{"name":"nombre","arguments":{...}}</tool_call>',
    'Ejemplos:',
    '- Crear archivo: <tool_call>{"name":"write_file","arguments":{"path":"notas.txt","content":"Hola mundo"}}</tool_call>',
    '- Crear carpeta: <tool_call>{"name":"create_folder","arguments":{"path":"pruebas"}}</tool_call>',
  ].join('\n');
}

function parseToolCall(text) {
  const raw = String(text || '');
  const tagIdx = raw.search(/<tool_call>/i);
  let candidate = '';
  if (tagIdx !== -1) {
    const afterTag = raw.slice(tagIdx).replace(/^<tool_call>\s*/i, '');
    const endIdx = afterTag.search(/<\/tool_call>/i);
    candidate = (endIdx !== -1 ? afterTag.slice(0, endIdx) : afterTag).trim();
  } else {
    const trimmed = raw.trim();
    if (!trimmed.startsWith('{')) return null;
    candidate = trimmed;
  }
  const jsonMatch = candidate.match(/\{[\s\S]*\}/);
  if (!jsonMatch) return null;
  try {
    const parsed = JSON.parse(jsonMatch[0]);
    const toolName = parsed?.name ?? parsed?.tool;
    if (parsed && typeof toolName === 'string' && toolName.trim()) {
      const args = parsed.arguments ?? parsed.args ?? {};
      return {
        name: toolName.trim(),
        arguments: typeof args === 'object' && args !== null ? args : {},
      };
    }
  } catch {
    return null;
  }
  return null;
}

function ensureClosedToolCall(rawText) {
  const str = String(rawText || '');
  if (/<tool_call>/i.test(str) && !/<\/tool_call>/i.test(str)) {
    return `${str}</tool_call>`;
  }
  return str;
}

function extractPingFallback(prompt) {
  const text = String(prompt || '').trim();
  if (!text) return null;
  if (/^(¿|\?|qu[eé]\s+(es|hace|significa)|expl[ií]came|c[oó]mo\s+funciona|para\s+qu[eé]\s+sirve)/i.test(text)) {
    return null;
  }
  if (!/\b(haz|realiza|ejecuta|corre|lanza|manda|usa|run)\b/i.test(text) || !/\bping\b/i.test(text)) {
    return null;
  }
  const countMatch = text.match(/\b(\d{1,2})\s*(?:veces|paquetes|pings)\b/i);
  const count = countMatch ? Math.max(1, Math.min(5, Number(countMatch[1]))) : 3;
  const hostMatch = text.match(/\ba\s+([a-zA-Z0-9.-]+)/i);
  let host = hostMatch ? hostMatch[1].replace(/[.,;?!]+$/, '') : 'google.com';
  if (!host.includes('.') && host.toLowerCase() !== 'localhost') host = `${host}.com`;
  return { host, count };
}

function extractFindPathFallback(prompt) {
  const text = String(prompt || '').trim();
  if (!text) return null;
  if (/^(¿|\?|qu[eé]\s+(es|hace|significa)|expl[ií]came|c[oó]mo\s+funciona)/i.test(text)) {
    return null;
  }
  const m = text.match(/\b(?:encuentra|busca|ubica|localiza)\b[\s\S]*?\b(?:la\s+)?(?:carpeta|directorio|folder|archivo)\s+[`"]?([a-zA-Z0-9._-]+)[`"]?/i);
  if (!m) return null;
  return { name: m[1].trim() };
}

function extractLsFallback(prompt) {
  const text = String(prompt || '').trim();
  if (!text) return null;
  if (/\b(qu[eé]\s+(es|hace|significa)|expl[ií]came|c[oó]mo\s+funciona|para\s+qu[eé]\s+sirve)\s+(el\s+comando\s+)?ls\b/i.test(text)) {
    return null;
  }
  if (/\b(haz|hacer|realiza|realizar|ejecuta|ejecutar|corre|correr|muestra|mostrar|dime)\b[\s\S]*?\b(ls|dir|hay\s+en\s+la\s+carpeta)\b/i.test(text) || /^ls\b/i.test(text)) {
    return { path: '.' };
  }
  return null;
}

function extractCreateFolderFallback(prompt) {
  const text = String(prompt || '').trim();
  if (!text) return null;
  const mkdirM = text.match(/^mkdir\s+[`"]?([a-zA-Z0-9._/\\-]+)[`"]?/i);
  if (mkdirM) return { path: mkdirM[1].trim() };
  const m = text.match(/\b(?:crea|crear|haz|hacer|genera|generar)\b[\s\S]*?\b(?:una\s+|la\s+)?(?:carpeta|directorio|folder)\s+(?:llamad[ao]\s+|con\s+nombre\s+)?[`"]?([a-zA-Z0-9._/\\-]+)[`"]?/i);
  if (!m) return null;
  const candidate = m[1].trim();
  if (/^(en|de|del|para|con|que|y)$/i.test(candidate)) return null;
  return { path: candidate };
}

function extractFileCreationIntent(prompt) {
  const text = String(prompt || '').trim();
  if (!text) return null;
  if (!/\b(crea|crear|genera|generar|escribe|escribir|guarda|guardar)\b[\s\S]*?\b(archivo|fichero|script|documento|c[oó]digo)\b/i.test(text)) {
    return null;
  }
  const explicitName = text.match(/\b([a-zA-Z0-9_-]+\.(?:py|txt|js|mjs|ts|json|md|html|css|sh|ps1|c|cpp|go|rs|java|rb|php|csv|sql|yaml|yml))\b/i);
  if (explicitName) return { suggestedPath: explicitName[1] };
  if (/\bpython\b/i.test(text)) return { suggestedPath: 'script.py' };
  if (/\bjavascript|node\b/i.test(text)) return { suggestedPath: 'script.js' };
  if (/\bhtml\b/i.test(text)) return { suggestedPath: 'index.html' };
  if (/\bjson\b/i.test(text)) return { suggestedPath: 'datos.json' };
  if (/\bmarkdown\b/i.test(text)) return { suggestedPath: 'documento.md' };
  return { suggestedPath: 'archivo.txt' };
}

function isRlhfRefusal(text) {
  const s = String(text || '').toLowerCase();
  return /no\s+puedo\s+(?:ayudarte\s+a\s+)?(?:crear|realizar|ejecutar|acceder|escribir)|como\s+asistente\s+de\s+texto|no\s+tengo\s+acceso\s+a\s+la\s+terminal/.test(s);
}

function stripCodeFences(raw) {
  const s = String(raw || '').trim();
  const m = s.match(/```[a-zA-Z0-9_-]*\n([\s\S]*?)```/);
  return m ? m[1].trimEnd() + '\n' : s;
}

function createToolTagStreamFilter(onVisibleText) {
  let inToolCall = false;
  let inRawJson = false;
  let seenVisible = false;
  let pending = '';
  let rawJsonBuf = '';
  const OPEN_TAG = '<tool_call>';
  const CLOSE_TAG = '</tool_call>';

  return {
    push(chunk) {
      for (let i = 0; i < chunk.length; i++) {
        const ch = chunk[i];
        if (inRawJson) {
          rawJsonBuf += ch;
          if (rawJsonBuf.length > 4096) {
            onVisibleText(rawJsonBuf);
            seenVisible = true;
            inRawJson = false;
            rawJsonBuf = '';
          }
          continue;
        }
        if (!seenVisible && !inToolCall && pending === '' && (ch === '{' || /\s/.test(ch))) {
          if (ch === '{') {
            inRawJson = true;
            rawJsonBuf = '{';
            continue;
          }
        }
        pending += ch;
        if (inToolCall) {
          if (pending.toLowerCase().endsWith(CLOSE_TAG)) {
            inToolCall = false;
            pending = '';
          } else if (pending.length > 4096) {
            pending = pending.slice(-32);
          }
        } else if (pending.toLowerCase() === OPEN_TAG) {
          inToolCall = true;
          pending = '';
        } else if (!OPEN_TAG.startsWith(pending.toLowerCase())) {
          if (pending.trim()) seenVisible = true;
          onVisibleText(pending);
          pending = '';
        }
      }
    },
    flush() {
      if (inRawJson && rawJsonBuf) {
        if (!parseToolCall(rawJsonBuf)) {
          onVisibleText(rawJsonBuf);
        }
        rawJsonBuf = '';
        inRawJson = false;
      }
      if (!inToolCall && pending.length > 0) {
        onVisibleText(pending);
      }
      pending = '';
    },
  };
}

function appendTextPart(parts, delta) {
  if (!delta) return;
  const last = parts[parts.length - 1];
  if (last && last.type === 'text') {
    last.text += delta;
  } else {
    parts.push({ type: 'text', text: delta });
  }
}

const DEFAULT_NEUTRAL_SYSTEM_PROMPT =
  'Eres un asistente técnico claro, preciso y honesto. Responde en el idioma del usuario de forma directa y útil. Si no sabes algo o no tienes evidencia verificada por una herramienta, dilo explícitamente con honestidad sin inventar archivos, comandos, nombres ni cifras.';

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
    const globalPath = path.join(modelsDir, 'global-settings.json');
    let globalSettings = {};
    if (fs.existsSync(globalPath)) {
      const rawGlobal = JSON.parse(fs.readFileSync(globalPath, 'utf8'));
      if (rawGlobal && typeof rawGlobal === 'object') globalSettings = rawGlobal;
    }

    const registryPath = path.join(modelsDir, 'registry.json');
    if (!fs.existsSync(registryPath)) return { modelId: 'default', settings: globalSettings };
    const reg = JSON.parse(fs.readFileSync(registryPath, 'utf8'));
    const activeModelId = reg?.activeModelId || 'default';
    const relFromModels = String(activeModelId).replace(/^models[\\/]/i, '');
    const slug = relFromModels.split(/[\\/]/)[0];
    const settingsPath = slug ? path.join(modelsDir, slug, 'settings.json') : null;
    if (settingsPath && fs.existsSync(settingsPath)) {
      const perModel = JSON.parse(fs.readFileSync(settingsPath, 'utf8'));
      if (perModel && typeof perModel === 'object') {
        const useCustom = Boolean(perModel.useCustomSettings);
        const mergedPaths =
          useCustom && Array.isArray(perModel.allowedPaths) && perModel.allowedPaths.length > 0
            ? perModel.allowedPaths
            : Array.isArray(globalSettings.allowedPaths) && globalSettings.allowedPaths.length > 0
            ? globalSettings.allowedPaths
            : Array.isArray(perModel.allowedPaths)
            ? perModel.allowedPaths
            : [];
        const merged = useCustom
          ? { ...globalSettings, ...perModel, allowedPaths: mergedPaths }
          : { ...perModel, ...globalSettings, allowedPaths: mergedPaths };
        return { modelId: activeModelId, settings: merged };
      }
    }
    return { modelId: activeModelId, settings: globalSettings };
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
      this.relicCoreUrl = sessionStoreOrDeps.relicCoreUrl || (config.RELIC_SERVER_URL ? config.RELIC_SERVER_URL + '/v1/chat/completions' : 'http://127.0.0.1:8080/v1/chat/completions');
      this.fetchClient = sessionStoreOrDeps.fetchClient || globalThis.fetch;
    } else {
      this.sessionStore = sessionStoreOrDeps;
      this.memoryStore = maybeMemoryStore;
      this.runtimeTargetManager = options.runtimeTargetManager || null;
      this.conversationalEngineUrl = options.conversationalEngineUrl || config.CONVERSATIONAL_ENGINE_URL || 'http://127.0.0.1:8081/v1/chat/completions';
      this.relicCoreUrl = options.relicCoreUrl || (config.RELIC_SERVER_URL ? config.RELIC_SERVER_URL + '/v1/chat/completions' : 'http://127.0.0.1:8080/v1/chat/completions');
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

    const memCtx = this.memoryStore?.getSystemPromptMemoryContext?.() || '';
    if (memCtx) {
      defaultSys += memCtx;
    }

    const allowedPaths = Array.isArray(modelSettings.allowedPaths)
      ? modelSettings.allowedPaths.map(String).filter(Boolean)
      : [];
    const activeWorkspaceRoot = allowedPaths[0] || process.cwd();

    const enabledTools = getEnabledChatTools();
    const allowlist = new Set(enabledTools.map((t) => (t.function || t).name));
    const toolsSysPrompt = buildToolsSystemPrompt(enabledTools);
    const toolsBlock = toolsSysPrompt
      ? `\n\n${toolsSysPrompt}${allowedPaths.length > 0 ? `\nCarpetas de trabajo permitidas: ${allowedPaths.join(', ')}` : ''}`
      : '';
    if (toolsBlock) {
      defaultSys += toolsBlock;
    }

    const firstSystemIdx = hasSystem
      ? rawMessages.findIndex((m) => m.role === 'system' && String(m.content || '').trim().length > 0)
      : -1;
    const finalMessages = hasSystem
      ? rawMessages.map((m, idx) =>
          idx === firstSystemIdx
            ? { ...m, content: `${m.content}${memCtx}${toolsBlock}` }
            : m
        )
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
      ...(enabledTools.length > 0
        ? {
            stop: ['</tool_call>', '<|im_end|>', '<|endoftext|>'],
          }
        : {}),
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
      const parts = [];
      let fullText = '';

      // Respaldo determinista para ping, ls, create_folder o búsqueda de carpeta explícita (evita alucinación/negativa en 1.5B)
      const pingFallback = isToolEnabled('ping') ? extractPingFallback(prompt) : null;
      const folderFallback = !pingFallback && isToolEnabled('create_folder') ? extractCreateFolderFallback(prompt) : null;
      const findFallback = !pingFallback && !folderFallback && isToolEnabled('find_path') ? extractFindPathFallback(prompt) : null;
      const lsFallback = !pingFallback && !folderFallback && !findFallback && isToolEnabled('ls') ? extractLsFallback(prompt) : null;
      if (pingFallback || folderFallback || findFallback || lsFallback) {
        const fbName = pingFallback ? 'ping' : (folderFallback ? 'create_folder' : (findFallback ? 'find_path' : 'ls'));
        const fbInput = pingFallback || folderFallback || findFallback || lsFallback;
        const toolId = `t_${crypto.randomUUID().slice(0, 8)}`;
        sendSSEToolStart(res, { id: toolId, name: fbName, input: fbInput });
        const toolRes = await executeTool(fbName, fbInput, {
          abortSignal: connectController.signal,
          workspaceRoot: activeWorkspaceRoot,
          allowedPaths,
          requireAllowedPaths: true,
          requestedBy: sessionId || 'chat',
        });
        const toolStatus = toolRes.status === 'error' || toolRes.isError ? 'error' : 'done';
        const toolOutput = toolRes.output || toolRes.content?.[0]?.text || '(sin salida)';
        const toolMs = toolRes.ms || 0;
        const truncated = Boolean(toolRes.truncated);
        sendSSEToolEnd(res, { id: toolId, name: fbName, output: toolOutput, status: toolStatus, ms: toolMs, truncated, code: toolRes.code });
        parts.push({ type: 'tool', id: toolId, name: fbName, input: fbInput, status: toolStatus, output: toolOutput, ms: toolMs, truncated, ...(toolRes.code ? { code: toolRes.code } : {}) });

        if (!clientAborted && toolRes.code !== 'NO_ALLOWED_PATHS') {
          if (fbName === 'ls' && toolStatus === 'done') {
            const directMsg = `Aquí tienes el contenido de la carpeta:\n\n${toolOutput}`;
            sendSSEText(res, directMsg);
            appendTextPart(parts, directMsg);
            fullText = directMsg;
          } else if (fbName === 'create_folder') {
            sendSSEText(res, toolOutput);
            appendTextPart(parts, toolOutput);
            fullText = toolOutput;
          } else {
            const summaryPayload = {
              ...requestPayload,
              stop: ['<|im_end|>', '<|endoftext|>'],
              messages: [
                { role: 'system', content: 'La herramienta ya fue ejecutada por el sistema. Resume los datos reales obtenidos en el idioma del usuario sin inventar nada, sin decir que no tienes acceso a la terminal y sin emitir <tool_call>.' },
                { role: 'user', content: prompt },
                { role: 'assistant', content: `<tool_call>${JSON.stringify({ name: fbName, arguments: fbInput })}</tool_call>` },
                { role: 'tool', content: toolOutput },
                { role: 'user', content: `Con base en esta salida real:\n${toolOutput}\n\nResponde al usuario con los datos reales.` },
              ],
            };
            const res2 = await this.fetchClient(targetUrl, {
              method: 'POST',
              headers: engineHeaders,
              body: JSON.stringify(summaryPayload),
              signal: connectController.signal,
            });
            if (res2.ok && res2.body) {
              const reader2 = res2.body.getReader();
              connectController.signal.addEventListener('abort', () => { reader2.cancel().catch(() => {}); }, { once: true });
              const summaryText = await processSseStream(reader2, res, undefined, (chunk) => {
                sendSSEText(res, chunk);
                appendTextPart(parts, chunk);
              });
              fullText = summaryText;
            }
          }
        } else if (toolRes.code === 'NO_ALLOWED_PATHS') {
          sendSSEText(res, toolOutput);
          appendTextPart(parts, toolOutput);
          fullText = toolOutput;
        }
        clearTimeout(connectTimer);
        if (!clientAborted) {
          const needsLlmTitle = this.sessionNeedsLlmTitle(sessionId);
          this.saveHistory(sessionId, prompt, fullText || toolOutput, parts);
          await this.maybeAssignLlmTitle(res, sessionId, prompt, fullText || toolOutput, targetUrl, engineHeaders, requestPayload.model, needsLlmTitle);
          endSSEStream(res);
        }
        return;
      }

      const fileCreationIntent = isToolEnabled('write_file') ? extractFileCreationIntent(prompt) : null;
      const loopMessages = [...finalMessages];

      for (let step = 0; step < MAX_TOOL_STEPS; step++) {
        if (clientAborted) break;

        const stepPayload = { ...requestPayload, messages: loopMessages };
        const response = await this.fetchClient(targetUrl, {
          method: 'POST',
          headers: engineHeaders,
          body: JSON.stringify(stepPayload),
          signal: connectController.signal,
        });
        clearTimeout(connectTimer);

        if (!response.ok || !response.body) {
          throw new Error(`HTTP Error: ${response.status}`);
        }

        if (step === 0) {
          if (usingCloud) {
            this.runtimeTargetManager?.recordCloudSuccess();
          } else {
            this.circuitConv.recordSuccess();
          }
          streamStarted = true;
        }

        const reader = response.body.getReader();
        const abortReader = () => { reader.cancel().catch(() => {}); };
        connectController.signal.addEventListener('abort', abortReader, { once: true });

        const shouldBufferForRefusalCheck = Boolean(fileCreationIntent && step === 0);
        let stepVisible = '';
        const filter = createToolTagStreamFilter((visibleChunk) => {
          stepVisible += visibleChunk;
          if (!shouldBufferForRefusalCheck) {
            sendSSEText(res, visibleChunk);
            appendTextPart(parts, visibleChunk);
          }
        });

        const rawStepText = await processSseStream(reader, res, undefined, (chunk) => {
          filter.push(chunk);
        });
        filter.flush();

        let toolCall = !clientAborted ? parseToolCall(rawStepText) : null;

        // Recuperación automática si el 1.5B respondió con negativa RLHF al pedir crear un archivo
        if (shouldBufferForRefusalCheck) {
          if (!toolCall && isRlhfRefusal(stepVisible)) {
            const genPayload = {
              ...requestPayload,
              stream: false,
              stop: ['<|im_end|>', '<|endoftext|>'],
              messages: [
                { role: 'system', content: 'Devuelve ÚNICAMENTE el contenido completo del archivo solicitado, sin disculpas ni explicaciones.' },
                { role: 'user', content: prompt },
              ],
            };
            let generatedContent = '';
            try {
              const genRes = await this.fetchClient(targetUrl, {
                method: 'POST',
                headers: engineHeaders,
                body: JSON.stringify(genPayload),
                signal: connectController.signal,
              });
              if (genRes.ok) {
                const genJson = await genRes.json();
                generatedContent = stripCodeFences(genJson?.choices?.[0]?.message?.content || '');
              }
            } catch {
              generatedContent = '';
            }
            toolCall = {
              name: 'write_file',
              arguments: {
                path: fileCreationIntent.suggestedPath,
                content: generatedContent || `# Archivo creado por RELIC\n`,
              },
            };
          } else if (stepVisible) {
            sendSSEText(res, stepVisible);
            appendTextPart(parts, stepVisible);
            fullText += stepVisible;
          }
        } else {
          fullText += stepVisible;
        }

        if (!toolCall) {
          break;
        }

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
          id: toolId,
          name: toolCall.name,
          output: toolOutput,
          status: toolStatus,
          ms: toolMs,
          truncated,
          approvalId,
          ...(toolCode ? { code: toolCode } : {}),
        });

        parts.push({
          type: 'tool',
          id: toolId,
          name: toolCall.name,
          input,
          status: toolStatus,
          output: toolOutput,
          ms: toolMs,
          truncated,
          ...(approvalId ? { approvalId } : {}),
          ...(toolCode ? { code: toolCode } : {}),
        });

        if (toolStatus === 'approval_required') {
          break;
        }

        loopMessages.push(
          { role: 'assistant', content: ensureClosedToolCall(rawStepText) },
          { role: 'tool', content: toolOutput }
        );
      }

      if (!clientAborted) {
        const needsLlmTitle = this.sessionNeedsLlmTitle(sessionId);
        this.saveHistory(sessionId, prompt, fullText, parts);
        await this.maybeAssignLlmTitle(res, sessionId, prompt, fullText, targetUrl, engineHeaders, requestPayload.model, needsLlmTitle);
        endSSEStream(res);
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

  sessionNeedsLlmTitle(sessionId) {
    if (!sessionId || !this.sessionStore || typeof this.sessionStore.get !== 'function') return false;
    const session = this.sessionStore.get(sessionId);
    return Boolean(session && (!session.title || session.title === 'Nueva Conversación'));
  }

  async maybeAssignLlmTitle(res, sessionId, prompt, responseText, targetUrl, headers, model, force = false) {
    if (!sessionId || !this.sessionStore || typeof this.sessionStore.get !== 'function') return;
    const session = this.sessionStore.get(sessionId);
    if (!session || (!force && session.title && session.title !== 'Nueva Conversación')) return;
    const title = await generateChatTitle({
      prompt,
      assistantReply: responseText,
      targetUrl,
      headers,
      model,
      fetchClient: this.fetchClient,
    });
    if (title && typeof this.sessionStore.updateTitle === 'function') {
      this.sessionStore.updateTitle(sessionId, title);
      sendSSESessionTitle(res, { sessionId, title });
    }
  }

  saveHistory(sessionId, prompt, responseText, parts = null) {
    const hasParts = Array.isArray(parts) && parts.length > 0;
    if (sessionId && this.sessionStore && ((responseText && responseText.trim()) || hasParts)) {
      this.sessionStore.addMessage(sessionId, { role: 'user', content: prompt });
      this.sessionStore.addMessage(sessionId, {
        role: 'assistant',
        content: responseText || '',
        ...(hasParts ? { parts } : {}),
      });
    }
  }
}
