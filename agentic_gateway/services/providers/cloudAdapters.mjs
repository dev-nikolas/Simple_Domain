// Simple Domain — Cloud Provider Adapters (AWS Bedrock, Azure OpenAI, BYOK)
import { sanitizeOutboundHeaders } from '../auth/gatewayKeyVerifier.mjs';
import { assertCloudCallAllowed } from './cloudGuard.mjs';
import { resolveExternalCredential } from './externalCredentialResolver.mjs';

const DEFAULT_ENDPOINTS = {
  gemini: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
  qwen: 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1/chat/completions',
  openai_compatible: 'https://api.openai.com/v1/chat/completions',
};

export function buildProviderRequest({ provider, credential, payload, incomingHeaders = {} }) {
  const cleanIncoming = sanitizeOutboundHeaders(incomingHeaders);
  delete cleanIncoming.authorization;
  delete cleanIncoming.Authorization;

  const timeoutMs = Math.max(1000, Number(credential?.timeoutMs) || 30000);
  const model = String(payload?.model || '').replace(/^[a-z0-9_]+:/i, '') || 'default';

  if (provider === 'azure_openai') {
    const base = String(credential.endpoint || '').replace(/\/+$/, '');
    const dep = encodeURIComponent(String(credential.deployment || model));
    const url = `${base}/openai/deployments/${dep}/chat/completions?api-version=2024-06-01`;
    return {
      url,
      timeoutMs,
      headers: { ...cleanIncoming, 'Content-Type': 'application/json', 'api-key': credential.secret },
      body: JSON.stringify({ messages: payload?.messages || [], stream: Boolean(payload?.stream), max_tokens: payload?.max_tokens }),
    };
  }

  if (provider === 'aws_bedrock') {
    const region = String(credential.region || 'us-east-1').trim();
    const url = credential.endpoint
      ? String(credential.endpoint).replace(/\/+$/, '')
      : `https://bedrock-runtime.${region}.amazonaws.com/model/${encodeURIComponent(model)}/converse`;
    return {
      url,
      timeoutMs,
      headers: {
        ...cleanIncoming,
        'Content-Type': 'application/json',
        Authorization: `Bearer ${credential.secret}`,
        'X-Amz-Region': region,
      },
      body: JSON.stringify({
        messages: (payload?.messages || []).map((m) => ({
          role: m.role === 'assistant' ? 'assistant' : 'user',
          content: [{ text: String(m.content || '') }],
        })),
      }),
    };
  }

  const url = credential.endpoint
    ? String(credential.endpoint).replace(/\/+$/, '')
    : (DEFAULT_ENDPOINTS[provider] || DEFAULT_ENDPOINTS.openai_compatible);

  return {
    url,
    timeoutMs,
    headers: {
      ...cleanIncoming,
      'Content-Type': 'application/json',
      Authorization: `Bearer ${credential.secret}`,
    },
    body: JSON.stringify({
      model,
      messages: payload?.messages || [],
      stream: Boolean(payload?.stream),
      max_tokens: payload?.max_tokens,
    }),
  };
}

export async function invokeExternalProvider({
  userId,
  provider,
  credentialId = null,
  networkMode = 'hybrid',
  cloudAccess = true,
  payload = {},
  incomingHeaders = {},
  fetchImpl = globalThis.fetch,
}) {
  const guard = assertCloudCallAllowed({ networkMode, cloudAccess });
  if (!guard.allowed) {
    return { ok: false, status: guard.status, code: guard.code, error: guard.error };
  }

  const resolved = await resolveExternalCredential({ userId, provider, credentialId, fetchImpl });
  if (!resolved.allowed) {
    return { ok: false, status: resolved.status || 424, code: resolved.code, error: resolved.error };
  }

  const reqSpec = buildProviderRequest({ provider, credential: resolved, payload, incomingHeaders });
  const res = await fetchImpl(reqSpec.url, {
    method: 'POST',
    headers: reqSpec.headers,
    body: reqSpec.body,
    signal: AbortSignal.timeout(reqSpec.timeoutMs),
  });

  return { ok: res.ok, status: res.status, response: res };
}
