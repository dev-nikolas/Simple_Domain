import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { SessionModel } from '../models/SessionModel.mjs';

const TEST_FILE = path.join(process.cwd(), 'data', 'test_sessions_unit.json');

async function cleanup(model, extraFiles = []) {
  if (model) await model.close();
  for (const f of [TEST_FILE, `${TEST_FILE}.migrated`, ...extraFiles]) {
    try { await fs.rm(f, { force: true }); } catch (err) { void err; }
  }
}

function createMockPgPool() {
  const sessions = new Map();
  const messages = [];
  let nextMsgId = 1;
  const queries = [];

  const runQuery = async (sql, params = []) => {
    const q = sql.replace(/\s+/g, ' ').trim();
    queries.push({ sql: q, params });

    if (q.startsWith('BEGIN') || q.startsWith('COMMIT') || q.startsWith('ROLLBACK') ||
        q.startsWith('SAVEPOINT') || q.startsWith('RELEASE SAVEPOINT') ||
        q.startsWith('CREATE TABLE IF NOT EXISTS')) {
      return { rowCount: 0, rows: [] };
    }

    if (q.startsWith('INSERT INTO chat_sessions')) {
      const [id, userId, title = 'Nueva Conversación', modelId = null] = params;
      if (sessions.has(id) && q.includes('ON CONFLICT (id) DO NOTHING')) {
        return { rowCount: 0, rows: [] };
      }
      const now = new Date();
      sessions.set(id, { id, user_id: userId, title, model_id: modelId, created_at: now, updated_at: now });
      return { rowCount: 1, rows: [{ id }] };
    }

    if (q.startsWith('INSERT INTO chat_messages')) {
      const [sessionId, role, content, tokens = 0] = params;
      const msg = { id: nextMsgId++, session_id: sessionId, role, content, tokens, created_at: new Date() };
      messages.push(msg);
      return { rowCount: 1, rows: [msg] };
    }

    if (q.includes('FROM chat_sessions s LEFT JOIN chat_messages')) {
      const owner = params[0] || null;
      const rows = Array.from(sessions.values())
        .filter((s) => !owner || s.user_id === owner)
        .map((s) => ({
          ...s,
          message_count: messages.filter((m) => m.session_id === s.id && m.role !== 'system').length,
        }))
        .sort((a, b) => b.updated_at - a.updated_at);
      return { rowCount: rows.length, rows };
    }

    if (q.startsWith('SELECT id, user_id, title') && q.includes('FROM chat_sessions WHERE id = $1')) {
      const [id, owner] = params;
      const s = sessions.get(id);
      if (!s || (owner && s.user_id !== owner)) return { rowCount: 0, rows: [] };
      return { rowCount: 1, rows: [s] };
    }

    if (q.startsWith('SELECT id, role, content, tokens, created_at FROM chat_messages')) {
      const sessionId = params[0];
      let list = messages.filter((m) => m.session_id === sessionId);
      if (params.length === 3) {
        const [lim, off] = [params[1], params[2]];
        list = list.slice(off, off + lim);
      }
      return { rowCount: list.length, rows: list };
    }

    if (q.startsWith('UPDATE chat_sessions SET')) {
      const id = params[0];
      const s = sessions.get(id);
      if (!s) return { rowCount: 0, rows: [] };
      if (q.includes('AND user_id =')) {
        const owner = params[params.length - 1];
        if (s.user_id !== owner) return { rowCount: 0, rows: [] };
      }
      if (q.includes('title = $1')) s.title = params[1]; // eslint-disable-line
      const titleMatch = q.match(/title = \$(\d+)/);
      if (titleMatch) s.title = params[Number(titleMatch[1]) - 1];
      s.updated_at = new Date();
      return { rowCount: 1, rows: [{ id }] };
    }

    if (q.startsWith('DELETE FROM chat_sessions WHERE id = $1')) {
      const [id, owner] = params;
      const s = sessions.get(id);
      if (!s || (owner && s.user_id !== owner)) return { rowCount: 0, rows: [] };
      sessions.delete(id);
      for (let i = messages.length - 1; i >= 0; i--) {
        if (messages[i].session_id === id) messages.splice(i, 1);
      }
      return { rowCount: 1, rows: [] };
    }

    if (q.startsWith('DELETE FROM chat_messages WHERE session_id = $1')) {
      const sessionId = params[0];
      for (let i = messages.length - 1; i >= 0; i--) {
        if (messages[i].session_id === sessionId) messages.splice(i, 1);
      }
      return { rowCount: 1, rows: [] };
    }

    return { rowCount: 0, rows: [] };
  };

  return {
    queries,
    sessions,
    messages,
    query: runQuery,
    connect: async () => ({ query: runQuery, release: () => {} }),
    end: async () => {},
  };
}

test('SessionModel - inicialización crea sesión por defecto si almacén está vacío', async () => {
  await cleanup();
  const model = new SessionModel(TEST_FILE, 'Eres un asistente técnico.', { databaseUrl: '' });
  await model.init();

  const sessions = model.list();
  assert.equal(sessions.length, 1);
  assert.equal(sessions[0].title, 'Nueva Conversación');
  await cleanup(model);
});

test('SessionModel - ciclo completo de creación, consulta y paginación de mensajes', async () => {
  await cleanup();
  const model = new SessionModel(TEST_FILE, 'Sistema base.', { databaseUrl: '' });
  const session = model.create({ title: 'Análisis de Red' });
  assert.ok(session.id);
  assert.equal(session.title, 'Análisis de Red');

  model.addMessage(session.id, { role: 'user', content: '¿Qué puertos están abiertos?' });
  model.addMessage(session.id, { role: 'assistant', content: 'Escaneando puertos locales...' });

  const fetched = model.get(session.id);
  assert.equal(fetched.messages.length, 3);

  const paged = model.get(session.id, 1, 1);
  assert.equal(paged.messages.length, 1);
  assert.equal(paged.messages[0].role, 'user');

  await cleanup(model);
});

test('SessionModel - actualización de título automática y manual', async () => {
  await cleanup();
  const model = new SessionModel(TEST_FILE, 'Sistema.', { databaseUrl: '' });
  const session = model.create();

  model.addMessage(session.id, { role: 'user', content: 'Auditoría de dependencias en Rust' });
  const updatedAuto = model.get(session.id);
  assert.equal(updatedAuto.title, 'Auditoría de dependencias en Rust');

  model.updateTitle(session.id, 'Auditoría Finalizada');
  const updatedManual = model.get(session.id);
  assert.equal(updatedManual.title, 'Auditoría Finalizada');

  await cleanup(model);
});

test('SessionModel - sincronización de mensajes y eliminación de sesión', async () => {
  await cleanup();
  const model = new SessionModel(TEST_FILE, 'Sistema.', { databaseUrl: '' });
  const session = model.create({ title: 'Sesión Temporal' });

  model.syncSessionMessages(session.id, [
    { role: 'user', content: 'Mensaje sincronizado 1' },
    { role: 'assistant', content: 'Respuesta 1' }
  ]);

  const fetched = model.get(session.id);
  assert.equal(fetched.messages.length, 2);

  const deleted = model.delete(session.id);
  assert.equal(deleted, true);
  assert.equal(model.list().length, 1);
  await cleanup(model);
});

test('SessionModel - aislamiento estricto de ownerId en memoria (get, update, delete, addMessage, sync)', async () => {
  await cleanup();
  const model = new SessionModel(TEST_FILE, 'Sistema.', { databaseUrl: '' });
  const aliceSess = model.create({ title: 'Privada Alice', ownerId: 'usr_alice' });

  assert.equal(model.get(aliceSess.id, 'usr_bob'), null);
  assert.equal(model.update(aliceSess.id, { title: 'Secuestrada' }, 'usr_bob'), null);
  assert.equal(model.addMessage(aliceSess.id, { role: 'user', content: 'intruso' }, 'usr_bob'), null);
  assert.equal(model.syncSessionMessages(aliceSess.id, [{ role: 'user', content: 'wipe' }], 'usr_bob'), null);
  assert.equal(model.delete(aliceSess.id, 'usr_bob'), false);

  const aliceFetched = model.get(aliceSess.id, 'usr_alice');
  assert.equal(aliceFetched.title, 'Privada Alice');
  assert.equal(aliceFetched.messages.length, 1);

  assert.equal(model.update(aliceSess.id, { title: 'Renombrada Alice' }, 'usr_alice').title, 'Renombrada Alice');
  assert.equal(model.delete(aliceSess.id, 'usr_alice'), true);
  await cleanup(model);
});

test('PostgresSessionStore - DDL, migración idempotente de sessions.json -> .migrated y ownership SQL', async () => {
  const migFile = path.join(process.cwd(), 'data', `test_pg_migrate_${Date.now()}.json`);
  const migDone = `${migFile}.migrated`;
  await cleanup(null, [migFile, migDone]);

  await fs.mkdir(path.dirname(migFile), { recursive: true });
  await fs.writeFile(migFile, JSON.stringify([
    {
      id: 'sess_mig_1',
      ownerId: 'usr_alice',
      title: 'Conversación Legacy',
      updatedAt: 1700000000000,
      messages: [
        { role: 'user', content: 'Hola legacy' },
        { role: 'assistant', content: 'Respuesta legacy' },
      ],
    },
  ]), 'utf-8');

  const pool = createMockPgPool();
  const model = new SessionModel(migFile, 'Sistema PG.', {
    databaseUrl: 'postgres://relic:pass@127.0.0.1:5432/simple_domain',
    pool,
  });
  await model.init();

  // 1. Verificar DDL y migración única a .migrated
  assert.ok(pool.queries.some((q) => q.sql.includes('CREATE TABLE IF NOT EXISTS chat_sessions')));
  assert.ok(pool.queries.some((q) => q.sql.includes('CREATE TABLE IF NOT EXISTS chat_messages')));
  assert.ok(pool.queries.some((q) => q.sql.includes('ON CONFLICT (id) DO NOTHING')));

  await assert.rejects(() => fs.access(migFile));
  await fs.access(migDone);

  const aliceList = await model.list('usr_alice');
  assert.equal(aliceList.length, 1);
  assert.equal(aliceList[0].id, 'sess_mig_1');
  assert.equal(aliceList[0].messageCount, 2);

  // Idempotencia: segunda llamada a init() no reimporta ni falla aunque exista .migrated
  await model.init();
  assert.equal((await model.list('usr_alice')).length, 1);

  // 2. Ownership estricto en get / update / addMessage / sync / delete
  assert.equal(await model.get('sess_mig_1', 'usr_bob'), null);
  assert.equal(await model.update('sess_mig_1', { title: 'No autorizado' }, 'usr_bob'), null);
  assert.equal(await model.addMessage('sess_mig_1', { role: 'user', content: 'Intruso' }, 'usr_bob'), null);
  assert.equal(await model.syncSessionMessages('sess_mig_1', [{ role: 'user', content: 'Wipe' }], 'usr_bob'), null);
  assert.equal(await model.delete('sess_mig_1', 'usr_bob'), false);

  const updated = await model.update('sess_mig_1', { title: 'Título Alice' }, 'usr_alice');
  assert.equal(updated.title, 'Título Alice');

  const added = await model.addMessage('sess_mig_1', { role: 'user', content: 'Nuevo mensaje' }, 'usr_alice');
  assert.equal(added.messages.length, 3);

  const synced = await model.syncSessionMessages('sess_mig_1', [{ role: 'user', content: 'Sincronizado' }], 'usr_alice');
  assert.equal(synced.messages.length, 1);

  assert.equal(await model.delete('sess_mig_1', 'usr_alice'), true);
  assert.equal((await model.list('usr_alice')).length, 0);

  await cleanup(model, [migFile, migDone]);
});
