import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { LOCAL_TOOLS, ADMIN_ONLY_TOOLS, getEnabledChatTools } from '../tools/catalog.mjs';
import { executeTool } from '../tools/executors.mjs';
import { validateAndGuardHost } from '../tools/networkGuard.mjs';
import { pingTool } from '../tools/namedTools.mjs';
import { MemoryModel } from '../models/MemoryModel.mjs';

const TEST_QUARANTINE = path.join(process.cwd(), 'data', 'test_quarantine');
const TEST_MEMORY_FILE = path.join(process.cwd(), 'data', 'test_memory_tools.json');

async function cleanup() {
  try { await fs.rm(TEST_QUARANTINE, { recursive: true, force: true }); } catch (err) { void err; }
  try { await fs.rm(TEST_MEMORY_FILE, { force: true }); } catch (err) { void err; }
}

test('Catalog - validación de esquemas de herramientas declaradas', () => {
  assert.ok(Array.isArray(LOCAL_TOOLS));
  assert.ok(LOCAL_TOOLS.length >= 4);

  const toolNames = LOCAL_TOOLS.map(t => t.function.name);
  assert.ok(toolNames.includes('read_code_file'));
  assert.ok(toolNames.includes('relic_fs_modify'));
  assert.ok(toolNames.includes('relic_web_search'));
  assert.ok(toolNames.includes('relic_memorize'));
});

test('Executors - read_code_file lee archivos existentes y reporta errores', async () => {
  const ctx = { userRole: 'admin', allowedPaths: [process.cwd()] };
  const result = await executeTool('read_code_file', { path: 'package.json' }, ctx);
  assert.equal(result.isError, false);
  assert.ok(result.content[0].text.includes('agentic-gateway'));

  const errorResult = await executeTool('read_code_file', { path: 'archivo_que_no_existe.xyz' }, ctx);
  assert.equal(errorResult.isError, true);
  assert.ok(errorResult.content[0].text.includes('Error leyendo archivo'));
});

test('Executors - relic_fs_modify ciclo completo (create, read, list, delete)', async () => {
  await cleanup();
  const options = { quarantineDir: TEST_QUARANTINE, userRole: 'admin' };

  // 1. Create file
  const createRes = await executeTool('relic_fs_modify', {
    path: 'sub/test.txt',
    action: 'create',
    content: 'Contenido de prueba'
  }, options);
  assert.equal(createRes.isError, false);

  // 2. Read file
  const readRes = await executeTool('relic_fs_modify', {
    path: 'sub/test.txt',
    action: 'read'
  }, options);
  assert.equal(readRes.isError, false);
  assert.equal(readRes.content[0].text, 'Contenido de prueba');

  // 3. List directory
  const listRes = await executeTool('relic_fs_modify', {
    path: 'sub',
    action: 'list'
  }, options);
  assert.equal(listRes.isError, false);
  assert.ok(listRes.entries.some(e => e.name === 'test.txt'));

  // 4. Delete file
  const deleteRes = await executeTool('relic_fs_modify', {
    path: 'sub/test.txt',
    action: 'delete'
  }, options);
  assert.equal(deleteRes.isError, false);

  await cleanup();
});

test('Executors - relic_memorize integra y persiste en MemoryModel', async () => {
  await cleanup();
  const relicMemoryStore = new MemoryModel(TEST_MEMORY_FILE);
  await relicMemoryStore.init();

  const res = await executeTool('relic_memorize', {
    topic: 'Optimización de Memoria',
    conclusion: 'Liberar buffers tras el procesamiento de streaming.'
  }, { relicMemoryStore });

  assert.equal(res.isError, false);
  assert.ok(res.content[0].text.includes('[MEMORIZADO]'));
  assert.equal(relicMemoryStore.getAll().length, 1);
  assert.equal(relicMemoryStore.getAll()[0].topic, 'Optimización de Memoria');

  await cleanup();
});

test('Executors - despacho de herramienta desconocida reporta error estructurado', async () => {
  const result = await executeTool('herramienta_fantasma', {}, {});
  assert.equal(result.isError, true);
  assert.ok(result.content[0].text.includes('Herramienta desconocida'));
});

test('NetworkGuard - anti-SSRF bloquea 127.0.0.1, 169.254.169.254 y postgres para no-admin', async () => {
  for (const blockedHost of ['127.0.0.1', '169.254.169.254', 'postgres']) {
    await assert.rejects(
      () => validateAndGuardHost(blockedHost, { isAdmin: false }),
      (err) => err.code === 'ERR_SSRF_BLOCKED' && err.statusCode === 403
    );
    const res = await pingTool({ host: blockedHost }, { isAdmin: false });
    assert.equal(res.status, 'error');
    assert.equal(res.code, 'ERR_SSRF_BLOCKED');
    assert.equal(res.statusCode, 403);
  }
});

test('pingTool - usa fallback TCP cuando el binario ping emite ENOENT', async () => {
  const fakeSpawn = () => {
    const child = new EventEmitter();
    child.stdout = new EventEmitter();
    child.stderr = new EventEmitter();
    queueMicrotask(() => {
      const err = new Error('spawn ping ENOENT');
      err.code = 'ENOENT';
      child.emit('error', err);
    });
    return child;
  };
  const fakeConnect = () => {
    const socket = new EventEmitter();
    socket.setTimeout = () => {};
    socket.destroy = () => {};
    queueMicrotask(() => socket.emit('connect'));
    return socket;
  };

  const res = await pingTool(
    { host: 'example.com', count: 2 },
    {
      isAdmin: false,
      spawnFn: fakeSpawn,
      connectFn: fakeConnect,
      lookupFn: async () => [{ address: '93.184.216.34', family: 4 }],
    }
  );
  assert.equal(res.status, 'done');
  assert.equal(res.command, 'tcp-ping example.com');
  assert.ok(res.output.includes('TCP ping example.com:443'));
  assert.ok(res.output.includes('2/2 paquetes exitosos'));
});

test('Catalog y Executors - ADMIN_ONLY_TOOLS excluidas para rol user', async () => {
  const userTools = getEnabledChatTools(LOCAL_TOOLS, { userRole: 'user' }).map((t) => t.function.name);
  for (const adminTool of ADMIN_ONLY_TOOLS) {
    assert.equal(userTools.includes(adminTool), false, `${adminTool} no debe exponerse a user`);
    const execRes = await executeTool(adminTool, {}, { userRole: 'user' });
    assert.equal(execRes.isError, true);
    assert.equal(execRes.code, 'ERR_FORBIDDEN_TOOL');
  }
  assert.ok(userTools.includes('ping'));
  assert.ok(userTools.includes('read_file'));
  assert.ok(userTools.includes('ls'));
});

