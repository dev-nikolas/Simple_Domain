// Simple Domain — Context Compactor (Límite de mensajes y compactación 70-80% de ventana)

const COMPACTION_PREFIX = '[Resumen de contexto previo]:';
const COMPACTION_TIMEOUT_MS = 6000;
const PRESERVED_RECENT_COUNT = 4;

function extractMessageText(message) {
  if (!message) return '';
  if (typeof message.content === 'string') return message.content;
  if (message.content === undefined || message.content === null) return '';
  return JSON.stringify(message.content);
}

/**
 * Estima tokens totales de una lista de mensajes usando heurística chars / 3.8.
 */
export function estimateMessagesTokens(messages) {
  if (!Array.isArray(messages)) return 0;
  let totalChars = 0;
  for (const msg of messages) {
    totalChars += extractMessageText(msg).length;
  }
  return Math.ceil(totalChars / 3.8);
}

function buildExtractiveSummary(olderMessages) {
  const roleLabel = { user: 'Usuario', assistant: 'Asistente', tool: 'Herramienta', system: 'Previo' };
  const sample = olderMessages.length > 12
    ? [...olderMessages.slice(0, 4), ...olderMessages.slice(-8)]
    : olderMessages;

  const lines = [];
  let totalLen = 0;
  for (const msg of sample) {
    const raw = extractMessageText(msg).replace(COMPACTION_PREFIX, '').replace(/\s+/g, ' ').trim();
    if (!raw) continue;
    const snippet = raw.length > 140 ? `${raw.slice(0, 137)}...` : raw;
    const label = roleLabel[msg.role] || msg.role || 'Msg';
    const entry = `${label}: ${snippet}`;
    if (totalLen + entry.length > 1200) break;
    lines.push(entry);
    totalLen += entry.length;
  }
  return lines.length > 0 ? lines.join(' | ') : `Se resumieron ${olderMessages.length} mensajes previos.`;
}

function formatTranscriptForEngine(olderMessages) {
  const entries = [];
  for (const msg of olderMessages) {
    const content = extractMessageText(msg).replace(/\s+/g, ' ').trim();
    if (!content) continue;
    const clipped = content.length > 500 ? `${content.slice(0, 497)}...` : content;
    entries.push(`[${msg.role || 'user'}]: ${clipped}`);
  }
  const joined = entries.join('\n');
  return joined.length > 6000 ? joined.slice(-6000) : joined;
}

async function summarizeWithEngine({ olderMessages, engineUrl, headers, model, fetchImpl, timeoutMs }) {
  if (!engineUrl || typeof fetchImpl !== 'function') return null;
  const transcript = formatTranscriptForEngine(olderMessages);
  if (!transcript) return null;

  const controller = new AbortController();
  let timer = null;
  try {
    const timeoutPromise = new Promise((_, reject) => {
      timer = setTimeout(() => {
        const err = new Error('COMPACTION_TIMEOUT');
        controller.abort(err);
        reject(err);
      }, timeoutMs);
    });

    const resp = await Promise.race([
      fetchImpl(engineUrl, {
        method: 'POST',
        headers: headers || { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: model || 'relic_core',
          stream: false,
          temperature: 0.2,
          max_tokens: 256,
          messages: [
            {
              role: 'system',
              content: 'Resume de forma concisa y factual los puntos clave, decisiones, archivos y datos relevantes de la conversación previa en español. Responde solo con el resumen.',
            },
            { role: 'user', content: transcript },
          ],
        }),
        signal: controller.signal,
      }),
      timeoutPromise,
    ]);

    if (!resp || !resp.ok) return null;
    const data = await resp.json();
    const raw = String(data?.choices?.[0]?.message?.content || '')
      .replace(/<think>[\s\S]*?<\/think>/gi, '')
      .trim();
    const cleaned = raw.startsWith(COMPACTION_PREFIX)
      ? raw.slice(COMPACTION_PREFIX.length).trim()
      : raw;
    return cleaned || null;
  } catch (err) {
    console.warn('[ContextCompactor] Resumen LLM falló, usando fallback extractivo:', err?.message || err);
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Aplica límite de mensajes no-sistema y compacta historial antiguo si alcanza thresholdRatio.
 */
export async function compactContextIfNeeded({
  messages = [],
  maxMessages = 60,
  contextWindowTokens = 4096,
  thresholdRatio = 0.75,
  promptTokens = null,
  engineUrl = null,
  headers = null,
  model = 'relic_core',
  fetchImpl = globalThis.fetch,
  onCompacting = null,
  timeoutMs = COMPACTION_TIMEOUT_MS,
} = {}) {
  const safeMessages = Array.isArray(messages) ? messages.filter((m) => m && typeof m === 'object') : [];
  const systemMessages = [];
  let nonSystemMessages = [];

  for (const msg of safeMessages) {
    const isPrevSummary = msg.role === 'system' && extractMessageText(msg).trim().startsWith(COMPACTION_PREFIX);
    if (msg.role === 'system' && !isPrevSummary) {
      systemMessages.push(msg);
    } else {
      nonSystemMessages.push(msg);
    }
  }

  const cap = Number.isFinite(Number(maxMessages)) && Number(maxMessages) > 0 ? Math.floor(Number(maxMessages)) : 60;
  if (nonSystemMessages.length > cap) {
    nonSystemMessages = nonSystemMessages.slice(-cap);
  }

  const cappedMessages = [...systemMessages, ...nonSystemMessages];
  const safeWindow = Number.isFinite(Number(contextWindowTokens)) && Number(contextWindowTokens) > 0
    ? Number(contextWindowTokens)
    : 4096;
  const safeThreshold = Number.isFinite(Number(thresholdRatio)) && Number(thresholdRatio) > 0 && Number(thresholdRatio) <= 1
    ? Number(thresholdRatio)
    : 0.75;

  const estimatedTokens = Number.isFinite(Number(promptTokens)) && Number(promptTokens) > 0
    ? Number(promptTokens)
    : estimateMessagesTokens(cappedMessages);
  const ratio = estimatedTokens / safeWindow;

  if (ratio < safeThreshold || nonSystemMessages.length <= PRESERVED_RECENT_COUNT) {
    return { messages: cappedMessages, compacted: false, ratio };
  }

  await onCompacting?.({ ratio, estimatedTokens, contextWindowTokens: safeWindow });

  const olderMessages = nonSystemMessages.slice(0, -PRESERVED_RECENT_COUNT);
  const recentMessages = nonSystemMessages.slice(-PRESERVED_RECENT_COUNT);

  const engineSummary = await summarizeWithEngine({
    olderMessages,
    engineUrl,
    headers,
    model,
    fetchImpl,
    timeoutMs: Number.isFinite(Number(timeoutMs)) && Number(timeoutMs) > 0 ? Number(timeoutMs) : COMPACTION_TIMEOUT_MS,
  });
  const summaryText = engineSummary || buildExtractiveSummary(olderMessages);

  const compactedMessages = [
    ...systemMessages,
    { role: 'system', content: `${COMPACTION_PREFIX} ${summaryText}` },
    ...recentMessages,
  ];

  return { messages: compactedMessages, compacted: true, ratio };
}
