/**
 * Test: colisión de artefactos entre mensajes (bug "contar.py" / bloque duplicado).
 * Ejecutar: node --test frontend/src/tests/artifact_collision.test.mjs
 *
 * Verifica que dos mensajes distintos con el mismo título/offset/lang producen
 * ids de bloque distintos y que el registro de artefactos no los mezcla.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const SRC = path.resolve(import.meta.dirname, '..');
const read = (rel) => fs.readFileSync(path.join(SRC, rel), 'utf8');

/** Mirror de la construcción de blockId en ChatMarkdownRenderer.tsx */
function buildBlockId(sourceKey, offset, lang) {
  return sourceKey ? `${sourceKey}:blk_${offset}_${lang}` : `blk_${offset}_${lang}`;
}

/** Mirror del reducer de registerArtifact en ArtifactContext.tsx */
function registerArtifact(prev, artifact) {
  const idx = prev.findIndex((a) => a.id === artifact.id);
  if (idx >= 0) {
    if (prev[idx].code === artifact.code && prev[idx].filename === artifact.filename) return prev;
    const next = [...prev];
    next[idx] = artifact;
    return next;
  }
  return [...prev, artifact];
}

test('dos mensajes distintos con mismo offset/lang producen blockIds distintos', () => {
  const offset = 0;
  const lang = 'python';
  const idMsg1 = buildBlockId('msg-1', offset, lang);
  const idMsg2 = buildBlockId('msg-2', offset, lang);

  assert.notEqual(idMsg1, idMsg2);
  assert.equal(idMsg1, 'msg-1:blk_0_python');
  assert.equal(idMsg2, 'msg-2:blk_0_python');
});

test('registro no mezcla artefactos de mensajes distintos aunque compartan nombre/código', () => {
  // Dos mensajes distintos generan el mismo "Contar/contar.py" en el mismo offset.
  const artifactMsg1 = {
    id: buildBlockId('msg-1', 0, 'python'),
    title: 'Contar',
    filename: 'contar.py',
    language: 'python',
    code: 'def contar():\n    for i in range(10):\n        print(i)\n\ncontar()\n',
    lineCount: 5,
  };
  const artifactMsg2 = {
    id: buildBlockId('msg-2', 0, 'python'),
    title: 'Contar',
    filename: 'contar.py',
    language: 'python',
    code: 'def contar():\n    for i in range(10):\n        print(i)\n\ncontar()\n',
    lineCount: 5,
  };

  let state = [];
  state = registerArtifact(state, artifactMsg1);
  state = registerArtifact(state, artifactMsg2);

  assert.equal(state.length, 2, 'deben existir 2 artefactos independientes');
  assert.equal(state[0].id, 'msg-1:blk_0_python');
  assert.equal(state[1].id, 'msg-2:blk_0_python');
  assert.equal(state[0].filename, 'contar.py');
  assert.equal(state[1].filename, 'contar.py');
  assert.notEqual(state[0].id, state[1].id);
});

test('solo el artefacto seleccionado queda activo (isActive derivado por id)', () => {
  const artifacts = [
    { id: 'msg-1:blk_0_python', title: 'Contar', filename: 'contar.py' },
    { id: 'msg-2:blk_0_python', title: 'Contar', filename: 'contar.py' },
  ];
  const activeArtifactId = 'msg-2:blk_0_python';
  const isOpen = true;

  const flags = artifacts.map((a) => ({ id: a.id, isActive: isOpen && activeArtifactId === a.id }));
  assert.deepEqual(flags, [
    { id: 'msg-1:blk_0_python', isActive: false },
    { id: 'msg-2:blk_0_python', isActive: true },
  ]);
});

test('streaming del mismo bloque (mismo id) actualiza en sitio, sin duplicar', () => {
  const id = buildBlockId('msg-1', 42, 'python');
  let state = [];
  state = registerArtifact(state, { id, title: 'Contar', filename: 'contar.py', code: 'def contar():\n    pass', lineCount: 2 });
  state = registerArtifact(state, { id, title: 'Contar', filename: 'contar.py', code: 'def contar():\n    for i in range(10):\n        print(i)', lineCount: 3 });

  assert.equal(state.length, 1);
  assert.equal(state[0].id, id);
  assert.match(state[0].code, /range\(10\)/);
});

test('el renderer usa sourceKey/messageId para el blockId (contrato de código)', () => {
  const renderer = read('components/chat/ChatMarkdownRenderer.tsx');
  const feed = read('views/ChatFeed.tsx');
  const ctx = read('components/artifacts/ArtifactContext.tsx');

  assert.match(renderer, /useArtifactSource/);
  assert.match(renderer, /messageId\?/);
  assert.match(renderer, /sourceKey/);
  assert.match(renderer, /artifactSource\s*\?\s*`\$\{artifactSource\}:blk_/);

  assert.match(feed, /ArtifactSourceProvider/);
  assert.match(feed, /sourceKey/);

  assert.match(ctx, /ArtifactSourceProvider/);
  assert.match(ctx, /useArtifactSource/);
});
