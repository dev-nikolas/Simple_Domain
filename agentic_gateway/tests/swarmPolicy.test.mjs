import test from 'node:test';
import assert from 'node:assert/strict';
import { SpecialistSelector, LEVEL_A, LEVEL_B } from '../services/chat/SpecialistSelector.mjs';

test('SpecialistSelector elige Nivel A para tarea corta/simple', () => {
  const selector = new SpecialistSelector();
  const d = selector.decide({
    text: 'Formatea este JSON y corrige ortografía',
    prompt: 'Formatea este JSON y corrige ortografía',
  });
  assert.equal(d.level, LEVEL_A);
  assert.ok(d.reason);
  assert.equal(d.constraints.read_only, true);
});

test('SpecialistSelector elige Nivel B para contexto grande y fuerza cache_policy no-insert', () => {
  const selector = new SpecialistSelector();
  const d = selector.decide({
    prompt: 'Analiza este documento',
    context_notes: 'x'.repeat(7000),
    doc_refs: ['a.pdf', 'b.pdf', 'c.pdf'],
    domain: 'docs',
  });
  assert.equal(d.level, LEVEL_B);
  assert.match(d.reason, /large_context|specialist_intent|domain_capability_match/);
  assert.equal(d.constraints.cache_policy, 'no-insert');
});

test('SpecialistSelector elige especialista por capability/tag y respeta metadatos', () => {
  const selector = new SpecialistSelector({
    modelMetas: [
      { slug: 'general-local', capabilities: ['chat'], tags: ['general'], policy: { allowed_tools: [], local_only: true } },
      { slug: 'legal-pro', capabilities: ['legal', 'long_context'], tags: ['specialist'], policy: { allowed_tools: [], local_only: true } },
    ],
  });
  const d = selector.decide({
    prompt: 'Revisa este contrato legal y extrae riesgos',
    context_notes: 'contrato largo '.repeat(600),
    domain: 'legal',
  });
  assert.equal(d.level, LEVEL_B);
  assert.equal(d.specialist_model_id, 'legal-pro');
  assert.ok(Array.isArray(d.required_capabilities));
  assert.equal(d.constraints.cache_policy, 'no-insert');
});
