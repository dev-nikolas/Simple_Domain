// Simple Domain — Cloud Chat Streamer (Conecta Cloud Adapters BYOK / Admin al flujo SSE)
import { createSseEventEmitter } from '../chat/SseEventEmitter.mjs';
import { invokeExternalProvider, buildProviderRequest } from './cloudAdapters.mjs';
import { defaultLocalByokStore } from './localByokStore.mjs';
import { tokenUsageTracker } from '../tokenUsageTracker.mjs';
import { isTrustedLoopbackRequest } from '../connection/requestTopologyDetector.mjs';

function extractTextFromJsonResponse(data, provider) {
  if (provider === 'aws_bedrock') {
    const parts = data?.output?.message?.content;
    if (Array.isArray(parts)) return parts.map((p) => p?.text || '').join('');
  }
  const choice = data?.choices?.[0];
  return String(choice?.message?.content ?? choice?.delta?.content ?? data?.text ?? '');
}

async function consumeSseResponse(resp, sse) {
  const reader = resp.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let fullText = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() || '';
    for (const raw of lines) {
      const line = raw.trim();
      if (!line.startsWith('data:')) continue;
      const payload = line.slice(5).trim();
      if (!payload || payload === '[DONE]') continue;
      try {
        const parsed = JSON.parse(payload);
        const delta = parsed?.choices?.[0]?.delta?.content ?? parsed?.choices?.[0]?.message?.content ?? '';
        if (delta) {
          fullText += delta;
          sse.delta(delta);
        }
      } catch (err) {
        console.warn('[CloudChatStreamer] Chunk SSE no JSON:', err?.message || err);
      }
    }
  }
  return fullText;
}

export async function streamCloudChat({
  req,
  res,
  prompt,
  sessionId,
  payload,
  provider,
  credentialId = null,
  userId = null,
  authHeader = null,
  networkMode = 'hybrid',
  cloudAccess = true,
  saveHistory = null,
  fetchImpl = globalThis.fetch,
  localByokStore = defaultLocalByokStore,
  allowLocalByok = false,
}) {
  const started = Date.now();
  const sse = createSseEventEmitter(res);
  sse.init();
  sse.state('queued', { position: 0 });
  sse.state('processing_prompt');
  sse.state('generating');

  const canUseLocalByok = allowLocalByok === true && isTrustedLoopbackRequest(req);
  const hasAuthenticatedCaller = Boolean(authHeader) || Boolean(userId && userId !== 'local_device_user');
  let result;

  if (canUseLocalByok) {
    const resolved = localByokStore.resolveForProvider(provider, credentialId);
    if (!resolved.allowed) {
      sse.error(resolved.error || 'Falta credencial BYOK local.');
      sse.done();
      return { ok: false, status: resolved.status || 424 };
    }
    const spec = buildProviderRequest({ provider, credential: resolved, payload, incomingHeaders: req?.headers || {} });
    const resp = await fetchImpl(spec.url, {
      method: 'POST',
      headers: spec.headers,
      body: spec.body,
      signal: AbortSignal.timeout(spec.timeoutMs),
    });
    result = { ok: resp.ok, status: resp.status, response: resp };
  } else if (!hasAuthenticatedCaller) {
    sse.error('Autenticación requerida para usar credenciales externas.');
    sse.done();
    return { ok: false, status: 401 };
  } else {
    result = await invokeExternalProvider({
      userId,
      provider,
      credentialId,
      networkMode,
      cloudAccess,
      payload: { ...payload, stream: provider !== 'aws_bedrock' },
      incomingHeaders: req?.headers || {},
      fetchImpl,
    });
  }

  if (!result.ok) {
    let errText = result.error || `Proveedor Cloud respondió HTTP ${result.status}`;
    if (result.response && typeof result.response.text === 'function') {
      const bodyTxt = await result.response.text().catch(() => '');
      if (bodyTxt) errText = `${errText}: ${bodyTxt.slice(0, 240)}`;
    }
    sse.error(errText);
    sse.done();
    return { ok: false, status: result.status };
  }

  const resp = result.response;
  const contentType = String(resp.headers?.get?.('content-type') || '').toLowerCase();
  let fullText = '';

  if (contentType.includes('text/event-stream') && resp.body) {
    fullText = await consumeSseResponse(resp, sse);
  } else {
    const json = await resp.json().catch(() => ({}));
    fullText = extractTextFromJsonResponse(json, provider);
    if (fullText) sse.delta(fullText);
  }

  sse.state('done');
  sse.done();

  if (typeof saveHistory === 'function' && fullText) {
    saveHistory(sessionId, prompt, fullText);
  }

  tokenUsageTracker.recordInference({
    modelId: payload?.model || `${provider}:default`,
    promptTokens: Math.max(1, Math.ceil(String(prompt || '').length / 4)),
    completionTokens: Math.max(1, Math.ceil(fullText.length / 4)),
    durationMs: Date.now() - started,
    userId,
    authHeader,
    origin: 'cloud',
    provider,
  });

  return { ok: true, text: fullText };
}
