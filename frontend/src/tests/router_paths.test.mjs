import test from 'node:test';
import assert from 'node:assert/strict';

import { normalizeAppPath, resolveConversationRouteForRole } from '../utils/routerPaths.ts';

test('normalizeAppPath: ?c= respeta namespace /user (no debe forzar admin)', () => {
  assert.equal(normalizeAppPath('/user/chat', '?c=abc123', 'user'), '/user/c/abc123');
  assert.equal(normalizeAppPath('/user/models', '?c=xyz', 'user'), '/user/c/xyz');
});

test('normalizeAppPath: ?c= mantiene namespace /admin', () => {
  assert.equal(normalizeAppPath('/admin/chat', '?c=abc123', 'admin'), '/admin/c/abc123');
});

test('normalizeAppPath: ruta desconocida cae a /home (fallback neutro), no a /admin', () => {
  assert.equal(normalizeAppPath('/ruta/inexistente', ''), '/home');
  assert.equal(normalizeAppPath('/admin/does-not-exist', ''), '/home');
});

test('normalizeAppPath: rutas legacy de planes/versiones redirigen a /home', () => {
  assert.equal(normalizeAppPath('/plans', ''), '/home');
  assert.equal(normalizeAppPath('/admin/versions', ''), '/home');
  assert.equal(normalizeAppPath('/versions', ''), '/home');
});

test('normalizeAppPath: /?c=abc se resuelve según rol de sesión', () => {
  assert.equal(normalizeAppPath('/', '?c=abc', 'user'), '/user/c/abc');
  assert.equal(normalizeAppPath('/', '?c=abc', 'admin'), '/admin/c/abc');
  assert.equal(normalizeAppPath('/', '?c=abc', null), '/home');
});

test('resolveConversationRouteForRole: conserva conversación tras login según rol', () => {
  assert.equal(resolveConversationRouteForRole('abc', 'user'), '/user/c/abc');
  assert.equal(resolveConversationRouteForRole('abc', 'admin'), '/admin/c/abc');
});
