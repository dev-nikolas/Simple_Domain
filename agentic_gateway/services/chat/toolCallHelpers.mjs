// Simple Domain — Helpers de Parsing y Filtrado de Tool Calls para SLM

import { CartridgeService } from '../cartridges/cartridgeService.mjs';
import { getEnabledChatTools } from '../../tools/index.mjs';

const DEFAULT_NEUTRAL_SYSTEM_PROMPT =
  'Eres un asistente técnico claro, preciso y honesto. Responde en el idioma del usuario de forma directa y útil. Si no sabes algo o no tienes evidencia verificada por una herramienta, dilo explícitamente con honestidad sin inventar archivos, comandos, nombres ni cifras.';
const RELIC_AGENT_SYSTEM_PROMPT =
  'Eres RELIC, un motor neuro-simbólico local. Responde en el idioma del usuario de forma clara, precisa y técnica.';

export async function buildRequestContext({ prompt, payload, activeModelId, modelSettings, memoryStore, allTools, userRole = 'user' }) {
  const rawMessages = Array.isArray(payload.messages) && payload.messages.length > 0
    ? payload.messages
    : [{ role: 'user', content: prompt }];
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

  const memCtx = memoryStore?.getSystemPromptMemoryContext?.() || '';
  if (memCtx) defaultSys += memCtx;

  const allowedPaths = Array.isArray(modelSettings.allowedPaths)
    ? modelSettings.allowedPaths.map(String).filter(Boolean)
    : [];
  const activeWorkspaceRoot = allowedPaths[0] || process.cwd();
  const enabledTools = getEnabledChatTools(allTools, { userRole });
  const allowlist = new Set(enabledTools.map((t) => (t.function || t).name));
  const toolsSysPrompt = buildToolsSystemPrompt(enabledTools);
  const toolsBlock = toolsSysPrompt
    ? `\n\n${toolsSysPrompt}${allowedPaths.length > 0 ? `\nCarpetas de trabajo permitidas: ${allowedPaths.join(', ')}` : ''}`
    : '';
  if (toolsBlock) defaultSys += toolsBlock;

  const skillsBlock = modelSettings.skillsPrompt ? String(modelSettings.skillsPrompt).trim() : '';
  const skillsSuffix = skillsBlock ? `\n\n${skillsBlock}` : '';
  if (skillsSuffix) defaultSys += skillsSuffix;

  const firstSystemIdx = hasSystem
    ? rawMessages.findIndex((m) => m.role === 'system' && String(m.content || '').trim().length > 0)
    : -1;
  const finalMessages = hasSystem
    ? rawMessages.map((m, idx) => (idx === firstSystemIdx ? { ...m, content: `${m.content}${memCtx}${toolsBlock}${skillsSuffix}` } : m))
    : [{ role: 'system', content: defaultSys }, ...rawMessages];

  const requestPayload = {
    model: payload.model || activeModelId || 'relic_core',
    messages: finalMessages,
    cartridge: payload.cartridge || 'auto',
    stream: true,
    temperature: payload.temperature !== undefined
      ? payload.temperature
      : (modelSettings.temperature !== undefined ? Number(modelSettings.temperature) : 0.3),
    max_tokens: payload.max_tokens !== undefined
      ? payload.max_tokens
      : (modelSettings.maxTokens !== undefined ? Number(modelSettings.maxTokens) : 512),
    ...(enabledTools.length > 0 ? { stop: ['</tool_call>', '<|im_end|>', '<|endoftext|>'] } : {}),
  };

  return { allowedPaths, activeWorkspaceRoot, allowlist, finalMessages, requestPayload };
}

export function buildToolsSystemPrompt(enabledTools) {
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
