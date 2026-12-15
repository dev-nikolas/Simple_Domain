import test from 'node:test';
import assert from 'node:assert/strict';
import { detectUnverifiedExecutionClaim } from '../services/chat/toolCallHelpers.mjs';

test('detecta una ejecución inventada cuando no hubo herramientas', () => {
  assert.equal(
    detectUnverifiedExecutionClaim('He ejecutado el script y no se encontraron puertos abiertos.', []),
    true,
  );
});

test('no marca la respuesta cuando hubo una herramienta real en el turno', () => {
  assert.equal(
    detectUnverifiedExecutionClaim('He ejecutado el script y no se encontraron puertos abiertos.', [
      { type: 'tool', name: 'relic_shell_exec' },
    ]),
    false,
  );
});

test('no marca explicaciones ni instrucciones normales', () => {
  assert.equal(
    detectUnverifiedExecutionClaim('Para ver los puertos abiertos usa `ss -ltnp`.', []),
    false,
  );
  assert.equal(
    detectUnverifiedExecutionClaim('Puedes crear el archivo con nano scan.py.', []),
    false,
  );
});
