import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { RelicFileExplorerService, isInsideRoot } from '../services/fs/RelicFileExplorerService.mjs';
import { lsTool, readFileTool, findPathTool } from '../tools/namedTools.mjs';
import { resolveAllowedPath, writeFileTool } from '../tools/fileTools.mjs';
import { ModelPolicyGuard } from '../services/chat/ModelPolicyGuard.mjs';
import { createRouter } from '../routes/router.mjs';

function createMockRes() {
  return {
    statusCode: 200,
    headers: {},
    body: '',
    setHeader(key, val) { this.headers[key.toLowerCase()] = val; },
    writeHead(code, hdrs) {
      this.statusCode = code;
      if (hdrs) Object.entries(hdrs).forEach(([k, v]) => { this.headers[k.toLowerCase()] = v; });
    },
    end(chunk) { this.body = chunk ? String(chunk) : ''; },
  };
}

function createJsonReq(method, url, body = null, headers = {}) {
  const req = new EventEmitter();
  req.method = method;
  req.url = url;
  req.headers = { host: '127.0.0.1:4000', ...headers };
  req.socket = { remoteAddress: '127.0.0.1' };
  setTimeout(() => {
    if (body !== null) req.emit('data', Buffer.from(JSON.stringify(body), 'utf8'));
    req.emit('end');
  }, 5);
  return req;
}

test('RelicFileExplorerService - aislamiento de usuario no-admin y rechazo de symlink escape (403)', async () => {
  const tmpBase = await fs.mkdtemp(path.join(os.tmpdir(), 'relic-fs-test-'));
  try {
    const workspacesRoot = path.join(tmpBase, 'workspaces');
    const outsideDir = path.join(tmpBase, 'outside_secret');
    await fs.mkdir(workspacesRoot, { recursive: true });
    await fs.mkdir(outsideDir, { recursive: true });
    await fs.writeFile(path.join(outsideDir, 'secret.txt'), 'TOP_SECRET', 'utf8');

    const explorer = new RelicFileExplorerService({
      workspacesRoot,
      adminVpsRoots: [outsideDir, workspacesRoot],
    });

    const userA = { id: 'user_alpha', role: 'user' };
    const userB = { id: 'user_beta', role: 'user' };

    const sandboxA = await explorer.ensureUserSandbox(userA.id);
    const sandboxB = await explorer.ensureUserSandbox(userB.id);
    assert.ok(isInsideRoot(sandboxA, await fs.realpath(workspacesRoot)));
    assert.notEqual(sandboxA, sandboxB);

    // Crear carpeta y archivo dentro de sandboxA
    const created = await explorer.createFolder({ user: userA, parentPath: sandboxA, name: 'proyectos' });
    assert.ok(isInsideRoot(created.path, sandboxA));

    // Symlink escape dentro de sandboxA apuntando a outsideDir
    const escapeLink = path.join(sandboxA, 'escape_link');
    await fs.symlink(outsideDir, escapeLink, 'dir');

    await assert.rejects(
      () => explorer.browse({ user: userA, requestedPath: escapeLink }),
      (err) => err.statusCode === 403 && err.code === 'ERR_PATH_FORBIDDEN'
    );

    // No puede navegar al sandbox de userB
    await assert.rejects(
      () => explorer.browse({ user: userA, requestedPath: sandboxB }),
      (err) => err.statusCode === 403 && err.code === 'ERR_PATH_FORBIDDEN'
    );

    // No puede crear carpeta con traversal
    await assert.rejects(
      () => explorer.createFolder({ user: userA, parentPath: sandboxA, name: '../evil' }),
      (err) => err.statusCode === 400 && err.code === 'ERR_INVALID_FOLDER_NAME'
    );
  } finally {
    await fs.rm(tmpBase, { recursive: true, force: true });
  }
});

test('RelicFileExplorerService - admin navega ADMIN_VPS_ROOTS, oculta .git/node_modules/.env* y rechaza fuera de raíces (403)', async () => {
  const tmpBase = await fs.mkdtemp(path.join(os.tmpdir(), 'relic-fs-admin-'));
  try {
    const adminRoot = path.join(tmpBase, 'relic_project');
    const forbiddenDir = path.join(tmpBase, 'forbidden');
    await fs.mkdir(path.join(adminRoot, 'src'), { recursive: true });
    await fs.mkdir(path.join(adminRoot, '.git'), { recursive: true });
    await fs.mkdir(path.join(adminRoot, 'node_modules'), { recursive: true });
    await fs.writeFile(path.join(adminRoot, '.env.local'), 'SECRET=1', 'utf8');
    await fs.writeFile(path.join(adminRoot, 'README.md'), '# RELIC', 'utf8');
    await fs.mkdir(forbiddenDir, { recursive: true });

    const explorer = new RelicFileExplorerService({
      workspacesRoot: path.join(tmpBase, 'workspaces'),
      adminVpsRoots: [path.join(tmpBase, 'missing_dir'), adminRoot],
    });

    const adminUser = { id: 'admin_1', role: 'admin' };
    const listing = await explorer.browse({ user: adminUser });
    assert.equal(listing.currentPath, await fs.realpath(adminRoot));
    assert.equal(listing.sandboxRoot, null);
    assert.equal(listing.roots.length, 1);

    const names = listing.items.map((i) => i.name);
    assert.deepEqual(names, ['src', 'README.md']);
    assert.equal(listing.items[0].isDirectory, true);
    assert.equal(listing.items[1].isDirectory, false);

    await assert.rejects(
      () => explorer.browse({ user: adminUser, requestedPath: forbiddenDir }),
      (err) => err.statusCode === 403 && err.code === 'ERR_PATH_FORBIDDEN'
    );
  } finally {
    await fs.rm(tmpBase, { recursive: true, force: true });
  }
});

test('Hardening tools - lsTool, readFileTool y findPathTool bloquean allowedPaths vacío incluso sin requireAllowedPaths', async () => {
  const lsRes = await lsTool({ path: '.' }, { allowedPaths: [] });
  assert.equal(lsRes.status, 'error');
  assert.equal(lsRes.code, 'NO_ALLOWED_PATHS');

  const readRes = await readFileTool({ path: 'package.json' }, { allowedPaths: [] });
  assert.equal(readRes.status, 'error');
  assert.equal(readRes.code, 'NO_ALLOWED_PATHS');

  const findRes = await findPathTool({ name: 'package' }, { allowedPaths: [] });
  assert.equal(findRes.status, 'error');
  assert.equal(findRes.code, 'NO_ALLOWED_PATHS');
});

test('Hardening tools - resolveAllowedPath, writeFileTool y readFileTool rechazan symlink escape', async () => {
  const tmpBase = await fs.mkdtemp(path.join(os.tmpdir(), 'relic-tool-symlink-'));
  try {
    const sandbox = path.join(tmpBase, 'sandbox');
    const outside = path.join(tmpBase, 'outside');
    await fs.mkdir(sandbox, { recursive: true });
    await fs.mkdir(outside, { recursive: true });
    await fs.writeFile(path.join(outside, 'secret.txt'), 'SECRET', 'utf8');
    const linkDir = path.join(sandbox, 'link_out');
    await fs.symlink(outside, linkDir, 'dir');

    const check = await resolveAllowedPath(path.join(linkDir, 'new.txt'), [sandbox]);
    assert.ok(check.error);

    const writeRes = await writeFileTool({ path: path.join(linkDir, 'pwn.txt'), content: 'x' }, { allowedPaths: [sandbox] });
    assert.equal(writeRes.status, 'error');

    const readRes = await readFileTool({ path: path.join(linkDir, 'secret.txt') }, { allowedPaths: [sandbox] });
    assert.equal(readRes.status, 'error');
  } finally {
    await fs.rm(tmpBase, { recursive: true, force: true });
  }
});

test('ModelPolicyGuard - fuerza effectiveSettings.allowedPaths al sandbox del usuario no-admin', async () => {
  const tmpBase = await fs.mkdtemp(path.join(os.tmpdir(), 'relic-policy-sandbox-'));
  const prevWorkspaces = process.env.RELIC_WORKSPACES_DIR;
  process.env.RELIC_WORKSPACES_DIR = tmpBase;
  try {
    const guard = new ModelPolicyGuard({
      modelRegistryStore: { readRegistry: async () => ({ activeModelId: 'test-model' }) },
      fetchClient: async (url) => {
        if (String(url).includes('/api/user/config')) {
          return {
            ok: true,
            status: 200,
            json: async () => ({ role: 'user', enableRelicAgent: true }),
          };
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({ enabledModels: ['test-model'] }),
        };
      },
    });

    const auth = await guard.authorizeAndResolveSettings({
      req: { headers: { authorization: 'Bearer tok_test', 'x-user-id': 'user_42' } },
      payload: { model: 'test-model' },
    });
    assert.equal(auth.allowed, true);
    assert.equal(auth.userRole, 'user');
    assert.equal(auth.effectiveSettings.allowedPaths.length, 1);
    assert.equal(
      auth.effectiveSettings.allowedPaths[0],
      await fs.realpath(path.join(tmpBase, 'user_42'))
    );
  } finally {
    if (prevWorkspaces === undefined) delete process.env.RELIC_WORKSPACES_DIR;
    else process.env.RELIC_WORKSPACES_DIR = prevWorkspaces;
    await fs.rm(tmpBase, { recursive: true, force: true });
  }
});

test('Routes - /v1/fs/browse, /v1/fs/mkdir y /v1/system/pick-folder', async () => {
  const tmpBase = await fs.mkdtemp(path.join(os.tmpdir(), 'relic-fs-routes-'));
  const prevWorkspaces = process.env.RELIC_WORKSPACES_DIR;
  const prevUnauth = process.env.ALLOW_UNAUTH_SESSIONS_FOR_TEST;
  process.env.RELIC_WORKSPACES_DIR = tmpBase;
  process.env.ALLOW_UNAUTH_SESSIONS_FOR_TEST = '1';

  try {
    const router = createRouter({
      sessionStore: { getStats: () => ({}) },
      relicMemoryStore: { getAll: () => [] },
      mcpClient: { isAvailable: () => false, isInitialized: false, getTools: () => [] },
      allTools: [],
      executeTool: async () => ({ content: [], isError: false }),
    });

    // POST /v1/system/pick-folder
    const pickRes = createMockRes();
    await router(createJsonReq('POST', '/v1/system/pick-folder', {}), pickRes);
    assert.equal(pickRes.statusCode, 200);
    const pickBody = JSON.parse(pickRes.body);
    assert.equal(pickBody.path, null);
    assert.equal(pickBody.cancelled, true);
    assert.equal(pickBody.useWebExplorer, true);

    // POST /v1/fs/mkdir
    const mkdirRes = createMockRes();
    await router(createJsonReq('POST', '/v1/fs/mkdir', { name: 'mi_proyecto' }, { 'x-user-id': 'u_route' }), mkdirRes);
    assert.equal(mkdirRes.statusCode, 200);
    const mkdirBody = JSON.parse(mkdirRes.body);
    assert.equal(mkdirBody.ok, true);
    assert.equal(mkdirBody.name, 'mi_proyecto');

    // GET /v1/fs/browse
    const browseRes = createMockRes();
    await router(createJsonReq('GET', '/v1/fs/browse', null, { 'x-user-id': 'u_route' }), browseRes);
    assert.equal(browseRes.statusCode, 200);
    const browseBody = JSON.parse(browseRes.body);
    assert.equal(browseBody.ok, true);
    assert.ok(browseBody.items.some((i) => i.name === 'mi_proyecto' && i.isDirectory));
  } finally {
    if (prevWorkspaces === undefined) delete process.env.RELIC_WORKSPACES_DIR;
    else process.env.RELIC_WORKSPACES_DIR = prevWorkspaces;
    if (prevUnauth === undefined) delete process.env.ALLOW_UNAUTH_SESSIONS_FOR_TEST;
    else process.env.ALLOW_UNAUTH_SESSIONS_FOR_TEST = prevUnauth;
    await fs.rm(tmpBase, { recursive: true, force: true });
  }
});
