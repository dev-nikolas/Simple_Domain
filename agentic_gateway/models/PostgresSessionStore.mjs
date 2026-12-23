// Simple Domain — PostgreSQL Session Store
// Persistencia transaccional en PostgreSQL para sesiones y mensajes con aislamiento estricto por user_id.
import fs from 'node:fs/promises';
import crypto from 'node:crypto';
import pg from 'pg';

const { Pool } = pg;

const cleanOwner = (ownerId) => (ownerId ? String(ownerId).trim() : '');
const normalizeRole = (role) => (['system', 'user', 'assistant', 'tool'].includes(role) ? role : 'user');
const normalizeTokens = (msg) => {
  const n = Number(msg?.tokens);
  return Number.isFinite(n) && n > 0 ? Math.trunc(n) : 0;
};

function toEpochMs(value) {
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : Date.now();
}

function normalizeContent(msg) {
  if (typeof msg?.content === 'string' && msg.content.length > 0) return msg.content;
  if (Array.isArray(msg?.parts) && msg.parts.length > 0) return JSON.stringify(msg.parts);
  return String(msg?.content ?? '');
}

function deriveAutoTitle(currentTitle, messages) {
  if (currentTitle && currentTitle !== 'Nueva Conversación') return currentTitle;
  const firstUser = (messages || []).find((m) => m?.role === 'user' && String(m.content || '').trim());
  if (!firstUser) return currentTitle || 'Nueva Conversación';
  const clean = String(firstUser.content).trim().replace(/\n+/g, ' ');
  return clean.length > 36 ? `${clean.slice(0, 36)}...` : clean;
}

export class PostgresSessionStore {
  constructor({ databaseUrl = '', pool = null, filePath = '', defaultSystemPrompt = '' } = {}) {
    this.databaseUrl = databaseUrl;
    this.pool = pool || new Pool({
      connectionString: databaseUrl,
      max: Number(process.env.PG_POOL_MAX || 20),
      connectionTimeoutMillis: Number(process.env.PG_CONN_TIMEOUT_MS || 5000),
      idleTimeoutMillis: Number(process.env.PG_IDLE_TIMEOUT_MS || 30_000),
      statement_timeout: Number(process.env.PG_STATEMENT_TIMEOUT_MS || 10_000),
    });
    this.ownsPool = !pool;
    if (this.ownsPool && typeof this.pool.on === 'function') {
      this.pool.on('error', (err) => {
        console.error('[PostgresSessionStore] Error inesperado en pool PG:', err?.message || err);
      });
    }
    this.filePath = filePath;
    this.defaultSystemPrompt = defaultSystemPrompt;
    this._sessionLocks = new Map();
  }

  async _withSessionLock(sessionId, fn) {
    const prev = this._sessionLocks.get(sessionId) || Promise.resolve();
    const next = prev.then(fn, fn);
    this._sessionLocks.set(sessionId, next);
    try { return await next; } finally {
      if (this._sessionLocks.get(sessionId) === next) this._sessionLocks.delete(sessionId);
    }
  }

  async _withTransaction(fn) {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const result = await fn(client);
      await client.query('COMMIT');
      return result;
    } catch (err) {
      try { await client.query('ROLLBACK'); } catch (rbErr) { console.error('[PostgresSessionStore] ROLLBACK error:', rbErr.message); }
      throw err;
    } finally { client.release(); }
  }

  async _insertMessage(client, sessionId, msg) {
    await client.query(
      'INSERT INTO chat_messages (session_id, role, content, tokens) VALUES ($1, $2, $3, $4)',
      [sessionId, normalizeRole(msg?.role), normalizeContent(msg), normalizeTokens(msg)]
    );
  }

  async _resolveSessionForWrite(client, id, owner) {
    const existing = await client.query('SELECT id, user_id, title FROM chat_sessions WHERE id = $1', [id]);
    if (existing.rowCount > 0) {
      if (owner && existing.rows[0].user_id !== owner) return null;
      return existing.rows[0].title || 'Nueva Conversación';
    }
    // Sin owner real no auto-crear sesión (evita FK chat_sessions_user_id_fkey con 'default' inexistente).
    if (!owner) {
      console.warn('[PostgresSessionStore] Skip auto-create session without ownerId:', id);
      return null;
    }
    await client.query('INSERT INTO chat_sessions (id, user_id, title) VALUES ($1, $2, $3)', [id, owner, 'Nueva Conversación']);
    return 'Nueva Conversación';
  }

  async _touchSessionTitle(client, id, title, owner) {
    await client.query(
      owner
        ? 'UPDATE chat_sessions SET title = $1, updated_at = NOW() WHERE id = $2 AND user_id = $3'
        : 'UPDATE chat_sessions SET title = $1, updated_at = NOW() WHERE id = $2',
      owner ? [title, id, owner] : [title, id]
    );
  }

  async init() {
    await this.pool.query(
      `CREATE TABLE IF NOT EXISTS chat_sessions (
        id TEXT PRIMARY KEY, user_id TEXT NOT NULL, title TEXT NOT NULL DEFAULT 'Nueva Conversación',
        model_id TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_sessions_user_updated ON chat_sessions (user_id, updated_at DESC);
      CREATE TABLE IF NOT EXISTS chat_messages (
        id BIGSERIAL PRIMARY KEY, session_id TEXT NOT NULL REFERENCES chat_sessions(id) ON DELETE CASCADE,
        role TEXT NOT NULL CHECK (role IN ('system', 'user', 'assistant', 'tool')),
        content TEXT NOT NULL, tokens INT NOT NULL DEFAULT 0, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_messages_session ON chat_messages (session_id, id ASC);`
    );
    await this._migrateFromJson();
  }

  async _migrateFromJson() {
    if (!this.filePath) return;
    const migratedPath = `${this.filePath}.migrated`;
    try { await fs.access(migratedPath); return; } catch (err) { if (err.code !== 'ENOENT') return; }
    let list;
    try {
      const raw = await fs.readFile(this.filePath, 'utf-8');
      list = JSON.parse(raw);
    } catch (err) {
      if (err.code !== 'ENOENT') console.warn('[PostgresSessionStore] Omitiendo migración de sessions.json:', err.message);
      return;
    }
    if (!Array.isArray(list)) return;

    await this._withTransaction(async (client) => {
      for (const s of list) {
        if (!s?.id) continue;
        const owner = cleanOwner(s.ownerId || s.userId || s.user_id) || 'usr_admin_001';
        const title = (s.title && String(s.title).trim()) || 'Nueva Conversación';
        const modelId = s.modelId || s.model_id || null;
        const tsMs = Number(s.updatedAt) || Date.now();
        await client.query('SAVEPOINT sp_migrate_session');
        try {
          const inserted = await client.query(
            `INSERT INTO chat_sessions (id, user_id, title, model_id, created_at, updated_at)
             VALUES ($1, $2, $3, $4, to_timestamp($5 / 1000.0), to_timestamp($5 / 1000.0))
             ON CONFLICT (id) DO NOTHING RETURNING id`,
            [String(s.id), owner, title, modelId, tsMs]
          );
          if (inserted.rowCount > 0 && Array.isArray(s.messages)) {
            for (const msg of s.messages) await this._insertMessage(client, String(s.id), msg);
          }
          await client.query('RELEASE SAVEPOINT sp_migrate_session');
        } catch (err) {
          await client.query('ROLLBACK TO SAVEPOINT sp_migrate_session');
          console.warn(`[PostgresSessionStore] Omitiendo sesión ${s.id} durante migración:`, err.message);
        }
      }
    });
    await fs.rename(this.filePath, migratedPath);
  }

  async close() {
    if (this.ownsPool && this.pool && typeof this.pool.end === 'function') await this.pool.end();
  }

  async list(ownerId = null) {
    const owner = cleanOwner(ownerId);
    const { rows } = await this.pool.query(
      `SELECT s.id, s.user_id, s.title, s.model_id, s.updated_at,
              COUNT(m.id) FILTER (WHERE m.role <> 'system')::int AS message_count
       FROM chat_sessions s LEFT JOIN chat_messages m ON m.session_id = s.id
       ${owner ? 'WHERE s.user_id = $1' : ''}
       GROUP BY s.id ORDER BY s.updated_at DESC`,
      owner ? [owner] : []
    );
    return rows.map((r) => ({
      id: r.id, title: r.title || 'Nueva Conversación', ownerId: r.user_id || null,
      modelId: r.model_id || null, updatedAt: toEpochMs(r.updated_at), messageCount: Number(r.message_count || 0),
    }));
  }

  async get(id, ownerId = null, limit = undefined, offset = undefined) {
    const owner = cleanOwner(ownerId);
    const sessionRes = await this.pool.query(
      owner
        ? 'SELECT id, user_id, title, model_id, created_at, updated_at FROM chat_sessions WHERE id = $1 AND user_id = $2'
        : 'SELECT id, user_id, title, model_id, created_at, updated_at FROM chat_sessions WHERE id = $1',
      owner ? [id, owner] : [id]
    );
    if (sessionRes.rowCount === 0) return null;
    const s = sessionRes.rows[0];

    let msgSql = 'SELECT id, role, content, tokens, created_at FROM chat_messages WHERE session_id = $1 ORDER BY id ASC';
    const msgParams = [id];
    if (offset !== undefined || limit !== undefined) {
      msgSql += ' LIMIT $2 OFFSET $3';
      msgParams.push(Math.max(1, parseInt(limit || '100', 10)), Math.max(0, parseInt(offset || '0', 10)));
    }
    const msgRes = await this.pool.query(msgSql, msgParams);
    return {
      id: s.id, title: s.title || 'Nueva Conversación', ownerId: s.user_id || null,
      modelId: s.model_id || null, updatedAt: toEpochMs(s.updated_at),
      messages: msgRes.rows.map((m) => ({
        id: m.id, role: m.role, content: m.content, tokens: Number(m.tokens || 0), createdAt: toEpochMs(m.created_at),
      })),
    };
  }

  async create(data = {}) {
    const id = data.id || crypto.randomUUID();
    const owner = cleanOwner(data.ownerId || data.userId || data.user_id) || 'default';
    const title = (data.title && String(data.title).trim()) || 'Nueva Conversación';
    const modelId = data.modelId || data.model_id || null;
    const msgs = Array.isArray(data.messages)
      ? data.messages
      : (this.defaultSystemPrompt ? [{ role: 'system', content: this.defaultSystemPrompt }] : []);
    await this._withTransaction(async (client) => {
      await client.query(
        'INSERT INTO chat_sessions (id, user_id, title, model_id) VALUES ($1, $2, $3, $4) ON CONFLICT (id) DO NOTHING',
        [id, owner, title, modelId]
      );
      for (const m of msgs) await this._insertMessage(client, id, m);
    });
    return (await this.get(id, owner)) || { id, title, ownerId: owner, modelId, messages: msgs, updatedAt: Date.now() };
  }

  async update(id, patch = {}, ownerId = null) {
    const owner = cleanOwner(ownerId);
    const p = typeof patch === 'string' ? { title: patch } : (patch || {});
    const sets = ['updated_at = NOW()'];
    const params = [id];
    if (p.title !== undefined && String(p.title).trim()) { params.push(String(p.title).trim()); sets.push(`title = $${params.length}`); }
    if (p.modelId !== undefined || p.model_id !== undefined) { params.push(p.modelId ?? p.model_id ?? null); sets.push(`model_id = $${params.length}`); }
    let where = 'id = $1';
    if (owner) { params.push(owner); where += ` AND user_id = $${params.length}`; }
    const res = await this.pool.query(`UPDATE chat_sessions SET ${sets.join(', ')} WHERE ${where} RETURNING id`, params);
    return res.rowCount > 0 ? this.get(id, owner) : null;
  }

  updateTitle(id, title, ownerId = null) { return this.update(id, { title }, ownerId); }

  async delete(id, ownerId = null) {
    const owner = cleanOwner(ownerId);
    const res = await this.pool.query(
      owner ? 'DELETE FROM chat_sessions WHERE id = $1 AND user_id = $2' : 'DELETE FROM chat_sessions WHERE id = $1',
      owner ? [id, owner] : [id]
    );
    return res.rowCount > 0;
  }

  async _writeSessionMessages(id, ownerId, mutateFn) {
    const owner = cleanOwner(ownerId);
    return this._withSessionLock(id, async () => {
      const ok = await this._withTransaction(async (client) => {
        const currentTitle = await this._resolveSessionForWrite(client, id, owner);
        if (currentTitle === null) return false;
        const nextTitle = await mutateFn(client, currentTitle);
        await this._touchSessionTitle(client, id, nextTitle, owner);
        return true;
      });
      return ok ? this.get(id, owner) : null;
    });
  }

  async addMessage(id, message, ownerId = null) {
    const hasContent = Boolean(message?.content && String(message.content).trim());
    const hasParts = Array.isArray(message?.parts) && message.parts.length > 0;
    if (!message || (message.role === 'assistant' && !hasContent && !hasParts)) return this.get(id, ownerId);
    return this._writeSessionMessages(id, ownerId, async (client, currentTitle) => {
      await this._insertMessage(client, id, message);
      return deriveAutoTitle(currentTitle, [message]);
    });
  }

  async syncSessionMessages(id, messages, ownerId = null) {
    const msgList = Array.isArray(messages) ? messages : [];
    return this._writeSessionMessages(id, ownerId, async (client, currentTitle) => {
      await client.query('DELETE FROM chat_messages WHERE session_id = $1', [id]);
      for (const m of msgList) await this._insertMessage(client, id, m);
      return deriveAutoTitle(currentTitle, msgList);
    });
  }
}
