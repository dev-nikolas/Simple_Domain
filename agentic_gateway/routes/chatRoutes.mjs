// Simple Domain — Rutas de Chat, Sesiones, Memoria, Feedback y Documentos

import fs from 'node:fs/promises';
import { sendError, sendJson, setCorsHeaders } from '../views/jsonView.mjs';
import { verifyAndResolveDocument } from '../tools/index.mjs';
import { parseJsonBody } from '../utils/httpBodyParser.mjs';
import {
  handleListSessions,
  handleCreateSession,
  handleGetSession,
  handleUpdateSessionTitle,
  handleDeleteSession,
  handleSessionMessages,
} from '../controllers/sessionController.mjs';
import { handleBootstrap } from '../controllers/bootstrapController.mjs';
import {
  handleListMemories,
  handleCreateMemory,
  handleDeleteMemory,
} from '../controllers/memoryController.mjs';
import { handleChatCompletion } from '../controllers/chatController.mjs';
import {
  acquireStreamSlot,
  releaseStreamSlot,
  extractClientKey,
} from '../middleware/securityGuard.mjs';

export async function handleChatRoutes({
  pathname,
  parsedUrl,
  req,
  res,
  sessionStore,
  relicMemoryStore,
  slotPersistence,
  modelsService,
  chatOrchestrator = null,
  mcpClient,
  allTools,
  defaultSystemPrompt,
  activeRuntimeManager,
  harnessPackLoader = null,
  activeSseResponses = null,
}) {
  // Bootstrap consolidado post-login
  if (pathname === '/v1/bootstrap' && req.method === 'GET') {
    await handleBootstrap({
      req,
      res,
      sessionStore,
      modelsService,
      activeRuntimeManager,
    });
    return true;
  }

  // Sesiones
  if (pathname === '/v1/sessions' && req.method === 'GET') {
    await handleListSessions(sessionStore, res, req);
    return true;
  }
  if (pathname === '/v1/sessions' && req.method === 'POST') {
    await handleCreateSession(sessionStore, req, res);
    return true;
  }

  const sessionMatch = pathname.match(/^\/v1\/sessions\/([^/]+)$/);
  if (sessionMatch) {
    const sessionId = sessionMatch[1];
    if (req.method === 'GET') {
      await handleGetSession(sessionStore, sessionId, parsedUrl, res, req);
      return true;
    }
    if (req.method === 'PATCH') {
      await handleUpdateSessionTitle(sessionStore, sessionId, req, res);
      return true;
    }
    if (req.method === 'DELETE') {
      await handleDeleteSession(sessionStore, slotPersistence, sessionId, res, req);
      return true;
    }
  }

  const messagesMatch = pathname.match(/^\/v1\/sessions\/([^/]+)\/messages$/);
  if (messagesMatch && req.method === 'POST') {
    await handleSessionMessages(sessionStore, messagesMatch[1], req, res);
    return true;
  }

  // Memoria Episódica
  if (pathname === '/v1/relic/memory' && req.method === 'GET') {
    await handleListMemories(relicMemoryStore, res, req);
    return true;
  }
  if (pathname === '/v1/relic/memory' && req.method === 'POST') {
    await handleCreateMemory(relicMemoryStore, req, res);
    return true;
  }
  const memMatch = pathname.match(/^\/v1\/relic\/memory\/([^/]+)$/);
  if (memMatch && req.method === 'DELETE') {
    await handleDeleteMemory(relicMemoryStore, memMatch[1], res, req);
    return true;
  }

  // Feedback
  if (pathname === '/v1/feedback' && req.method === 'POST') {
    await parseJsonBody(req, res, 16 * 1024, async (body) => {
      if (!body || !body.rating) return sendError(res, 400, 'Campo rating requerido');
      if (relicMemoryStore && body.note) {
        const entry = await relicMemoryStore.add(`Feedback:${body.rating}`, String(body.note).slice(0, 300)).catch(() => null);
        if (entry && req?.gatewayUser?.userId) {
          entry.userId = String(req.gatewayUser.userId);
        }
      }
      sendJson(res, 200, { ok: true, rating: body.rating });
    });
    return true;
  }

  // Inferencia RELIC
  if (pathname === '/v1/chat/completions' && req.method === 'POST') {
    const streamUserKey = extractClientKey(req);
    const slot = await acquireStreamSlot(streamUserKey);
    if (!slot.allowed) {
      if (typeof res.setHeader === 'function') res.setHeader('Retry-After', '5');
      sendJson(
        res,
        429,
        { error: 'Límite de streams simultáneos alcanzado.', limit: slot.limit },
        req
      );
      return true;
    }
    const releaseTracked = () => {
      activeSseResponses?.delete(res);
    };
    if (activeSseResponses) {
      activeSseResponses.add(res);
      res?.once?.('close', releaseTracked);
      res?.once?.('finish', releaseTracked);
    }
    try {
      await handleChatCompletion({
        req,
        res,
        relicMemoryStore,
        slotPersistence,
        sessionStore,
        modelsService,
        chatOrchestrator,
        mcpClient,
        allTools,
        defaultSystemPrompt,
        relicEngineUrl: activeRuntimeManager.getActiveChatUrl(),
        conversationalEngineUrl: process.env.CONVERSATIONAL_ENGINE_URL || activeRuntimeManager.getActiveChatUrl(),
        runtimeTargetManager: activeRuntimeManager,
        harnessPackLoader,
      });
    } finally {
      releaseTracked();
      res?.off?.('close', releaseTracked);
      res?.off?.('finish', releaseTracked);
      await releaseStreamSlot(streamUserKey);
    }
    return true;
  }

  // Descarga segura de documentos firmados con TTL
  const docDownloadMatch = pathname.match(/^\/v1\/documents\/download\/([^/]+)$/);
  if (docDownloadMatch && req.method === 'GET') {
    const docId = decodeURIComponent(docDownloadMatch[1]);
    const exp = parsedUrl?.searchParams?.get('exp');
    const sig = parsedUrl?.searchParams?.get('sig');
    try {
      const { filePath, filename, mimeType } = await verifyAndResolveDocument(docId, exp, sig);
      const buffer = await fs.readFile(filePath);
      setCorsHeaders(res, req);
      res.writeHead(200, {
        'Content-Type': mimeType,
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Content-Length': String(buffer.length),
        'Cache-Control': 'no-store',
      });
      res.end(buffer);
    } catch (err) {
      sendError(res, err.httpStatus || 500, err.message || 'Error descargando documento', req);
    }
    return true;
  }

  return false;
}
