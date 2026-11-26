import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fsp from 'node:fs/promises';
import {
  CartridgeService,
  validateCartridgeId,
  isLoraCompatible,
  GLOBAL_TOP_K,
  MAX_COMBINED_ROLE_PROMPT_CHARS,
  MAX_GLOBAL_CONTEXT_CHARS,
} from '../services/cartridges/cartridgeService.mjs';

test('CartridgeService - sanitización estricta de ID (^[a-z0-9_-]+$) bloquea path traversal', () => {
  assert.equal(validateCartridgeId('derecho_laboral-2026'), 'derecho_laboral-2026');
  assert.throws(() => validateCartridgeId('../etc/passwd'), /inválido/i);
  assert.throws(() => validateCartridgeId('Tema Con Espacios'), /inválido/i);
  assert.throws(() => validateCartridgeId('UPPERCASE'), /inválido/i);
});

test('CartridgeService - validación LoRA exige hidden_dim + num_layers (+ arch opcional)', () => {
  const lora = { file: 'adapter.lora.relic', hidden_dim: 1536, num_layers: 28, arch: 'qwen2' };
  assert.equal(isLoraCompatible(lora, { hiddenDim: 1536, numLayers: 28, arch: 'qwen2' }), true);
  // Mismo hidden_dim pero distinto num_layers -> rechazado
  assert.equal(isLoraCompatible(lora, { hiddenDim: 1536, numLayers: 36, arch: 'qwen2' }), false);
  // Mismo hidden_dim y num_layers pero distinta arquitectura -> rechazado
  assert.equal(isLoraCompatible(lora, { hiddenDim: 1536, numLayers: 28, arch: 'llama' }), false);
});

test('CartridgeService - PDF escaneado sin texto devuelve ActionableError 422', async () => {
  const tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'relic-cart-pdf-'));
  try {
    const svc = new CartridgeService({ modelsDir: tmpDir });
    await svc.createCartridge({ id: 'legal', name: 'Legal', role_prompt: 'Experto legal.' });
    const fakeScannedPdf = Buffer.from('%PDF-1.4\n1 0 obj << /Type /Page >> endobj\n%%EOF', 'latin1').toString('base64');

    await assert.rejects(
      () => svc.ingestDocument('legal', { filename: 'contrato_escaneado.pdf', base64Content: fakeScannedPdf }),
      (err) => {
        assert.equal(err.httpStatus, 422);
        assert.equal(err.code, 'ERR_EMPTY_OR_SCANNED_PDF');
        assert.ok(err.actionable && err.actionable.title.includes('OCR'));
        return true;
      }
    );
  } finally {
    await fsp.rm(tmpDir, { recursive: true, force: true });
  }
});

test('CartridgeService - tope global de contexto (Top-K global) al montar 3 cartuchos a la vez', async () => {
  const tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'relic-cart-budget-'));
  try {
    const svc = new CartridgeService({ modelsDir: tmpDir });
    for (const id of ['tema_a', 'tema_b', 'tema_c']) {
      await svc.createCartridge({ id, name: id, role_prompt: `Rol experto para ${id}. `.repeat(30) });
      await svc.ingestDocument(id, {
        filename: `${id}.md`,
        content: [
          `Párrafo 1 de ${id} sobre contrato laboral y seguridad social.`,
          `Párrafo 2 de ${id} sobre contrato laboral y despido injustificado.`,
          `Párrafo 3 de ${id} sobre contrato laboral y prestaciones.`,
        ].join('\n\n'),
      });
    }

    const res = await svc.buildGlobalContext(['tema_a', 'tema_b', 'tema_c'], 'contrato laboral');
    assert.ok(res.selectedChunks.length <= GLOBAL_TOP_K, `Esperado <= ${GLOBAL_TOP_K} chunks globales`);
    assert.ok(res.combinedRolePrompt.length <= MAX_COMBINED_ROLE_PROMPT_CHARS);
    assert.ok(res.contextBlock.length <= MAX_GLOBAL_CONTEXT_CHARS);
  } finally {
    await fsp.rm(tmpDir, { recursive: true, force: true });
  }
});
