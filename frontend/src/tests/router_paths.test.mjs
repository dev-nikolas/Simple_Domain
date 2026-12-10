import test from 'node:test';
import assert from 'node:assert/strict';

import { normalizeAppPath } from '../utils/routerPaths.ts';

test('normalizeAppPath: ?c= respeta namespace /user (no debe forzar admin)', () => {
  assert.equal(normalizeAppPath('/user/chat', '?c=abc123'), '/user/c/abc123');
  assert.equal(normalizeAppPath('/user/models', '?c=xyz'), '/user/c/xyz');
});

test('normalizeAppPath: ?c= mantiene namespace /admin', () => {
  assert.equal(normalizeAppPath('/admin/chat', '?c=abc123'), '/admin/c/abc123');
});

test('normalizeAppPath: ruta desconocida cae a /home (fallback neutro), no a /admin', () => {
  assert.equal(normalizeAppPath('/ruta/inexistente', ''), '/home');
  assert.equal(normalizeAppPath('/admin/does-not-exist', ''), '/home');
});
