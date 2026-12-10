import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { HarnessPackLoader, filterToolsByHarnessPack } from '../services/harness/HarnessPackLoader.mjs';
import { buildRequestContext } from '../services/chat/toolCallHelpers.mjs';

async function makePack({ maxPackTokens = 1500, systemPrompt = 'SYSTEM BASE', toolGuidance = 'GUIDE', skillBody = 'SKILL' } = {}) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'hpack-'));
  const packDir = path.join(root, 'v1');
  await fs.mkdir(path.join(packDir, 'skills'), { recursive: true });
  await fs.writeFile(path.join(packDir, 'manifest.json'), JSON.stringify({
    schema: 'harness_pack.v1', id: 'test-pack', version: '1.0.0', max_pack_tokens: maxPackTokens,
  }, null, 2));
  await fs.writeFile(path.join(packDir, 'system_prompt.md'), systemPrompt);
  await fs.writeFile(path.join(packDir, 'tool_guidance.md'), toolGuidance);
  await fs.writeFile(path.join(packDir, 'skills', '00-skill.md'), `# Skill\n${skillBody}\n`);
  await fs.writeFile(path.join(packDir, 'guardrails.json'), JSON.stringify({ schema: 'harness_guardrails.v1', mode: 'restrict_only', tool_denylist: ['shell_exec'] }));
  await fs.writeFile(path.join(packDir, 'plugins_mcp.json'), JSON.stringify({ schema: 'harness_plugins_mcp.v1', mode: 'restrict_only', disabled_servers: [] }));
  await fs.writeFile(path.join(packDir, 'memory_policy.json'), JSON.stringify({ schema: 'harness_memory_policy.v1' }));
  await fs.writeFile(path.join(root, 'active.json'), JSON.stringify({ schema: 'harness_pack_pointer.v1', version: '1.0.0', pack_dir: 'v1' }));
  return { root, packDir };
}

test('filterToolsByHarnessPack deniega estrictamente por pack (sin habilitar)', () => {
  const tools = [
    { type: 'function', function: { name: 'ping', description: 'ok' } },
    { type: 'function', function: { name: 'shell_exec', description: 'nope' } },
  ];
  const out = filterToolsByHarnessPack(tools, { harnessPack: { guardrails: { tool_denylist: ['shell_exec'] }, pluginsMcp: {} } });
  assert.deepEqual(out.map(t => t.function.name), ['ping']);
});

test('HarnessPackLoader rechaza pack por max_pack_tokens', async () => {
  const { root } = await makePack({ maxPackTokens: 5, systemPrompt: 'A'.repeat(200) });
  const loader = new HarnessPackLoader({ enabled: true, packsDir: root, maxPackTokens: 1500 });
  const pack = await loader.load({ force: true });
  assert.equal(pack, null);
  assert.match(String(loader.getStatus().error || ''), /max_pack_tokens/);
});

test('buildRequestContext mantiene prefijo inmutable byte-a-byte al variar personalizaciones de usuario/memoria', async () => {
  const { root } = await makePack({ systemPrompt: 'SYSTEM BASE IMMUTABLE', toolGuidance: 'TOOL GUIDE IMMUTABLE', skillBody: 'SKILL IMMUTABLE' });
  const loader = new HarnessPackLoader({ enabled: true, packsDir: root, maxPackTokens: 1500 });
  const pack = await loader.load({ force: true });
  assert.ok(pack);

  const allTools = [{ type: 'function', function: { name: 'ping', description: 'Ping', parameters: { type: 'object', properties: { host: { type: 'string' } } } } }];

  const mk = (userOverride, mem) => buildRequestContext({
    prompt: 'hola',
    payload: { messages: [{ role: 'user', content: 'hola' }] },
    activeModelId: 'm1',
    modelSettings: {
      enableRelicAgent: false,
      harnessPackImmutable: pack.immutableBlock,
      harnessPackMemoryPolicy: pack.memoryPolicy,
      userSystemPromptOverride: userOverride,
    },
    memoryStore: { getSystemPromptMemoryContext: () => mem },
    allTools,
    userRole: 'user',
    harnessPack: pack,
  });

  const a = await mk('override A', '\n[MEMORIA]\n- A');
  const b = await mk('override B totalmente distinto', '\n[MEMORIA]\n- B cambió mucho');

  const sysA = String(a.finalMessages[0].content || '');
  const sysB = String(b.finalMessages[0].content || '');
  const prefix = String(pack.immutableBlock.text || '').trim();
  assert.ok(prefix.length > 0);
  assert.ok(sysA.startsWith(prefix));
  assert.ok(sysB.startsWith(prefix));
  // prefijo byte-a-byte idéntico
  assert.equal(sysA.slice(0, prefix.length), sysB.slice(0, prefix.length));
  // system message 1 es 100% estable (no muta por personalización/memoria)
  assert.equal(sysA, sysB);
  // la personalización dinámica va en un mensaje separado (no contamina prefijo estable)
  const dynA = a.finalMessages.find((m, i) => i > 0 && m.role === 'user' && String(m.content || '').includes('[Contexto dinámico de sesión]'));
  const dynB = b.finalMessages.find((m, i) => i > 0 && m.role === 'user' && String(m.content || '').includes('[Contexto dinámico de sesión]'));
  assert.ok(dynA, 'debe existir mensaje dinámico A');
  assert.ok(dynB, 'debe existir mensaje dinámico B');
  assert.match(String(dynA.content), /override A/);
  assert.match(String(dynB.content), /override B totalmente distinto/);
  assert.notEqual(String(dynA.content), String(dynB.content));
});
