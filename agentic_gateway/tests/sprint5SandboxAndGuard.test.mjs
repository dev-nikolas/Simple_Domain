import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { validateSandboxedPath } from '../services/fs/sandboxPathGuard.mjs';
import { requestOrVerifyActionApproval } from '../services/guard/actionGuardService.mjs';

test('sandboxPathGuard - bloquea traversal, symlinks externos y rutas sensibles (403 SANDBOX_PATH_VIOLATION)', async () => {
  const tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'relic-sbx-'));
  const outsideFile = path.join(os.tmpdir(), `outside-${Date.now()}.txt`);
  await fs.writeFile(outsideFile, 'secret', 'utf8');
  const symlinkPath = path.join(tmpRoot, 'escape-link');
  await fs.symlink(outsideFile, symlinkPath);

  const okFile = validateSandboxedPath(path.join(tmpRoot, 'src/index.ts'), { allowedRoots: [tmpRoot] });
  assert.equal(okFile.ok, true);

  for (const badTarget of [
    path.join(tmpRoot, '../etc/passwd'),
    symlinkPath,
    path.join(tmpRoot, '.env'),
    path.join(tmpRoot, '.env.production'),
    path.join(tmpRoot, '.git/hooks/pre-commit'),
    path.join(tmpRoot, '.ssh/id_ed25519'),
    path.join(tmpRoot, 'certs/server.pem'),
  ]) {
    const res = validateSandboxedPath(badTarget, { allowedRoots: [tmpRoot] });
    assert.equal(res.ok, false, `Expected block for ${badTarget}`);
    assert.equal(res.status, 403);
    assert.equal(res.code, 'SANDBOX_PATH_VIOLATION');
  }

  await fs.rm(tmpRoot, { recursive: true, force: true });
  await fs.rm(outsideFile, { force: true });
});

test('actionGuardService - ciclo pending_approval -> rejected -> approved', async () => {
  let state = 'pending_approval';
  const mockFetch = async (url) => {
    if (String(url).includes('/api/internal/run-ledger/record')) {
      return new Response(JSON.stringify({
        id: 'run_123',
        status: 'pending_approval',
        diffPreview: '--- a/file\n+++ b/file',
      }), { status: 201 });
    }
    return new Response(JSON.stringify({
      id: 'run_123',
      status: state,
      diffPreview: '--- a/file\n+++ b/file',
      rejectionReason: 'No autorizado',
    }), { status: 200 });
  };

  const first = await requestOrVerifyActionApproval({
    userId: 'usr_1',
    actionType: 'fs_patch_apply',
    target: 'src/app.ts',
    diffPreview: '--- a/file\n+++ b/file',
    rollbackAvailable: true,
    rollbackRef: 'wt_1',
    fetchImpl: mockFetch,
  });
  assert.equal(first.allowed, false);
  assert.equal(first.code, 'ACTION_APPROVAL_REQUIRED');
  assert.equal(first.approvalId, 'run_123');

  state = 'rejected';
  const rejected = await requestOrVerifyActionApproval({
    approvalId: 'run_123',
    fetchImpl: mockFetch,
  });
  assert.equal(rejected.allowed, false);
  assert.equal(rejected.status, 403);
  assert.equal(rejected.code, 'ACTION_REJECTED');

  state = 'approved';
  const approved = await requestOrVerifyActionApproval({
    approvalId: 'run_123',
    fetchImpl: mockFetch,
  });
  assert.equal(approved.allowed, true);
});
