// Simple Domain — Helpers de Parsing y Filtrado de Tool Calls para SLM

import { CartridgeService } from '../cartridges/cartridgeService.mjs';
import { getEnabledChatTools } from '../../tools/index.mjs';
import { config } from '../../config.mjs';
import { buildEnvironmentGrounding, buildDynamicTurnContext } from './environmentGrounding.mjs';

const DEFAULT_NEUTRAL_SYSTEM_PROMPT =
  'You are a clear, precise, and honest technical assistant. Answer directly and usefully. If you do not know something or lack tool-verified evidence, say so explicitly. Never invent files, commands, names, or numbers. Always reply to the user in Spanish.';
const RELIC_AGENT_SYSTEM_PROMPT =
  'You are a helpful, precise technical assistant. Answer clearly and directly. Always reply to the user in Spanish.';

const SECURITY_POLICY = '\n\nSECURITY POLICY: You may help with defensive security, hardening, auditing and authorized lab testing. Refuse requests to build denial-of-service tooling, malware, credential theft, or attacks against systems without explicit authorization; offer a safe alternative instead.';

const NO_TOOLS_RULE = '\n\nNO TOOL ACCESS (this turn): You have no filesystem, shell, network or execution tools available right now. Never claim to have created files, run commands, scanned ports or verified results. If the task needs execution, give the exact code or steps and state clearly that it was NOT executed. Never invent command output. Always reply in Spanish.';

export const TOOL_PROFILE = Object.freeze({
  CHAT_NO_TOOLS: 'CHAT_NO_TOOLS',
  AGENT_TOOLS: 'AGENT_TOOLS',
});

const TOOL_INTENT_REGEX = /\b(ping|latencia|conectividad|archivo|archivos|fichero|ficheros|carpeta|directorio|folder|path|ruta|\.\/|~\/|[A-Za-z]:\\|ls\b|dir\b|pwd\b|cat\b|grep\b|ripgrep|rg\b|find\b|sed\b|awk\b|curl\b|wget\b|https?:\/\/|www\.|terminal|shell|bash|zsh|powershell|cmd\.exe|comando|workspace|repositorio|repo\b|memoria|recuerda|remember|memory|conector|connector|mcp|navega|browser|web\s*search|busca\s+en\s+(?:la\s+)?web|screenshot|scrape|npm\b|npx\b|pnpm\b|yarn\b|pip\b|git\b|docker\b|kubectl\b)\b/i;
const TOOL_ACTION_REGEX = /\b(ejecuta|ejecutar|corre|correr|run|abre|abrir|open|lee|leer|read|escribe|escribir|write|crea|crear|create|genera|generar|generate|guarda|guardar|save|borra|borrar|delete|mueve|mover|move|copia|copiar|copy|renombra|renombrar|rename|lista|listar|list|muestra|mostrar|show|busca|buscar|search|find|descarga|download|instala|instalar|install|compila|compilar|build|test(?:ea|ear)?|verifica|verificar|check|hazme|haz|make|deploy|diagnostica|diagnostic)\b/i;
const TOOL_TARGET_REGEX = /\b(archivo|archivos|fichero|carpeta|directorio|folder|file|files|proyecto|workspace|repo|repositorio|terminal|shell|comando|command|web|url|p[aá]gina|sitio|internet|memoria|conector|mcp|herramienta|tool|proceso|servidor|log|logs|dependencia|paquete|documento|documentos|docx|xlsx|pdf|script|c[oó]digo)\b/i;
const PURE_CODE_REQUEST_REGEX = /\b(explica|expl[ií]came|qu[eé]\s+es|c[oó]mo\s+funciona|diferencia\s+entre|ejemplo\s+de|teor[ií]a|concepto|resume|resumen|cu[aá]l\s+es)\b/i;

export function resolveToolProfile({ prompt = '', messages = null, forceProfile = null } = {}) {
  if (forceProfile === TOOL_PROFILE.CHAT_NO_TOOLS || forceProfile === TOOL_PROFILE.AGENT_TOOLS) {
    return forceProfile;
  }
  const hasHistory = Array.isArray(messages) && messages.some((m) => m && (m.role === 'assistant' || m.role === 'tool'));
  const texts = [];
  if (Array.isArray(messages)) {
    // Si ya hay uso de herramientas en la sesión, mantener AGENT_TOOLS de forma estable.
    for (let i = 0; i < messages.length; i++) {
      const m = messages[i];
      if (!m) continue;
      if (m.role === 'tool' || (m.role === 'assistant' && Array.isArray(m.tool_calls) && m.tool_calls.length > 0)) {
        return TOOL_PROFILE.AGENT_TOOLS;
      }
      if (m.role === 'user' && typeof m.content === 'string' && m.content.trim()) {
        texts.push(m.content.trim().slice(0, 1200));
      }
    }
  }
  if (!hasHistory && typeof prompt === 'string' && prompt.trim()) {
    texts.push(prompt.trim());
  }
  // En una conversación activa (con historial previo), mantener el perfil determinado
  // por el historial completo para no alternar prefijos KV a mitad de la sesión.
  const haystack = texts.join('\n').trim();
  if (!haystack) {
    const fallbackPrompt = typeof prompt === 'string' ? prompt.trim() : '';
    if (!fallbackPrompt) return TOOL_PROFILE.CHAT_NO_TOOLS;
    return TOOL_INTENT_REGEX.test(fallbackPrompt) ? TOOL_PROFILE.AGENT_TOOLS : TOOL_PROFILE.CHAT_NO_TOOLS;
  }

  // Señales fuertes directas (rutas/URLs/comandos concretos/ping/memoria/conectores)
  if (TOOL_INTENT_REGEX.test(haystack)) return TOOL_PROFILE.AGENT_TOOLS;

  // Acción + objetivo operativo (archivo/terminal/web/memoria/tool)
  if (TOOL_ACTION_REGEX.test(haystack) && TOOL_TARGET_REGEX.test(haystack)) {
    // Evitar falso positivo de "explica cómo crear..." puramente conceptual
    if (PURE_CODE_REQUEST_REGEX.test(haystack) && !/\b(en\s+mi|en\s+el\s+proyecto|en\s+este\s+repo|en\s+la\s+carpeta|en\s+mi\s+workspace|en\s+mi\s+m[aá]quina|aqui|aqu[ií])\b/i.test(haystack)) {
      return TOOL_PROFILE.CHAT_NO_TOOLS;
    }
    return TOOL_PROFILE.AGENT_TOOLS;
  }

  return TOOL_PROFILE.CHAT_NO_TOOLS;
}

export function buildImmutableSystemPrompt({
  modelSettings = {},
  harnessPack = null,
  activeModelId = '',
  toolProfile = TOOL_PROFILE.AGENT_TOOLS,
  enabledToolsCount = 0,
  enabledToolNames = [],
  allowedPaths = [],
  activeWorkspaceRoot = '',
  userRole = 'user',
  engineUrl = '',
} = {}) {
  const harnessImmutable = harnessPack?.immutableBlock || modelSettings?.harnessPackImmutable || null;
  const prefixParts = [];
  if (harnessImmutable?.systemPrompt) {
    prefixParts.push(String(harnessImmutable.systemPrompt).trim());
  } else {
    const baseDefault = (modelSettings.enableRelicAgent ? RELIC_AGENT_SYSTEM_PROMPT : DEFAULT_NEUTRAL_SYSTEM_PROMPT);
    prefixParts.push(baseDefault);
  }
  if (harnessImmutable?.toolGuidance) {
    prefixParts.push(`## Tool Guidance (Harness Pack)\n${String(harnessImmutable.toolGuidance).trim()}`);
  }
  if (harnessImmutable?.skillsBlock) {
    prefixParts.push(String(harnessImmutable.skillsBlock).trim());
  }

  const toolNames = Array.isArray(enabledToolNames) ? enabledToolNames.filter(Boolean) : [];
  const hasTools = toolProfile === TOOL_PROFILE.AGENT_TOOLS && (Number(enabledToolsCount) > 0 || toolNames.length > 0);
  const modelIdLower = String(activeModelId || '').toLowerCase();
  const isSmallLocalModel = /(^|[^a-z0-9])(0\.5b|1\.5b|3b|7b|small|mini)([^a-z0-9]|$)/i.test(modelIdLower);
  const codeWorkflowGuard = hasTools
    ? '\n\nCODE & FILE WORKFLOW: When asked for a program, script, or file: (1) if file/execution tools are available, write the complete file in the workspace and run quick verification tests before answering; (2) never truncate code or leave incomplete stubs; (3) deliver the complete verified code in a fenced block with language tag so the user can download it, plus a concise summary of what was tested. Always reply in Spanish.'
    : '';
  const smallModelGuard = hasTools
    ? `${isSmallLocalModel ? '\n\nSTRICT RULE (SMALL LOCAL MODEL): ' : '\n\nSTRICT RULE: '}Never simulate terminal output, stdout/stderr, file results, or executions. If you need to read/list/execute something, you MUST call a real tool with <tool_call>. If no tool was called, answer with honest text only and never invent results. Always reply to the user in Spanish.`
    : NO_TOOLS_RULE;
  const minimalToolHint = hasTools
    ? '\n\nTOOLS: Use a tool only for real actions (files/terminal/web/verification). For conceptual questions answer directly. If you call a tool, use this exact format: <tool_call>{"name":"tool_name","arguments":{...}}</tool_call> and never invent tool results. Reply in Spanish.'
    : '';

  const environmentBlock = buildEnvironmentGrounding({
    toolProfile: hasTools ? TOOL_PROFILE.AGENT_TOOLS : TOOL_PROFILE.CHAT_NO_TOOLS,
    engineUrl,
    activeModelId,
  });

  return [prefixParts.filter(Boolean).join('\n\n').trim(), environmentBlock, minimalToolHint.trim()]
    .filter(Boolean)
    .join('\n\n') + SECURITY_POLICY + codeWorkflowGuard + smallModelGuard;
}

const EXECUTION_CLAIM_PATTERNS = [
  /\b(he|ya)\s+(ejecutado|creado|escrito|guardado|escaneado|analizado|verificado|instalado|desplegado|corrido)\b/i,
  /\b(ejecut[eé]|cre[eé]|escrib[ií]|guard[eé]|escane[eé]|verifiqu[eé])\b/i,
  /\b(no\s+se\s+(encontr|hall)[oa]ron?\s+puertos|los\s+puertos\s+abiertos\s+son|puertos\s+abiertos\s*:)/i,
  /\b(salida|resultado)\s+(del|de\s+la)\s+(comando|escaneo|script|ejecuci[oó]n|herramienta)\b/i,
  /\b(comando|script|escaneo)\s+(ejecutado|completado|finalizado)\b/i,
];

/**
 * Detecta afirmaciones de ejecución (comando, archivo, escaneo) que no están
 * respaldadas por ninguna herramienta real en el turno. Evita que un modelo
 * pequeño "invente" resultados.
 */
export function detectUnverifiedExecutionClaim(text, parts = []) {
  const body = String(text || '');
  if (!body.trim()) return false;
  if (Array.isArray(parts) && parts.some((p) => p && p.type === 'tool')) return false;
  return EXECUTION_CLAIM_PATTERNS.some((re) => re.test(body));
}

export async function buildRequestContext({ prompt, payload, activeModelId, modelSettings, memoryStore, allTools, userRole = 'user', harnessPack = null, toolProfile = null }) {
  const rawMessages = Array.isArray(payload.messages) && payload.messages.length > 0
    ? payload.messages
    : [{ role: 'user', content: prompt }];
  const clientSystemMsgs = rawMessages
    .filter((m) => m && m.role === 'system' && String(m.content || '').trim().length > 0)
    .map((m) => String(m.content).trim());
  const nonSystemRawMessages = rawMessages.filter((m) => m && m.role !== 'system');

  const harnessImmutable = harnessPack?.immutableBlock || modelSettings?.harnessPackImmutable || null;
  const harnessMemoryPolicy = harnessPack?.memoryPolicy || modelSettings?.harnessPackMemoryPolicy || null;

  // 2) Herramientas (depende de rol/policy; estable por sesión/config).
  //    Se envían UNA sola vez como schema OpenAI nativo (`tools`); no se duplica lista textual.
  const allowedPaths = Array.isArray(modelSettings.allowedPaths)
    ? modelSettings.allowedPaths.map(String).filter(Boolean)
    : [];
  const activeWorkspaceRoot = allowedPaths[0] || process.cwd();
  let enabledTools = getEnabledChatTools(allTools, { userRole });
  if (enabledTools.length === 0) {
    const fallback = getEnabledChatTools(null, { userRole });
    if (fallback.length > 0) {
      console.warn('[Chat] enabledTools vacío; usando fallback LOCAL_TOOLS para evitar tool-schema drop');
      enabledTools = fallback;
    }
  }

  // Gating condicional de herramientas MCP: 2 perfiles estables para preservar Radix KV.
  const resolvedToolProfile = resolveToolProfile({
    prompt,
    messages: rawMessages,
    forceProfile: toolProfile,
  });
  if (resolvedToolProfile === TOOL_PROFILE.CHAT_NO_TOOLS) {
    enabledTools = [];
  }
  const allowlist = new Set(enabledTools.map((t) => (t.function || t).name));

  // System message 1 (INMUTABLE): prefijo estable para Radix KV.
  const stableSystem = buildImmutableSystemPrompt({
    modelSettings,
    harnessPack,
    activeModelId: activeModelId || payload?.model || '',
    toolProfile: resolvedToolProfile,
    enabledToolsCount: enabledTools.length,
    enabledToolNames: enabledTools.map((t) => (t.function || t).name).filter(Boolean),
    allowedPaths,
    activeWorkspaceRoot,
    userRole,
    engineUrl: config.RELIC_ENGINE_BASE_URL,
  });

  // 3) SUFIJO DINÁMICO (no muta prefijo): contexto de turno, mensajes system del cliente,
  //    cartuchos BM25 por query, memoria, skills de usuario y overrides.
  //    Va en un mensaje user dinámico para no invalidar binding_hash/prefix del sistema inmutable.
  const dynamicParts = [];
  const dynamicTurnCtx = buildDynamicTurnContext({
    allowedPaths,
    activeWorkspaceRoot,
    toolNames: enabledTools.map((t) => (t.function || t).name).filter(Boolean),
    toolProfile: resolvedToolProfile,
    userRole,
  });
  if (dynamicTurnCtx) dynamicParts.push(dynamicTurnCtx);
  if (clientSystemMsgs.length > 0) {
    dynamicParts.push(`## Client system context\n${clientSystemMsgs.join('\n\n')}`);
  }
  if (Array.isArray(modelSettings.cartridges) && modelSettings.cartridges.length > 0) {
    try {
      const cartSvc = new CartridgeService();
      const { combinedRolePrompt, contextBlock } = await cartSvc.buildGlobalContext(modelSettings.cartridges, prompt);
      if (combinedRolePrompt) dynamicParts.push(String(combinedRolePrompt).trim());
      if (contextBlock) dynamicParts.push(`Cartridge context:\n${contextBlock}`);
    } catch {
      // No bloquear inferencia si falla lectura de cartuchos
    }
  }

  const userOverride = typeof modelSettings.userSystemPromptOverride === 'string'
    ? modelSettings.userSystemPromptOverride.trim()
    : (harnessImmutable && typeof modelSettings.systemPrompt === 'string' ? modelSettings.systemPrompt.trim() : (!harnessImmutable && typeof modelSettings.systemPrompt === 'string' ? modelSettings.systemPrompt.trim() : ''));
  if (userOverride) dynamicParts.push(`## User instructions\n${userOverride}`);

  const memCtx = memoryStore?.getSystemPromptMemoryContext?.() || '';
  if (memCtx) {
    const memHeader = harnessMemoryPolicy?.inject_header ? String(harnessMemoryPolicy.inject_header) : '';
    dynamicParts.push(`${memHeader ? `${memHeader}\n` : ''}${memCtx}`.trim());
  }

  const userSkillsBlock = (modelSettings.userSkillsPrompt || modelSettings.skillsPrompt)
    ? String(modelSettings.userSkillsPrompt || modelSettings.skillsPrompt).trim()
    : '';
  if (userSkillsBlock) dynamicParts.push(userSkillsBlock);

  const dynamicSystem = dynamicParts.filter(Boolean).join('\n\n').trim();

  // El mensaje system 0 es estrictamente el prefijo inmutable (sin concatenar system del cliente).
  const baseMessages = [{ role: 'system', content: stableSystem }, ...nonSystemRawMessages];

  // Dynamic context goes as a separate user message (not system) so the C parser keeps
  // the stable system_prompt/binding_hash unchanged. Placed right before the last user turn.
  let finalMessages = baseMessages;
  if (dynamicSystem) {
    const lastUserIdx = (() => {
      for (let i = baseMessages.length - 1; i >= 0; i--) {
        if (baseMessages[i]?.role === 'user') return i;
      }
      return -1;
    })();
    const dynMsg = { role: 'user', content: `[Contexto dinámico de sesión]\n${dynamicSystem}` };
    if (lastUserIdx >= 0) {
      finalMessages = [...baseMessages.slice(0, lastUserIdx), dynMsg, ...baseMessages.slice(lastUserIdx)];
    } else {
      finalMessages = [...baseMessages, dynMsg];
    }
  }

  // Guardrail: bound prompt to model context to avoid KV-RESET (max_seq_len=2048 on current .relic packs).
  const contextWindowTokens = Math.max(512, Number(modelSettings?.contextWindowTokens || payload?.contextWindowTokens || 2048));
  const requestedMaxTokens = payload.max_tokens !== undefined
    ? Number(payload.max_tokens)
    : (modelSettings.maxTokens !== undefined ? Number(modelSettings.maxTokens) : 2048);
  // Prevent KV overflow/reset on 2048-token .relic packs: reserve prompt room.
  const maxGenCap = contextWindowTokens <= 2048 ? 512 : 1024;
  const safeMaxTokens = Math.max(64, Math.min(requestedMaxTokens || 512, Math.floor(contextWindowTokens * 0.5), maxGenCap));
  const promptBudgetTokens = Math.max(256, contextWindowTokens - safeMaxTokens - 64);
  const estimateTokens = (msgs) => msgs.reduce((acc, m) => {
    const c = typeof m?.content === 'string' ? m.content : JSON.stringify(m?.content || '');
    const t = Array.isArray(m?.tool_calls) ? JSON.stringify(m.tool_calls) : '';
    return acc + Math.ceil((c.length + t.length) / 4) + 4;
  }, 0);
  if (estimateTokens(finalMessages) > promptBudgetTokens) {
    const systemMsgs = finalMessages.filter((m) => m?.role === 'system');
    const nonSystem = finalMessages.filter((m) => m?.role !== 'system');
    // keep last user + its immediate preceding dynamic context if present
    let lastUserIdx = -1;
    for (let i = nonSystem.length - 1; i >= 0; i--) { if (nonSystem[i]?.role === 'user') { lastUserIdx = i; break; } }
    const tail = [];
    if (lastUserIdx >= 0) {
      const prev = nonSystem[lastUserIdx - 1];
      if (prev && prev.role === 'user' && typeof prev.content === 'string' && prev.content.startsWith('[Contexto dinámico de sesión]')) {
        tail.push(prev);
      }
      tail.push(nonSystem[lastUserIdx]);
    } else if (nonSystem.length > 0) {
      tail.push(nonSystem[nonSystem.length - 1]);
    }
    // add recent history (oldest->newest) that fits, excluding tail messages
    const tailSet = new Set(tail);
    const history = nonSystem.filter((m) => !tailSet.has(m));
    let kept = [...systemMsgs, ...tail];
    // try to include as much recent history as fits
    const keptHistory = [];
    for (let i = history.length - 1; i >= 0; i--) {
      const candidate = [ ...systemMsgs, history[i], ...keptHistory, ...tail ];
      if (estimateTokens(candidate) <= promptBudgetTokens) keptHistory.unshift(history[i]);
      else break;
    }
    // avoid orphan tool message at start of kept history
    while (keptHistory.length > 0 && keptHistory[0]?.role === 'tool') keptHistory.shift();
    kept = [...systemMsgs, ...keptHistory, ...tail];
    if (estimateTokens(kept) > promptBudgetTokens) {
      // last resort: keep system + last user only
      const lastOnly = tail.filter((m) => !(typeof m.content === 'string' && m.content.startsWith('[Contexto dinámico de sesión]')));
      kept = [...systemMsgs, ...lastOnly.slice(-1)];
    }
    finalMessages = kept;
  }

  const requestPayload = {
    model: payload.model || activeModelId || 'relic_core',
    messages: finalMessages,
    cartridge: payload.cartridge || 'auto',
    stream: true,
    temperature: payload.temperature !== undefined
      ? payload.temperature
      : (modelSettings.temperature !== undefined ? Number(modelSettings.temperature) : 0.3),
    max_tokens: safeMaxTokens,
    ...(enabledTools.length > 0 ? { stop: ['</tool_call>', '<|im_end|>', '<|endoftext|>'] } : {}),
    ...(enabledTools.length > 0 ? { tools: enabledTools, tool_choice: 'auto' } : {}),
  };

  return { allowedPaths, activeWorkspaceRoot, allowlist, finalMessages, requestPayload, enabledTools };
}


export function buildPrefixWarmupRequest({
  modelSettings = {},
  harnessPack = null,
  activeModelId = '',
  toolProfile = TOOL_PROFILE.CHAT_NO_TOOLS,
  allTools = null,
  userRole = 'user',
} = {}) {
  // Warmup del prefijo inmutable: mismo system estable + tool schemas que producción para el perfil dado.
  let enabledTools = [];
  if (toolProfile === TOOL_PROFILE.AGENT_TOOLS) {
    enabledTools = getEnabledChatTools(allTools, { userRole });
    if (enabledTools.length === 0) {
      const fallback = getEnabledChatTools(null, { userRole });
      if (fallback.length > 0) enabledTools = fallback;
    }
  }
  const allowedPaths = Array.isArray(modelSettings.allowedPaths)
    ? modelSettings.allowedPaths.map(String).filter(Boolean)
    : [];
  const stableSystem = buildImmutableSystemPrompt({
    modelSettings,
    harnessPack,
    activeModelId: activeModelId || 'relic_core',
    toolProfile,
    enabledToolsCount: enabledTools.length,
    enabledToolNames: enabledTools.map((t) => (t.function || t).name).filter(Boolean),
    allowedPaths,
    activeWorkspaceRoot: allowedPaths[0] || process.cwd(),
    userRole,
    engineUrl: config.RELIC_ENGINE_BASE_URL,
  });
  return {
    model: activeModelId || 'relic_core',
    messages: [
      { role: 'system', content: stableSystem },
      { role: 'user', content: 'hola' },
    ],
    stream: false,
    temperature: 0,
    max_tokens: 1,
    ...(enabledTools.length > 0 ? { tools: enabledTools, tool_choice: 'auto' } : {}),
  };
}
export function buildToolsSystemPrompt(enabledTools) {
  if (!Array.isArray(enabledTools) || enabledTools.length === 0) return '';
  // Compact hint only (no full tool list / no allowed paths) to keep prompt stable and small.
  // Native OpenAI tool schemas are sent via `tools`.
  return [
    'Tools are optional. Use a tool only when the user request requires a real action (files, terminal, web, verification).',
    'For conceptual/theoretical questions, answer directly in text. Do NOT call tools.',
    'Never repeat a tool call with identical arguments.',
    'If you call a tool, use this exact format:',
    '<tool_call>{"name":"tool_name","arguments":{...}}</tool_call>',
    'Never invent tool results. Reply in Spanish.',
  ].join('\n');
}

export function parseToolCall(text) {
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

export function ensureClosedToolCall(rawText) {
  const str = String(rawText || '');
  if (/<tool_call>/i.test(str) && !/<\/tool_call>/i.test(str)) {
    return `${str}</tool_call>`;
  }
  return str;
}

export function extractPingFallback(prompt) {
  const text = String(prompt || '').trim();
  if (!text) return null;
  if (/^(¿|\?|qu[eé]\s+(es|hace|significa)|expl[ií]came|c[oó]mo\s+funciona|para\s+qu[eé]\s+sirve)/i.test(text)) {
    return null;
  }
  const hasPingVerb = /(?:haz(?:le)?|hace[rs]?|realiza(?:r)?|ejecuta(?:r)?|corre(?:r)?|lanza(?:r)?|manda(?:r)?|usa(?:r)?|run|prueba(?:r)?|test(?:ea)?|checa(?:r)?|verifica(?:r)?)\s+(?:un\s+)?ping\b/i.test(text);
  const hasDirectPingTarget = /\bping\s+(?:a|to|hacia)\s+[a-zA-Z0-9.-]+/i.test(text);
  const hasLatencyOrConn = /\b(?:latencia|conectividad)\s+(?:a|hacia|con|de)\s+[a-zA-Z0-9.-]+/i.test(text);
  const hasPingTest = /\bprueba\s+(?:de\s+)?ping\b/i.test(text);
  if (!hasPingVerb && !hasDirectPingTarget && !hasLatencyOrConn && !hasPingTest) {
    return null;
  }
  const countMatch = text.match(/\b(\d{1,2})\s*(?:veces|paquetes|pings)\b/i);
  const count = countMatch ? Math.max(1, Math.min(5, Number(countMatch[1]))) : 3;
  const hostMatch = text.match(/(?:ping|latencia|conectividad)\s+(?:a|to|hacia|con|de)\s+([a-zA-Z0-9.-]+)/i)
    || text.match(/\ba\s+([a-zA-Z0-9.-]+)/i);
  let host = hostMatch ? hostMatch[1].replace(/[.,;?!]+$/, '') : 'google.com';
  if (!host.includes('.') && host.toLowerCase() !== 'localhost') host = `${host}.com`;
  return { host, count };
}

export function extractFindPathFallback(prompt) {
  const text = String(prompt || '').trim();
  if (!text) return null;
  if (/^(¿|\?|qu[eé]\s+(es|hace|significa)|expl[ií]came|c[oó]mo\s+funciona)/i.test(text)) {
    return null;
  }
  const m = text.match(/\b(?:encuentra|busca|ubica|localiza)\b[\s\S]*?\b(?:la\s+)?(?:carpeta|directorio|folder|archivo)\s+[`"]?([a-zA-Z0-9._-]+)[`"]?/i);
  if (!m) return null;
  return { name: m[1].trim() };
}

export function extractLsFallback(prompt) {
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

export function extractCreateFolderFallback(prompt) {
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

export function extractFileCreationIntent(prompt) {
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

export function isRlhfRefusal(text) {
  const s = String(text || '').toLowerCase();
  return /no\s+puedo\s+(?:ayudarte\s+a\s+)?(?:crear|realizar|ejecutar|acceder|escribir)|como\s+asistente\s+de\s+texto|no\s+tengo\s+acceso\s+a\s+la\s+terminal/.test(s);
}

export function stripCodeFences(raw) {
  const s = String(raw || '').trim();
  const m = s.match(/```[a-zA-Z0-9_-]*\n([\s\S]*?)```/);
  return m ? m[1].trimEnd() + '\n' : s;
}

export function createToolTagStreamFilter(onVisibleText) {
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

export function appendTextPart(parts, delta) {
  if (!delta) return;
  const last = parts[parts.length - 1];
  if (last && last.type === 'text') {
    last.text += delta;
  } else {
    parts.push({ type: 'text', text: delta });
  }
}
