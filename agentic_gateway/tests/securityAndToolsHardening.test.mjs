import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { EventEmitter } from 'node:events';

import { executeTool } from '../tools/executors.mjs';
import { githubCloneRepoTool, githubDownloadFileTool } from '../tools/githubTools.mjs';
import { docSearchTool, docReadSectionTool, docStatsTool, clearDocCache, getDocCacheStats } from '../tools/docTools.mjs';
import { LOCAL_TOOLS, ADMIN_ONLY_TOOLS, isToolEnabled, getEnabledChatTools } from '../tools/catalog.mjs';
import { isBlockedIp, validateAndGuardHost } from '../tools/networkGuard.mjs';
import { pingTool, readFileTool } from '../tools/namedTools.mjs';
import { portScanTool, sshTool } from '../tools/networkAdminTools.mjs';
import { ModelPolicyGuard } from '../services/chat/ModelPolicyGuard.mjs';
import { verifyGatewayKey, clearGatewayKeyCache } from '../services/auth/gatewayKeyVerifier.mjs';
import { evaluateRbacAccess, clearRbacPolicyCache } from '../services/auth/rbacPolicyGuard.mjs';
import { recordRunLedgerEntry, fetchRunLedgerEntry } from '../services/guard/runLedgerService.mjs';
import { signDocumentToken } from '../tools/documentSandbox.mjs';
import { resolveExternalCredential } from '../services/providers/externalCredentialResolver.mjs';

async function withTempDir(fn) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'relic-sec-'));
  try {
    await fn(dir);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
}

async function createDirLink(targetDir, linkPath) {
  const type = process.platform === 'win32' ? 'junction' : 'dir';
  await fs.symlink(targetDir, linkPath, type);
}

// Executors — handleReadFile & handleFsModify sandbox hardening

test('read_code_file exige allowedPaths, bloquea traversal, links externos, sensibles y exceso de tamaño', async () => {
  await withTempDir(async (base) => {
    const allowed = path.join(base, 'ws');
    const outside = path.join(base, 'outside');
    await fs.mkdir(allowed, { recursive: true });
    await fs.mkdir(outside, { recursive: true });
    await fs.writeFile(path.join(allowed, 'ok.txt'), 'hello', 'utf8');
    await fs.writeFile(path.join(allowed, '.env'), 'SECRET=1', 'utf8');
    await fs.writeFile(path.join(allowed, 'priv.pem'), 'KEY', 'utf8');
    await fs.writeFile(path.join(outside, 'secret.txt'), 'OUTSIDE', 'utf8');
    await createDirLink(outside, path.join(allowed, 'linkdir'));

    // Sin allowedPaths -> bloqueado
    const noRoot = await executeTool('read_code_file', { path: path.join(allowed, 'ok.txt') }, { userRole: 'admin' });
    assert.equal(noRoot.isError, true);

    // Archivo válido dentro de allowedPaths -> permitido
    const ok = await executeTool('read_code_file', { path: 'ok.txt' }, { userRole: 'admin', allowedPaths: [allowed] });
    assert.equal(ok.isError, false);
    assert.equal(ok.output, 'hello');

    // Traversal, symlink/junction externo y archivos sensibles -> bloqueados
    for (const bad of ['../outside/secret.txt', path.join(outside, 'secret.txt'), 'linkdir/secret.txt', '.env', 'priv.pem']) {
      const res = await executeTool('read_code_file', { path: bad }, { userRole: 'admin', allowedPaths: [allowed] });
      assert.equal(res.isError, true, `read_code_file debe bloquear ${bad}`);
    }

    // Archivo > 5MB -> bloqueado
    const bigPath = path.join(allowed, 'big.txt');
    await fs.writeFile(bigPath, Buffer.alloc(5 * 1024 * 1024 + 10, 'a'));
    const bigRes = await executeTool('read_code_file', { path: 'big.txt' }, { userRole: 'admin', allowedPaths: [allowed] });
    assert.equal(bigRes.isError, true);
  });
});

test('relic_fs_modify bloquea absolutas externas, traversal, links externos, sensibles y exceso de tamaño', async () => {
  await withTempDir(async (base) => {
    const qDir = path.join(base, 'quarantine');
    const outside = path.join(base, 'outside');
    await fs.mkdir(qDir, { recursive: true });
    await fs.mkdir(outside, { recursive: true });
    const outsideFile = path.join(outside, 'nope.txt');
    await fs.writeFile(outsideFile, 'secret', 'utf8');

    const opts = { userRole: 'admin', quarantineDir: qDir };

    // Absoluta externa (read/write/mkdir/delete/list)
    for (const action of ['read', 'write', 'mkdir', 'delete', 'list']) {
      const res = await executeTool('relic_fs_modify', { action, path: outsideFile, content: 'pwn' }, opts);
      assert.equal(res.isError, true, `relic_fs_modify(${action}) debe bloquear ruta absoluta externa`);
    }

    // Traversal relativo y sensibles
    for (const bad of ['../outside/nope.txt', '.env', '.ssh/id_rsa', 'certs/a.key', '.git/config']) {
      const res = await executeTool('relic_fs_modify', { action: 'write', path: bad, content: 'x' }, opts);
      assert.equal(res.isError, true, `relic_fs_modify(write) debe bloquear ${bad}`);
    }

    // Symlink/junction externo
    const sym = path.join(qDir, 'escape');
    await createDirLink(outside, sym);
    const symRead = await executeTool('relic_fs_modify', { action: 'read', path: 'escape/nope.txt' }, opts);
    assert.equal(symRead.isError, true);
    const symWrite = await executeTool('relic_fs_modify', { action: 'write', path: 'escape/pwn.txt', content: 'x' }, opts);
    assert.equal(symWrite.isError, true);

    // Tamaño máximo en write
    const tooBig = await executeTool('relic_fs_modify', { action: 'write', path: 'huge.txt', content: 'a'.repeat(5 * 1024 * 1024 + 5) }, opts);
    assert.equal(tooBig.isError, true);

    // Operación normal dentro de sandbox funciona
    const okWrite = await executeTool('relic_fs_modify', { action: 'write', path: 'sub/ok.txt', content: 'safe' }, opts);
    assert.equal(okWrite.isError, false);
    const okRead = await executeTool('relic_fs_modify', { action: 'read', path: 'sub/ok.txt' }, opts);
    assert.equal(okRead.isError, false);
    assert.equal(okRead.content[0].text, 'safe');
  });
});

// GitHub tools — protocol, SSRF, branch and destination validation

test('githubCloneRepoTool valida https://, anti-SSRF, branch y destino dentro del sandbox', async () => {
  await withTempDir(async (base) => {
    const reposDir = path.join(base, 'repos');
    const outside = path.join(base, 'outside');
    await fs.mkdir(reposDir, { recursive: true });
    await fs.mkdir(outside, { recursive: true });

    const calls = [];
    const fakeExec = async (cmd, args) => {
      calls.push({ cmd, args });
      return { stdout: 'cloned', stderr: '' };
    };
    const publicLookup = async () => [{ address: '140.82.121.3', family: 4 }];

    // Esquemas peligrosos
    for (const url of ['file:///etc/passwd', 'ext::sh -c id', 'git@github.com:org/repo.git', 'http://example.com/repo.git']) {
      const r = await githubCloneRepoTool({ url }, { reposDir, execFileFn: fakeExec, lookupFn: publicLookup });
      assert.equal(r.status, 'error', `Debe bloquear URL ${url}`);
    }

    // Host interno / SSRF
    const ssrf = await githubCloneRepoTool(
      { url: 'https://169.254.169.254/latest/meta-data' },
      { reposDir, execFileFn: fakeExec, lookupFn: publicLookup }
    );
    assert.equal(ssrf.status, 'error');

    // Branch inválida (argument injection)
    for (const branch of ['--upload-pack=evil', '-b', 'main;id', 'a..b']) {
      const r = await githubCloneRepoTool(
        { url: 'https://github.com/org/repo.git', branch },
        { reposDir, execFileFn: fakeExec, lookupFn: publicLookup }
      );
      assert.equal(r.status, 'error', `Debe bloquear branch ${branch}`);
    }

    // Destino fuera del sandbox
    const escape = await githubCloneRepoTool(
      { url: 'https://github.com/org/repo.git', destination: path.join(outside, 'evil') },
      { reposDir, execFileFn: fakeExec, lookupFn: publicLookup }
    );
    assert.equal(escape.status, 'error');

    // Caso válido
    const ok = await githubCloneRepoTool(
      { url: 'https://github.com/org/repo.git', branch: 'main', destination: 'my-repo' },
      { reposDir, execFileFn: fakeExec, lookupFn: publicLookup }
    );
    assert.equal(ok.status, 'ok');
    assert.equal(calls.length, 1);
  });
});

test('githubDownloadFileTool bloquea SSRF, redirects inseguros, escapes de ruta y streaming > límite', async () => {
  await withTempDir(async (base) => {
    const dlDir = path.join(base, 'downloads');
    const outside = path.join(base, 'outside');
    await fs.mkdir(dlDir, { recursive: true });
    await fs.mkdir(outside, { recursive: true });

    const publicLookup = async () => [{ address: '140.82.121.3', family: 4 }];

    // Ruta absoluta externa
    const badDest = await githubDownloadFileTool(
      { url: 'https://example.com/a.txt', destination: path.join(outside, 'a.txt') },
      { downloadsDir: dlDir, lookupFn: publicLookup }
    );
    assert.equal(badDest.status, 'error');

    // IP metadata / privada
    const ssrf = await githubDownloadFileTool(
      { url: 'http://169.254.169.254/latest/meta-data/' },
      { downloadsDir: dlDir, lookupFn: publicLookup }
    );
    assert.equal(ssrf.status, 'error');

    // Redirect hacia IP interna -> bloqueado
    const redirectFetch = async () => new Response('', {
      status: 302,
      headers: { Location: 'http://127.0.0.1/secret' },
    });
    const redirRes = await githubDownloadFileTool(
      { url: 'https://example.com/redir' },
      { downloadsDir: dlDir, lookupFn: publicLookup, fetchFn: redirectFetch }
    );
    assert.equal(redirRes.status, 'error');

    // Streaming excediendo maxBytes
    const bigStream = new ReadableStream({
      start(controller) {
        controller.enqueue(new Uint8Array(600));
        controller.enqueue(new Uint8Array(600));
        controller.close();
      },
    });
    const bigFetch = async () => new Response(bigStream, { status: 200 });
    const bigRes = await githubDownloadFileTool(
      { url: 'https://example.com/big.bin' },
      { downloadsDir: dlDir, lookupFn: publicLookup, fetchFn: bigFetch, maxBytes: 1000 }
    );
    assert.equal(bigRes.status, 'error');
  });
});

// Tool catalog defaults and admin-only restrictions

test('catalog respeta defaultEnabled y restringe herramientas administrativas', () => {
  for (const name of ['github_clone_repo', 'github_download_file', 'read_code_file', 'edit_file']) {
    assert.ok(ADMIN_ONLY_TOOLS.has(name), `${name} debe estar en ADMIN_ONLY_TOOLS`);
  }
  assert.equal(isToolEnabled('github_clone_repo'), false);
  assert.equal(isToolEnabled('github_download_file'), false);
  assert.equal(isToolEnabled('run_code'), false);
  assert.equal(isToolEnabled('read_code_file'), false);
  assert.equal(isToolEnabled('edit_file'), false);
  assert.equal(isToolEnabled('ping'), true);
  assert.equal(isToolEnabled('read_file'), true);
  assert.equal(isToolEnabled('write_file'), true);
  assert.equal(isToolEnabled('create_folder'), true);
  assert.equal(isToolEnabled('ls'), true);
  assert.equal(isToolEnabled('find_path'), true);

  const userTools = getEnabledChatTools(LOCAL_TOOLS, { userRole: 'user' }).map((t) => t.function.name);
  for (const forbidden of ['github_clone_repo', 'github_download_file', 'read_code_file', 'edit_file']) {
    assert.equal(userTools.includes(forbidden), false);
  }
  for (const allowed of ['ping', 'read_file', 'write_file', 'create_folder', 'ls', 'find_path']) {
    assert.equal(userTools.includes(allowed), true);
  }
});

// Document tools — realpath containment, size cap and bounded LRU cache

test('docTools permite ..foo.txt dentro de root, bloquea traversal/links/archivos grandes y usa LRU acotada', async () => {
  clearDocCache();
  await withTempDir(async (base) => {
    const ws = path.join(base, 'ws');
    const outside = path.join(base, 'outside');
    await fs.mkdir(ws, { recursive: true });
    await fs.mkdir(outside, { recursive: true });

    await fs.writeFile(path.join(ws, '..foo.txt'), 'contenido valido con palabra clave unicornio', 'utf8');
    await fs.writeFile(path.join(outside, 'secret.txt'), 'TOP_SECRET', 'utf8');
    await createDirLink(outside, path.join(ws, 'symdir'));

    // ..foo.txt dentro de workspace debe funcionar
    const valid = await docSearchTool({ path: '..foo.txt', query: 'unicornio' }, { workspaceRoot: ws });
    assert.equal(valid.status, 'done');
    assert.ok(valid.output.includes('unicornio'));

    // Traversal y symlink/junction externo deben bloquearse
    const trav = await docReadSectionTool({ path: '../outside/secret.txt', start_line: 1 }, { workspaceRoot: ws });
    assert.equal(trav.status, 'error');
    const sym = await docStatsTool({ path: 'symdir/secret.txt' }, { workspaceRoot: ws });
    assert.equal(sym.status, 'error');

    // Archivo > 10MB debe bloquearse
    await fs.writeFile(path.join(ws, 'giant.txt'), Buffer.alloc(10 * 1024 * 1024 + 16, 'x'));
    const giant = await docStatsTool({ path: 'giant.txt' }, { workspaceRoot: ws });
    assert.equal(giant.status, 'error');

    // LRU acotada a <= 64 entradas
    for (let i = 0; i < 75; i++) {
      const f = `doc_${i}.txt`;
      await fs.writeFile(path.join(ws, f), `Documento ${i} token${i}`, 'utf8');
      const r = await docStatsTool({ path: f }, { workspaceRoot: ws });
      assert.equal(r.status, 'done');
    }
    const stats = getDocCacheStats();
    assert.ok(stats.entries <= 64, `Esperado <= 64 entradas LRU, obtuvo ${stats.entries}`);
  });
});

// ModelPolicyGuard — never trust unverified JWT role claims

test('ModelPolicyGuard no confía en claim role de un JWT no verificado (fail-closed a user)', async () => {
  await withTempDir(async (tmpBase) => {
    const prevWs = process.env.RELIC_WORKSPACES_DIR;
    process.env.RELIC_WORKSPACES_DIR = tmpBase;
    try {
      const forgedPayload = Buffer.from(JSON.stringify({ sub: 'attacker', role: 'admin' })).toString('base64url');
      const forgedJwt = `eyJhbGciOiJub25lIn0.${forgedPayload}.invalidsig`;

      const guard = new ModelPolicyGuard({
        modelRegistryStore: { readRegistry: async () => ({ activeModelId: 'model-a' }) },
        fetchClient: async (url) => {
          if (String(url).includes('/api/user/config')) {
            return { ok: false, status: 503, json: async () => ({}) };
          }
          if (String(url).includes('/api/models/published')) {
            return { ok: true, status: 200, json: async () => ({ enabledModels: ['model-a'] }) };
          }
          return { ok: true, status: 200, json: async () => ({}) };
        },
      });

      const auth = await guard.authorizeAndResolveSettings({
        req: { headers: { authorization: `Bearer ${forgedJwt}`, 'x-user-id': 'attacker' } },
        payload: { model: 'model-a' },
      });
      assert.equal(auth.userRole, 'user');
      assert.equal(auth.effectiveSettings.cartridges.length, 0);
    } finally {
      if (prevWs === undefined) delete process.env.RELIC_WORKSPACES_DIR;
      else process.env.RELIC_WORKSPACES_DIR = prevWs;
    }
  });
});

// Production secret enforcement

test('módulos lanzan Error explícito sin secret en NODE_ENV=production', async () => {
  const savedEnv = {
    NODE_ENV: process.env.NODE_ENV,
    CONTROL_PLANE_INTERNAL_SECRET: process.env.CONTROL_PLANE_INTERNAL_SECRET,
    CONTROL_PLANE_SECRET: process.env.CONTROL_PLANE_SECRET,
    DOC_SIGNING_SECRET: process.env.DOC_SIGNING_SECRET,
  };
  process.env.NODE_ENV = 'production';
  delete process.env.CONTROL_PLANE_INTERNAL_SECRET;
  delete process.env.CONTROL_PLANE_SECRET;
  delete process.env.DOC_SIGNING_SECRET;
  clearGatewayKeyCache();
  clearRbacPolicyCache();

  try {
    await assert.rejects(
      () => verifyGatewayKey('rlk_gw_prod_missing_secret', { fetchImpl: async () => new Response('{}', { status: 200 }) }),
      /CONTROL_PLANE_INTERNAL_SECRET|secret/i
    );
    await assert.rejects(
      () => evaluateRbacAccess({ userId: 'u1', toolCategory: 'read', fetchImpl: async () => new Response('{}', { status: 200 }) }),
      /CONTROL_PLANE_INTERNAL_SECRET|secret/i
    );
    await assert.rejects(
      () => recordRunLedgerEntry({ userId: 'u1', actionType: 'x', target: 'y', fetchImpl: async () => new Response('{}', { status: 200 }) }),
      /CONTROL_PLANE_INTERNAL_SECRET|secret/i
    );
    await assert.rejects(
      () => fetchRunLedgerEntry('run_1', { fetchImpl: async () => new Response('{}', { status: 200 }) }),
      /CONTROL_PLANE_INTERNAL_SECRET|secret/i
    );
    await assert.rejects(
      () => resolveExternalCredential({ userId: 'u1', provider: 'openai', fetchImpl: async () => new Response('{}', { status: 200 }) }),
      /CONTROL_PLANE_INTERNAL_SECRET|secret/i
    );
    assert.throws(() => signDocumentToken('12345678-1234-1234-1234-1234567890ab', Date.now() + 1000), /DOC_SIGNING_SECRET|secret/i);
  } finally {
    for (const [k, v] of Object.entries(savedEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
});

// Network guard — IP classification and anti-rebinding

test('ModelPolicyGuard callChatPreflight usa GET con reserve/referenceId y settleQuotaReservation reembolsa en POST', async () => {
  const prevSecret = process.env.CONTROL_PLANE_INTERNAL_SECRET;
  process.env.CONTROL_PLANE_INTERNAL_SECRET = 'test-internal-secret-1234567890123456';
  const calls = [];
  const fakeFetch = async (url, opts) => {
    calls.push({ url: String(url), method: opts.method, headers: opts.headers, body: opts.body });
    return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'content-type': 'application/json' } });
  };
  try {
    const guard = new ModelPolicyGuard({ fetchClient: fakeFetch });
    await guard.callChatPreflight({
      authHeader: 'Bearer test-jwt',
      maxTokens: 256,
      reserve: true,
      referenceId: 'req_abc123',
    });
    await guard.settleQuotaReservation({
      authHeader: 'Bearer test-jwt',
      referenceId: 'req_abc123',
      actualTokens: 0,
    });
    await guard.consumeQuota({
      authHeader: 'Bearer test-jwt',
      tokens: 150,
      modelId: 'relic-test',
    });
    assert.equal(calls.length, 3);
    assert.equal(calls[0].method, 'GET');
    assert.match(calls[0].url, /\/api\/internal\/chat-preflight\?.*maxTokens=256.*reserve=true.*referenceId=req_abc123/);
    assert.equal(calls[0].headers['X-Internal-Secret'], 'test-internal-secret-1234567890123456');
    assert.equal(calls[1].method, 'POST');
    assert.match(calls[1].url, /\/api\/internal\/quota\/settle$/);
    assert.equal(calls[1].headers['X-Internal-Secret'], 'test-internal-secret-1234567890123456');
    assert.deepEqual(JSON.parse(calls[1].body), { referenceId: 'req_abc123', actualTokens: 0 });
    assert.equal(calls[2].method, 'POST');
    assert.match(calls[2].url, /\/api\/user\/quota\/consume$/);
    assert.equal(calls[2].headers['X-Internal-Secret'], 'test-internal-secret-1234567890123456');
    assert.deepEqual(JSON.parse(calls[2].body), { totalTokens: 150, modelId: 'relic-test' });
  } finally {
    if (prevSecret === undefined) delete process.env.CONTROL_PLANE_INTERNAL_SECRET;
    else process.env.CONTROL_PLANE_INTERNAL_SECRET = prevSecret;
  }
});

test('isBlockedIp bloquea CGNAT, multicast, reservadas e IPv4-mapped IPv6 decimal y hex', () => {
  const blocked = [
    '100.64.0.1',
    '100.127.255.254',
    '224.0.0.1',
    '239.255.255.250',
    '240.0.0.1',
    '255.255.255.255',
    '::ffff:127.0.0.1',
    '::ffff:7f00:1',
    '::ffff:7f00:0001',
    '::ffff:a9fe:a9fe',
    '::ffff:0a00:0001',
    '::ffff:c0a8:0101',
    '::ffff:6440:0001',
    '0:0:0:0:0:ffff:7f00:1',
    'ff02::1',
  ];
  for (const ip of blocked) {
    assert.equal(isBlockedIp(ip), true, `Expected ${ip} to be blocked`);
  }
  const allowed = ['8.8.8.8', '1.1.1.1', '93.184.216.34', '100.63.255.254', '100.128.0.1', '::ffff:0808:0808'];
  for (const ip of allowed) {
    assert.equal(isBlockedIp(ip), false, `Expected ${ip} to be allowed`);
  }
});

test('pingTool pasa IP literal validada a spawn y tcpLatencyProbe para evitar DNS rebinding', async () => {
  let spawnedArgs = null;
  const fakeSpawn = (cmd, args) => {
    spawnedArgs = { cmd, args };
    const child = new EventEmitter();
    child.stdout = new EventEmitter();
    child.stderr = new EventEmitter();
    queueMicrotask(() => child.emit('close', 0));
    return child;
  };
  let lookupCalls = 0;
  const lookupFn = async () => {
    lookupCalls += 1;
    return lookupCalls === 1
      ? [{ address: '93.184.216.34', family: 4 }]
      : [{ address: '127.0.0.1', family: 4 }];
  };

  const res = await pingTool(
    { host: 'rebind.example.com', count: 2 },
    { isAdmin: false, spawnFn: fakeSpawn, lookupFn }
  );
  assert.equal(res.status, 'done');
  assert.equal(lookupCalls, 1);
  assert.ok(spawnedArgs.args.includes('93.184.216.34'), `spawn args deben usar IP literal: ${JSON.stringify(spawnedArgs.args)}`);
  assert.ok(!spawnedArgs.args.includes('rebind.example.com'));

  let connectedHost = null;
  const fakeSpawnEnoent = () => {
    const child = new EventEmitter();
    child.stdout = new EventEmitter();
    child.stderr = new EventEmitter();
    queueMicrotask(() => {
      const err = new Error('ENOENT');
      err.code = 'ENOENT';
      child.emit('error', err);
    });
    return child;
  };
  const fakeConnect = ({ host }) => {
    connectedHost = host;
    const sock = new EventEmitter();
    sock.setTimeout = () => {};
    sock.destroy = () => {};
    queueMicrotask(() => sock.emit('connect'));
    return sock;
  };
  lookupCalls = 0;
  const tcpRes = await pingTool(
    { host: 'rebind.example.com', count: 1 },
    { isAdmin: false, spawnFn: fakeSpawnEnoent, connectFn: fakeConnect, lookupFn }
  );
  assert.equal(tcpRes.status, 'done');
  assert.equal(connectedHost, '93.184.216.34');
});

test('readFileTool limita tamaño máximo y networkAdminTools reutiliza isBlockedIp', async () => {
  await withTempDir(async (dir) => {
    const big = path.join(dir, 'big.txt');
    await fs.writeFile(big, Buffer.alloc(5 * 1024 * 1024 + 10, 'z'));
    const res = await readFileTool({ path: 'big.txt' }, { allowedPaths: [dir] });
    assert.equal(res.status, 'error');
  });

  await assert.rejects(
    () => validateAndGuardHost('::ffff:7f00:1', { isAdmin: false }),
    (err) => err.code === 'ERR_SSRF_BLOCKED'
  );
  const scanRes = await portScanTool({ host: '100.64.0.1', ports: '1' }, { allowPublic: false });
  assert.notEqual(scanRes.status, 'approval_required');
  const sshRes = await sshTool({ host: '::ffff:7f00:1', user: 'root', command: 'echo ok' }, { allowPrivateAuto: false });
  assert.equal(sshRes.status, 'approval_required');
});
