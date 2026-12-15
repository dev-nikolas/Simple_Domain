import test from 'node:test';
import assert from 'node:assert/strict';
import { buildEnvironmentGrounding } from '../services/chat/environmentGrounding.mjs';
import { buildImmutableSystemPrompt } from '../services/chat/toolCallHelpers.mjs';

test('el grounding incluye host, IP real y workspace', () => {
  const block = buildEnvironmentGrounding({
    allowedPaths: ['/app/relic_project/asignada', '/app/relic_project/tools'],
    activeWorkspaceRoot: '/app/relic_project/asignada',
    toolNames: ['ping', 'read_file', 'ls'],
    toolProfile: 'AGENT_TOOLS',
    engineUrl: 'http://relic_engine_local:8080',
    activeModelId: 'qwen2.5-coder-1.5b',
    userRole: 'admin',
  });
  assert.match(block, /## ENTORNO REAL/);
  assert.match(block, /Workspace activo: \/app\/relic_project\/asignada/);
  assert.match(block, /Rutas permitidas: \/app\/relic_project\/asignada, \/app\/relic_project\/tools/);
  assert.match(block, /Herramientas activas \(3\): ping, read_file, ls/);
  assert.match(block, /Motor de inferencia: http:\/\/relic_engine_local:8080/);
  assert.match(block, /Rol del usuario: admin/);
  // Al menos un dato de host: hostname no vacío o una IPv4 de interfaz.
  assert.match(block, /- Host: \S/);
  assert.ok(/(\d{1,3}\.){3}\d{1,3}|proceso en el host|en (Docker|container)/.test(block));
});

test('sin herramientas dice explícitamente que no puede ejecutar nada', () => {
  const block = buildEnvironmentGrounding({
    allowedPaths: ['/work'],
    activeWorkspaceRoot: '/work',
    toolNames: [],
    toolProfile: 'CHAT_NO_TOOLS',
  });
  assert.match(block, /Herramientas activas: ninguna en este turno/);
  assert.match(block, /no puedes ejecutar comandos/);
});

test('prohíbe inventar datos del entorno', () => {
  const block = buildEnvironmentGrounding({ allowedPaths: ['/work'], activeWorkspaceRoot: '/work' });
  assert.match(block, /No inventes IPs, rutas, versiones, nombres de host ni salidas de comandos/);
});

test('el bloque es estable y acotado (no crece con herramientas repetidas)', () => {
  const args = {
    allowedPaths: ['/work'],
    activeWorkspaceRoot: '/work',
    toolNames: ['ping', 'ls'],
    toolProfile: 'AGENT_TOOLS',
  };
  assert.equal(buildEnvironmentGrounding(args), buildEnvironmentGrounding(args));
  assert.ok(buildEnvironmentGrounding(args).length < 1400, 'el bloque debe ser compacto');

  const many = Array.from({ length: 200 }, (_, i) => `tool_${i}`);
  const block = buildEnvironmentGrounding({ ...args, toolNames: many });
  assert.match(block, /Herramientas activas \(60\)/);
});

test('buildImmutableSystemPrompt inyecta el grounding y la lista de tools', () => {
  const prompt = buildImmutableSystemPrompt({
    modelSettings: {},
    activeModelId: 'qwen2.5-coder-1.5b',
    toolProfile: 'AGENT_TOOLS',
    enabledToolsCount: 2,
    enabledToolNames: ['read_file', 'write_file'],
    allowedPaths: ['/app/relic_project/asignada'],
    activeWorkspaceRoot: '/app/relic_project/asignada',
    userRole: 'user',
    engineUrl: 'http://127.0.0.1:8080',
  });
  assert.match(prompt, /## ENTORNO REAL/);
  assert.match(prompt, /Herramientas activas \(2\): read_file, write_file/);
  assert.match(prompt, /Workspace activo: \/app\/relic_project\/asignada/);
  // El grounding va antes de las reglas de seguridad/verificación (que quedan al final).
  assert.ok(prompt.indexOf('## ENTORNO REAL') < prompt.indexOf('SECURITY POLICY'));
});

test('sin tools el system prompt no anuncia herramientas disponibles', () => {
  const prompt = buildImmutableSystemPrompt({
    modelSettings: {},
    activeModelId: 'relic_core',
    toolProfile: 'CHAT_NO_TOOLS',
    enabledToolsCount: 0,
    enabledToolNames: [],
    allowedPaths: ['/app'],
    activeWorkspaceRoot: '/app',
  });
  assert.match(prompt, /Herramientas activas: ninguna en este turno/);
  assert.match(prompt, /NO TOOL ACCESS/);
  assert.doesNotMatch(prompt, /Herramientas activas \(/);
});
