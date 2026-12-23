import test from 'node:test';
import assert from 'node:assert/strict';
import { buildEnvironmentGrounding, buildDynamicTurnContext } from '../services/chat/environmentGrounding.mjs';
import { buildImmutableSystemPrompt } from '../services/chat/toolCallHelpers.mjs';

test('el grounding inmutable es estable entre usuarios, workspaces y fechas', () => {
  const first = buildEnvironmentGrounding({
    allowedPaths: ['/app/workspace_a'],
    activeWorkspaceRoot: '/app/workspace_a',
    toolNames: ['ping', 'read_file', 'ls'],
    toolProfile: 'AGENT_TOOLS',
    engineUrl: 'http://relic_engine_local:8080',
    activeModelId: 'qwen2.5-coder-1.5b',
    userRole: 'admin',
    now: new Date('2026-01-01T00:00:00Z'),
  });
  const second = buildEnvironmentGrounding({
    allowedPaths: ['/app/workspace_b'],
    activeWorkspaceRoot: '/app/workspace_b',
    toolNames: ['ping'],
    toolProfile: 'AGENT_TOOLS',
    engineUrl: 'http://relic_engine_local:8080',
    activeModelId: 'qwen2.5-coder-1.5b',
    userRole: 'user',
    now: new Date('2026-12-31T23:59:59Z'),
  });
  assert.equal(first, second, 'El prefijo inmutable para Radix KV debe ser idéntico byte a byte');
  assert.match(first, /## ENTORNO REAL/);
  assert.match(first, /- Host: \S/);
  assert.match(first, /Motor de inferencia: http:\/\/relic_engine_local:8080/);
  assert.doesNotMatch(first, /Fecha:/);
  assert.doesNotMatch(first, /Workspace activo:/);
  assert.doesNotMatch(first, /Rol del usuario:/);
  assert.doesNotMatch(first, /Herramientas activas \(/);
});

test('buildDynamicTurnContext contiene los datos dinámicos de sesión y está acotado', () => {
  const ctx = buildDynamicTurnContext({
    allowedPaths: ['/app/relic_project/asignada', '/app/relic_project/tools'],
    activeWorkspaceRoot: '/app/relic_project/asignada',
    toolNames: ['ping', 'read_file', 'ls'],
    toolProfile: 'AGENT_TOOLS',
    engineUrl: 'http://relic_engine_local:8080',
    userRole: 'admin',
    now: new Date('2026-12-23T12:00:00Z'),
  });
  assert.match(ctx, /Workspace activo: \/app\/relic_project\/asignada/);
  assert.match(ctx, /Rutas permitidas: \/app\/relic_project\/asignada, \/app\/relic_project\/tools/);
  assert.match(ctx, /Herramientas activas \(3\): ping, read_file, ls/);
  assert.match(ctx, /Rol del usuario: admin/);
  assert.match(ctx, /2026-12-23/);

  const many = Array.from({ length: 200 }, (_, i) => `tool_${i}`);
  const capped = buildDynamicTurnContext({
    allowedPaths: ['/work'],
    activeWorkspaceRoot: '/work',
    toolNames: many,
    toolProfile: 'AGENT_TOOLS',
  });
  assert.match(capped, /Herramientas activas \(60\)/);
});

test('sin herramientas el contexto dinámico y el prompt prohíben simular ejecución', () => {
  const block = buildEnvironmentGrounding({
    allowedPaths: ['/work'],
    activeWorkspaceRoot: '/work',
    toolNames: [],
    toolProfile: 'CHAT_NO_TOOLS',
  });
  assert.match(block, /No inventes IPs, rutas, versiones, nombres de host ni salidas de comandos/);

  const prompt = buildImmutableSystemPrompt({
    modelSettings: {},
    activeModelId: 'relic_core',
    toolProfile: 'CHAT_NO_TOOLS',
    enabledToolsCount: 0,
    enabledToolNames: [],
    allowedPaths: ['/app'],
    activeWorkspaceRoot: '/app',
  });
  assert.match(prompt, /## ENTORNO REAL/);
  assert.match(prompt, /NO TOOL ACCESS/);
  assert.doesNotMatch(prompt, /Herramientas activas \(/);
  assert.ok(prompt.indexOf('## ENTORNO REAL') < prompt.indexOf('SECURITY POLICY'));
});

test('buildImmutableSystemPrompt no filtra rutas ni roles por usuario dentro del prefijo', () => {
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
  assert.doesNotMatch(prompt, /\/app\/relic_project\/asignada/);
  assert.doesNotMatch(prompt, /Rol del usuario:/);
  assert.ok(prompt.indexOf('## ENTORNO REAL') < prompt.indexOf('SECURITY POLICY'));
});
