// Simple Domain — Deterministic Fallback & RLHF Recovery for ToolLoopRunner

import crypto from 'node:crypto';
import { createSseEventEmitter } from './SseEventEmitter.mjs';
import { processSseStream } from '../../controllers/conversationalDispatcher.mjs';
import { tokenUsageTracker } from '../tokenUsageTracker.mjs';
import { executeTool, isToolEnabled } from '../../tools/index.mjs';
import {
  extractPingFallback,
  extractFindPathFallback,
  extractLsFallback,
  extractCreateFolderFallback,
  stripCodeFences,
  appendTextPart,
} from './toolCallHelpers.mjs';

export async function handleDeterministicFallback({
  res, prompt, sessionId, targetUrl, engineHeaders, requestPayload, activeModelId,
  userId, userRole = 'user', authHeader, allowedPaths, activeWorkspaceRoot, connectController, connectTimer,
  clientAbortedRef, startTimeMs, mcpClient, memoryStore, fetchClient, intentRouter, emitter = null,
}) {
  const sse = emitter || createSseEventEmitter(res);
  const pingFallback = isToolEnabled('ping') ? extractPingFallback(prompt) : null;
  const folderFallback = !pingFallback && isToolEnabled('create_folder') ? extractCreateFolderFallback(prompt) : null;
  const findFallback = !pingFallback && !folderFallback && isToolEnabled('find_path') ? extractFindPathFallback(prompt) : null;
  const lsFallback = !pingFallback && !folderFallback && !findFallback && isToolEnabled('ls') ? extractLsFallback(prompt) : null;
  if (!pingFallback && !folderFallback && !findFallback && !lsFallback) return false;

  const fbName = pingFallback ? 'ping' : (folderFallback ? 'create_folder' : (findFallback ? 'find_path' : 'ls'));
  const fbInput = pingFallback || folderFallback || findFallback || lsFallback;
  const toolId = `t_${crypto.randomUUID().slice(0, 8)}`;
  const parts = [];
  let fullText = '';

  sse.state('executing_tool', { tool: fbName });
  sse.toolStart({ id: toolId, name: fbName, input: fbInput });
  const toolRes = await executeTool(fbName, fbInput, {
    abortSignal: connectController.signal,
    workspaceRoot: activeWorkspaceRoot,
    allowedPaths,
    requireAllowedPaths: true,
    requestedBy: sessionId || 'chat',
    userRole,
    mcpClient,
    relicMemoryStore: memoryStore,
  });
  const toolStatus = toolRes.status === 'error' || toolRes.isError ? 'error' : 'done';
  const toolOutput = toolRes.output || toolRes.content?.[0]?.text || '(sin salida)';
  const toolMs = toolRes.ms || 0;
  const truncated = Boolean(toolRes.truncated);
  sse.toolEnd({ id: toolId, name: fbName, output: toolOutput, status: toolStatus, ms: toolMs, truncated, code: toolRes.code });
  parts.push({ type: 'tool', id: toolId, name: fbName, input: fbInput, status: toolStatus, output: toolOutput, ms: toolMs, truncated, ...(toolRes.code ? { code: toolRes.code } : {}) });

  if (!clientAbortedRef.value && toolRes.code !== 'NO_ALLOWED_PATHS') {
    if (fbName === 'ls' && toolStatus === 'done') {
      const directMsg = `Aquí tienes el contenido de la carpeta:\n\n${toolOutput}`;
      sse.text(directMsg);
      appendTextPart(parts, directMsg);
      fullText = directMsg;
    } else if (fbName === 'create_folder') {
      sse.text(toolOutput);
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
      sse.state('generating');
      clearTimeout(connectTimer);
      const summaryTimeoutMs = Number(process.env.ENGINE_TIMEOUT_MS || 180000);
      const summaryTimer = setTimeout(() => {
        connectController.abort(new Error('ENGINE_CONNECT_TIMEOUT'));
      }, Number.isFinite(summaryTimeoutMs) && summaryTimeoutMs > 0 ? summaryTimeoutMs : 180000);
      summaryTimer.unref?.();
      let res2;
      try {
        res2 = await fetchClient(targetUrl, {
          method: 'POST',
          headers: engineHeaders,
          body: JSON.stringify(summaryPayload),
          signal: connectController.signal,
        });
      } finally {
        clearTimeout(summaryTimer);
      }
      if (res2.ok && res2.body) {
        const reader2 = res2.body.getReader();
        const onAbortReader2 = () => { reader2.cancel().catch(() => {}); };
        connectController.signal.addEventListener('abort', onAbortReader2, { once: true });
        let summaryText = '';
        try {
          summaryText = await processSseStream(reader2, res, undefined, (chunk) => {
            sse.text(chunk);
            appendTextPart(parts, chunk);
          }, null, { emitter: sse });
        } finally {
          connectController.signal.removeEventListener('abort', onAbortReader2);
        }
        fullText = summaryText;
        tokenUsageTracker.recordInference({
          modelId: activeModelId || requestPayload.model,
          promptTokens: Math.max(1, Math.round((prompt.length + String(toolOutput || '').length) / 3.8)),
          completionTokens: Math.max(1, Math.round((summaryText || '').length / 3.8)),
          durationMs: Date.now() - startTimeMs,
          userId,
          authHeader,
        });
      }
    }
  } else if (toolRes.code === 'NO_ALLOWED_PATHS') {
    sse.text(toolOutput);
    appendTextPart(parts, toolOutput);
    fullText = toolOutput;
  }

  clearTimeout(connectTimer);
  if (!clientAbortedRef.value) {
    const needsLlmTitle = intentRouter.sessionNeedsLlmTitle(sessionId, userId);
    intentRouter.saveHistory(sessionId, prompt, fullText || toolOutput, parts, userId);
    sse.state('done');
    sse.done();
    void Promise.resolve(
      intentRouter.maybeAssignLlmTitle(
        res, sessionId, prompt, fullText || toolOutput, targetUrl, engineHeaders, requestPayload.model,
        needsLlmTitle, { userId, authHeader }, sse
      )
    ).catch((err) => {
      console.warn('[DeterministicFallback] async title assignment failed:', err?.message || err);
    });
  }
  return true;
}

export async function recoverFromRlhfRefusal({ fetchClient, prompt, requestPayload, targetUrl, engineHeaders, connectController, suggestedPath }) {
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
    const genRes = await fetchClient(targetUrl, {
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
  return {
    name: 'write_file',
    arguments: { path: suggestedPath, content: generatedContent || '# Archivo creado por RELIC\n' },
  };
}
