import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectHuggingFaceModel, parseHuggingFaceRepoId } from '../services/models/hfInspector.mjs';
import {
  classifyShellCommand,
  executeShellTool,
  isShellEnabled,
  resolveShellApproval,
} from '../tools/shellExecutor.mjs';

test('hfInspector - usa ?blobs=true para calcular tamaño real y rechaza URLs no-HF', async () => {
  assert.equal(parseHuggingFaceRepoId('https://github.com/user/repo'), null);
  assert.equal(parseHuggingFaceRepoId('git clone https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct'), 'Qwen/Qwen2.5-1.5B-Instruct');

  const nonHf = await inspectHuggingFaceModel('https://github.com/user/repo');
  assert.equal(nonHf.isHuggingFace, false);

  let requestedUrl = '';
  const fakeFetch = async (url) => {
    requestedUrl = url;
    return {
      ok: true,
      status: 200,
      json: async () => ({
        author: 'Qwen',
        pipeline_tag: 'text-generation',
        downloads: 12345,
        likes: 99,
        tags: ['qwen2', 'license:apache-2.0'],
        siblings: [
          { rfilename: 'model.safetensors', size: 2 * 1024 ** 3 },
          { rfilename: 'config.json', size: 1024 },
        ],
      }),
    };
  };

  const info = await inspectHuggingFaceModel('Qwen/Qwen2.5-1.5B-Instruct', { fetchImpl: fakeFetch });
  assert.ok(requestedUrl.endsWith('?blobs=true'), `URL debe incluir ?blobs=true, recibido: ${requestedUrl}`);
  assert.equal(info.isHuggingFace, true);
  assert.equal(info.totalGB, 2);
  assert.equal(info.license, 'apache-2.0');
  assert.equal(info.compatibility.family, 'Qwen2');
});

test('shellExecutor - política de 3 niveles + interruptor RELIC_ENABLE_SHELL', async () => {
  // Nivel 1: lectura automática
  assert.equal(classifyShellCommand('git status').tier, 1);
  assert.equal(classifyShellCommand('curl http://127.0.0.1:3000/health').tier, 1);
  assert.equal(classifyShellCommand('echo hola').tier, 1);

  // Nivel 2: encadenamiento o escritura -> requiere aprobación
  assert.equal(classifyShellCommand('echo a && echo b').tier, 2);
  assert.equal(classifyShellCommand('rm temp.txt').tier, 2);
  assert.equal(classifyShellCommand('git reset --hard').tier, 2);

  // Nivel 3: bloqueo duro
  assert.equal(classifyShellCommand('rm -rf /').tier, 3);
  assert.equal(classifyShellCommand('shutdown /s').tier, 3);
  assert.equal(classifyShellCommand('cat ../../secret.txt').tier, 3);

  // Interruptor Azure/Producción
  assert.equal(isShellEnabled({ RELIC_ENABLE_SHELL: 'false' }), false);
  assert.equal(isShellEnabled({ NODE_ENV: 'production' }), false);
  assert.equal(isShellEnabled({ NODE_ENV: 'production', RELIC_ENABLE_SHELL: 'true' }), true);

  const disabledRes = await executeShellTool('echo hola', { env: { RELIC_ENABLE_SHELL: 'false' } });
  assert.equal(disabledRes.code, 'ERR_SHELL_DISABLED');

  // Flujo Nivel 2: pedir aprobación y rechazar
  const pending = await executeShellTool('echo a && echo b', { env: { RELIC_ENABLE_SHELL: 'true' } });
  assert.equal(pending.status, 'approval_required');
  assert.ok(pending.approvalId);
  const rejected = await resolveShellApproval(pending.approvalId, false, { env: { RELIC_ENABLE_SHELL: 'true' } });
  assert.equal(rejected.status, 'rejected');
});
