// Simple Domain — Session Model
// Capa Modelo: Entidad y persistencia de conversaciones y mensajes (PostgreSQL o JSON/memoria).
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { config } from '../config.mjs';
import { PostgresSessionStore } from './PostgresSessionStore.mjs';

function parseGetArgs(arg2, arg3, arg4) {
  if (arg2 && typeof arg2 === 'object') {
    return { ownerId: arg2.ownerId ?? null, limit: arg2.limit, offset: arg2.offset };
  }
  if (arg3 && typeof arg3 === 'object') {
    return { ownerId: arg2 ?? null, limit: arg3.limit, offset: arg3.offset };
  }
  if (arg4 !== undefined) {
    return { ownerId: arg2 ?? null, limit: arg3, offset: arg4 };
  }
  if (typeof arg2 === 'number') {
    return { ownerId: null, limit: arg2, offset: arg3 };
  }
  if (arg3 !== undefined && (arg2 === null || arg2 === undefined || /^\d+$/.test(String(arg2).trim()))) {
    return { ownerId: null, limit: arg2, offset: arg3 };
  }
  return { ownerId: arg2 ?? null, limit: undefined, offset: undefined };
}

export class SessionModel {
  constructor(filePath, defaultSystemPrompt = '', options = {}) {
    this.filePath = filePath;
    this.defaultSystemPrompt = defaultSystemPrompt;
    this.sessions = new Map();
    this.saveTimeout = null;
    this.isDirty = false;
    const rawMax = Number(options.maxSessions ?? process.env.MAX_IN_MEMORY_SESSIONS ?? 5000);
    this.maxSessions = Number.isFinite(rawMax) && rawMax > 0 ? Math.trunc(rawMax) : 5000;
    const dbUrl = options.databaseUrl !== undefined
      ? options.databaseUrl
      : (process.env.DATABASE_URL || process.env.ConnectionStrings__Postgres || config.DATABASE_URL || '');
    this.databaseUrl = String(dbUrl || '').trim();
    this.pgStore = options.pgStore || (this.databaseUrl
      ? new PostgresSessionStore({
          databaseUrl: this.databaseUrl,
          pool: options.pool || null,
          filePath: this.filePath,
          defaultSystemPrompt: this.defaultSystemPrompt,
        })
      : null);
  }

  _isOwnedBy(session, ownerId) {
    const cleanOwner = ownerId ? String(ownerId).trim() : '';
    const sOwner = session?.ownerId ? String(session.ownerId).trim() : '';
    if (!cleanOwner) return !sOwner;
    if (!sOwner) return false;
    return sOwner === cleanOwner;
  }

  _enforceSessionLimit() {
    while (this.sessions.size > this.maxSessions) {
      let oldestId = null;
      let oldestTs = Infinity;
      for (const [id, sess] of this.sessions.entries()) {
        const ts = Number(sess?.updatedAt) || 0;
        if (ts < oldestTs) {
          oldestTs = ts;
          oldestId = id;
        }
      }
      if (oldestId === null) break;
      this.sessions.delete(oldestId);
    }
  }

  async init() {
    if (this.pgStore) {
      return this.pgStore.init();
    }
    try {
      await fs.mkdir(path.dirname(this.filePath), { recursive: true });
      const raw = await fs.readFile(this.filePath, 'utf-8');
      const list = JSON.parse(raw);
      if (Array.isArray(list)) {
        for (const s of list) {
          if (s?.id) this.sessions.set(s.id, s);
        }
        this._enforceSessionLimit();
      }
    } catch (err) {
      if (err.code !== 'ENOENT') {
        const corruptPath = `${this.filePath}.corrupt.${Date.now()}`;
        console.error(`[SessionModel] Archivo de sesiones corrupto o ilegible. Aislado en: ${corruptPath}`, err);
        try {
          await fs.copyFile(this.filePath, corruptPath);
        } catch (copyErr) {
          console.error('[SessionModel] Falló respaldo de aislamiento:', copyErr);
        }
      }
    }

    if (this.sessions.size === 0) {
      this.create({ title: 'Nueva Conversación' });
    }
  }

  scheduleSave() {
    this.isDirty = true;
    if (this.saveTimeout) return;
    this.saveTimeout = setTimeout(async () => {
      this.saveTimeout = null;
      if (!this.isDirty) return;
      this.isDirty = false;
      try {
        await fs.mkdir(path.dirname(this.filePath), { recursive: true });
        const list = Array.from(this.sessions.values());
        const tempPath = `${this.filePath}.${crypto.randomUUID()}.tmp`;
        await fs.writeFile(tempPath, JSON.stringify(list, null, 2), 'utf-8');
        try {
          await fs.rename(tempPath, this.filePath);
        } catch (renameErr) {
          console.warn('[SessionModel] Rename falló, usando copia:', renameErr.message);
          await fs.copyFile(tempPath, this.filePath);
          await fs.unlink(tempPath).catch((unlinkErr) => { void unlinkErr; });
        }
      } catch (err) {
        console.error('[SessionModel] Error guardando sesiones:', err);
      }
    }, 400);
    this.saveTimeout.unref?.();
  }

  close() {
    if (this.saveTimeout) {
      clearTimeout(this.saveTimeout);
      this.saveTimeout = null;
    }
    if (this.pgStore) {
      return this.pgStore.close();
    }
  }

  list(ownerId = null) {
    if (this.pgStore) return this.pgStore.list(ownerId);
    return Array.from(this.sessions.values())
      .filter((s) => this._isOwnedBy(s, ownerId))
      .map((s) => ({
        id: s.id,
        title: s.title || 'Nueva Conversación',
        ownerId: s.ownerId || null,
        updatedAt: s.updatedAt || Date.now(),
        messageCount: (s.messages || []).filter((m) => m.role !== 'system').length,
      }))
      .sort((a, b) => b.updatedAt - a.updatedAt);
  }

  get(id, arg2, arg3, arg4) {
    const { ownerId, limit, offset } = parseGetArgs(arg2, arg3, arg4);
    if (this.pgStore) return this.pgStore.get(id, ownerId, limit, offset);
    const s = this.sessions.get(id);
    if (!s || !this._isOwnedBy(s, ownerId)) return null;
    let msgs = s.messages || [];
    if (offset !== undefined || limit !== undefined) {
      const off = Math.max(0, parseInt(offset || '0', 10));
      const lim = Math.max(1, parseInt(limit || '100', 10));
      msgs = msgs.slice(off, off + lim);
    }
    return { ...s, messages: msgs };
  }

  getSession(id, arg2, arg3, arg4) {
    return this.get(id, arg2, arg3, arg4);
  }

  create(data = {}) {
    if (this.pgStore) return this.pgStore.create(data);
    const id = data.id || crypto.randomUUID();
    const title = data.title || 'Nueva Conversación';
    const messages = Array.isArray(data.messages)
      ? data.messages
      : (this.defaultSystemPrompt ? [{ role: 'system', content: this.defaultSystemPrompt }] : []);

    const ownerId = data.ownerId ? String(data.ownerId).trim() : null;
    const session = { id, title, ...(ownerId ? { ownerId } : {}), messages, updatedAt: Date.now() };
    this.sessions.set(id, session);
    this._enforceSessionLimit();
    this.scheduleSave();
    return session;
  }

  update(id, patch = {}, ownerId = null) {
    if (this.pgStore) return this.pgStore.update(id, patch, ownerId);
    const s = this.sessions.get(id);
    if (!s || !this._isOwnedBy(s, ownerId)) return null;
    const p = typeof patch === 'string' ? { title: patch } : (patch || {});
    if (p.title !== undefined && String(p.title).trim()) {
      s.title = String(p.title).trim();
    }
    if (p.modelId !== undefined || p.model_id !== undefined) {
      s.modelId = p.modelId ?? p.model_id ?? null;
    }
    s.updatedAt = Date.now();
    this.scheduleSave();
    return s;
  }

  updateTitle(id, title, ownerId = null) {
    return this.update(id, { title }, ownerId);
  }

  delete(id, ownerId = null) {
    if (this.pgStore) return this.pgStore.delete(id, ownerId);
    const s = this.sessions.get(id);
    if (!s || !this._isOwnedBy(s, ownerId)) return false;
    this.sessions.delete(id);
    if (this.sessions.size === 0) {
      this.create({ title: 'Nueva Conversación' });
    }
    this.scheduleSave();
    return true;
  }

  _applyAutoTitle(s, messages) {
    if (s.title !== 'Nueva Conversación') return;
    const firstUser = (messages || []).find((m) => m?.role === 'user' && String(m.content || '').trim());
    if (!firstUser) return;
    const clean = String(firstUser.content).trim().replace(/\n+/g, ' ');
    s.title = clean.length > 36 ? `${clean.slice(0, 36)}...` : clean;
  }

  addMessage(id, message, ownerId = null) {
    if (this.pgStore) return this.pgStore.addMessage(id, message, ownerId);
    const hasContent = Boolean(message?.content && String(message.content).trim());
    const hasParts = Array.isArray(message?.parts) && message.parts.length > 0;
    if (!message || (message.role === 'assistant' && !hasContent && !hasParts)) {
      return this.get(id, ownerId);
    }
    let s = this.sessions.get(id);
    if (s && !this._isOwnedBy(s, ownerId)) return null;
    if (!s) {
      const cleanOwner = ownerId ? String(ownerId).trim() : '';
      s = this.create({ id, ...(cleanOwner ? { ownerId: cleanOwner } : {}) });
    }
    if (!s.messages) s.messages = [];
    s.messages.push(message);
    s.updatedAt = Date.now();
    this._applyAutoTitle(s, [message]);
    this.scheduleSave();
    return s;
  }

  syncSessionMessages(id, messages, ownerId = null) {
    if (this.pgStore) return this.pgStore.syncSessionMessages(id, messages, ownerId);
    const msgList = Array.isArray(messages) ? messages : [];
    let s = this.sessions.get(id);
    if (s && !this._isOwnedBy(s, ownerId)) return null;
    if (!s) {
      const cleanOwner = ownerId ? String(ownerId).trim() : '';
      return this.create({ id, messages: msgList, ...(cleanOwner ? { ownerId: cleanOwner } : {}) });
    }
    s.messages = msgList;
    s.updatedAt = Date.now();
    this._applyAutoTitle(s, msgList);
    this.scheduleSave();
    return s;
  }
}

export const SessionStore = SessionModel;
