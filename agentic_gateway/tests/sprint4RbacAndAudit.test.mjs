import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateRbacAccess, clearRbacPolicyCache } from '../services/auth/rbacPolicyGuard.mjs';

test('rbacPolicyGuard - deniega shell/network por defecto para user/operator y permite read/write autorizados', async () => {
  clearRbacPolicyCache();
  const mockFetch = async (_url, opts) => {
    const body = JSON.parse(opts.body);
    if (body.userId === 'usr_basic' && body.toolCategory === 'shell') {
      return new Response(JSON.stringify({ allowed: false, code: 'RBAC_TOOL_DENIED', reason: 'shell denied' }), { status: 200 });
    }
    if (body.userId === 'usr_basic' && body.modelId === 'restricted-model') {
      return new Response(JSON.stringify({ allowed: false, code: 'RBAC_MODEL_DENIED', reason: 'model denied' }), { status: 200 });
    }
    return new Response(JSON.stringify({ allowed: true, role: 'operator' }), { status: 200 });
  };

  const deniedShell = await evaluateRbacAccess({
    userId: 'usr_basic',
    userRole: 'user',
    toolName: 'run_shell',
    toolCategory: 'shell',
    fetchImpl: mockFetch,
  });
  assert.equal(deniedShell.allowed, false);
  assert.equal(deniedShell.status, 403);
  assert.equal(deniedShell.code, 'RBAC_TOOL_DENIED');

  const deniedModel = await evaluateRbacAccess({
    userId: 'usr_basic',
    userRole: 'user',
    modelId: 'restricted-model',
    fetchImpl: mockFetch,
  });
  assert.equal(deniedModel.allowed, false);
  assert.equal(deniedModel.status, 403);
  assert.equal(deniedModel.code, 'RBAC_MODEL_DENIED');

  const okWrite = await evaluateRbacAccess({
    userId: 'usr_op',
    userRole: 'operator',
    toolName: 'write_file',
    toolCategory: 'write',
    fetchImpl: mockFetch,
  });
  assert.equal(okWrite.allowed, true);
});

test('rbacPolicyGuard - caché corta 15s e invalidación limpia con clearRbacPolicyCache', async () => {
  clearRbacPolicyCache();
  let calls = 0;
  const mockFetch = async () => {
    calls += 1;
    return new Response(JSON.stringify({ allowed: true, role: 'user' }), { status: 200 });
  };

  await evaluateRbacAccess({ userId: 'usr_c', userRole: 'user', toolCategory: 'read', fetchImpl: mockFetch });
  await evaluateRbacAccess({ userId: 'usr_c', userRole: 'user', toolCategory: 'read', fetchImpl: mockFetch });
  assert.equal(calls, 1);

  clearRbacPolicyCache('usr_c');
  await evaluateRbacAccess({ userId: 'usr_c', userRole: 'user', toolCategory: 'read', fetchImpl: mockFetch });
  assert.equal(calls, 2);
});
