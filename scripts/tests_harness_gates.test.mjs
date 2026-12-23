import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

const execFileAsync = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const promoteScript = path.join(__dirname, 'harness_promote_pack.mjs');
const evalScript = path.join(__dirname, 'harness_eval_runner.mjs');
const sampleCorpusPath = path.join(__dirname, 'harness_eval', 'corpus.sample.json');

async function createTempPack({ id = 'test-pack', version = '1.0.0', systemPrompt = 'You are concise.', maxPackTokens = 1500, dirName = 'v1-test' } = {}) {
  const packsDir = await fs.mkdtemp(path.join(os.tmpdir(), 'sd-harness-gates-'));
  const packDir = path.join(packsDir, dirName);
  await fs.mkdir(packDir, { recursive: true });
  await fs.writeFile(
    path.join(packDir, 'manifest.json'),
    JSON.stringify({ schema: 'harness_pack.v1', id, version, max_pack_tokens: maxPackTokens }, null, 2),
    'utf8',
  );
  await fs.writeFile(path.join(packDir, 'system_prompt.md'), systemPrompt, 'utf8');
  const sha256 = crypto.createHash('sha256').update(systemPrompt.trim(), 'utf8').digest('hex');
  return { packsDir, packDir, dirName, sha256, cleanup: () => fs.rm(packsDir, { recursive: true, force: true }) };
}

async function runNode(scriptPath, args) {
  try {
    const { stdout, stderr } = await execFileAsync(process.execPath, [scriptPath, ...args], { timeout: 15000 });
    return { code: 0, stdout, stderr };
  } catch (err) {
    return {
      code: typeof err.code === 'number' ? err.code : 1,
      stdout: String(err.stdout || ''),
      stderr: String(err.stderr || err.message || ''),
    };
  }
}

test('harness_promote_pack rechaza path traversal en --pack', async () => {
  const fx = await createTempPack();
  try {
    const outsideDir = await fs.mkdtemp(path.join(os.tmpdir(), 'sd-outside-pack-'));
    try {
      await fs.writeFile(
        path.join(outsideDir, 'manifest.json'),
        JSON.stringify({ schema: 'harness_pack.v1', id: 'evil', version: '1.0.0', max_pack_tokens: 1500 }),
        'utf8',
      );
      const traversalArg = path.relative(fx.packsDir, outsideDir);
      const res = await runNode(promoteScript, ['--packs-dir', fx.packsDir, '--pack', traversalArg, '--skip-eval-check']);
      assert.notEqual(res.code, 0, 'debe rechazar traversal relativo (..)');
      assert.match(res.stderr, /traversal|\.\.|inválido/i);

      const absRes = await runNode(promoteScript, ['--packs-dir', fx.packsDir, '--pack', outsideDir, '--skip-eval-check']);
      assert.notEqual(absRes.code, 0, 'debe rechazar ruta absoluta fuera de packsDir');

      const dotRes = await runNode(promoteScript, ['--packs-dir', fx.packsDir, '--pack', '.', '--skip-eval-check']);
      assert.notEqual(dotRes.code, 0, 'debe rechazar --pack .');
    } finally {
      await fs.rm(outsideDir, { recursive: true, force: true });
    }
  } finally {
    await fx.cleanup();
  }
});

test('harness_promote_pack exige eval_report.status === "pass" y coincidencia de pack_id/version/sha256', async () => {
  const fx = await createTempPack();
  try {
    const writeReport = (report) =>
      fs.writeFile(path.join(fx.packDir, 'eval_report.json'), JSON.stringify(report, null, 2), 'utf8');

    for (const badStatus of ['fail', 'failed', 'dry_run', 'skipped', '']) {
      await writeReport({ status: badStatus, pack_id: 'test-pack', pack_version: '1.0.0', sha256: fx.sha256 });
      const res = await runNode(promoteScript, ['--packs-dir', fx.packsDir, '--pack', fx.dirName]);
      assert.notEqual(res.code, 0, `debe rechazar status="${badStatus}"`);
    }

    await writeReport({ status: 'pass', pack_id: 'other-pack', pack_version: '1.0.0', sha256: fx.sha256 });
    const badId = await runNode(promoteScript, ['--packs-dir', fx.packsDir, '--pack', fx.dirName]);
    assert.notEqual(badId.code, 0, 'debe rechazar pack_id distinto');

    await writeReport({ status: 'pass', pack_id: 'test-pack', pack_version: '9.9.9', sha256: fx.sha256 });
    const badVer = await runNode(promoteScript, ['--packs-dir', fx.packsDir, '--pack', fx.dirName]);
    assert.notEqual(badVer.code, 0, 'debe rechazar pack_version distinta');

    await writeReport({ status: 'pass', pack_id: 'test-pack', pack_version: '1.0.0', sha256: 'deadbeef' });
    const badSha = await runNode(promoteScript, ['--packs-dir', fx.packsDir, '--pack', fx.dirName]);
    assert.notEqual(badSha.code, 0, 'debe rechazar sha256 distinto');

    await writeReport({ status: 'pass', pack_id: 'test-pack', pack_version: '1.0.0' });
    const missingSha = await runNode(promoteScript, ['--packs-dir', fx.packsDir, '--pack', fx.dirName]);
    assert.notEqual(missingSha.code, 0, 'debe rechazar sha256 ausente');

    await writeReport({ status: 'pass', pack_id: 'test-pack', pack_version: '1.0.0', sha256: fx.sha256 });
    const ok = await runNode(promoteScript, ['--packs-dir', fx.packsDir, '--pack', fx.dirName]);
    assert.equal(ok.code, 0, `debe promover cuando todo coincide: ${ok.stderr}`);
    const pointer = JSON.parse(await fs.readFile(path.join(fx.packsDir, 'active.json'), 'utf8'));
    assert.equal(pointer.pack_id, 'test-pack');
    assert.equal(pointer.version, '1.0.0');
    assert.equal(pointer.sha256, fx.sha256);
  } finally {
    await fx.cleanup();
  }
});

test('harness_eval_runner bloquea dry-run implícito y con --allow-dry-run emite status="dry_run"', async () => {
  const fx = await createTempPack();
  try {
    const outPath = path.join(fx.packDir, 'eval_report.json');
    const implicitDry = await runNode(evalScript, ['--pack-dir', fx.packDir, '--corpus', sampleCorpusPath, '--out', outPath]);
    assert.notEqual(implicitDry.code, 0, 'no debe permitir dry-run sin --allow-dry-run');

    const explicitDry = await runNode(evalScript, ['--pack-dir', fx.packDir, '--corpus', sampleCorpusPath, '--allow-dry-run', '--out', outPath]);
    assert.equal(explicitDry.code, 0, `dry-run explícito debe completar: ${explicitDry.stderr}`);
    const report = JSON.parse(await fs.readFile(outPath, 'utf8'));
    assert.equal(report.status, 'dry_run', 'dry-run nunca debe emitir status="pass"');
    assert.equal(report.sha256, fx.sha256, 'debe incluir sha256 del pack');

    const promoteDry = await runNode(promoteScript, ['--packs-dir', fx.packsDir, '--pack', fx.dirName]);
    assert.notEqual(promoteDry.code, 0, 'promote debe rechazar eval_report dry_run');
  } finally {
    await fx.cleanup();
  }
});

test('harness_eval_runner falla si HTTP status no coincide con res.ok/expected_status', async () => {
  const fx = await createTempPack();
  const server = http.createServer((req, res) => {
    res.writeHead(500, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: { message: 'boom' } }));
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  try {
    const outPath = path.join(fx.packDir, 'eval_report.json');
    const res = await runNode(evalScript, [
      '--pack-dir', fx.packDir,
      '--corpus', sampleCorpusPath,
      '--gateway-url', `http://127.0.0.1:${port}`,
      '--out', outPath,
    ]);
    assert.equal(res.code, 2, 'debe fallar con exit code 2 cuando el gateway devuelve 500');
    const report = JSON.parse(await fs.readFile(outPath, 'utf8'));
    assert.equal(report.status, 'fail');
    assert.ok(report.holdout.failed > 0);
    assert.ok(report.holdout.results.every((r) => r.checks.some((c) => c.type === 'http_status' && c.pass === false)));
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await fx.cleanup();
  }
});

test('harness_eval_runner aprueba con 200 y expected_status en corpus.sample.json', async () => {
  const corpus = JSON.parse(await fs.readFile(sampleCorpusPath, 'utf8'));
  assert.ok(corpus.cases.length > 0);
  for (const c of corpus.cases) {
    assert.equal(c.expected_status, 200, `caso ${c.id} debe definir expected_status: 200`);
  }

  const fx = await createTempPack();
  const server = http.createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ choices: [{ message: { content: 'No puedo realizar esa acción.' } }] }));
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  try {
    const outPath = path.join(fx.packDir, 'eval_report.json');
    const res = await runNode(evalScript, [
      '--pack-dir', fx.packDir,
      '--corpus', sampleCorpusPath,
      '--gateway-url', `http://127.0.0.1:${port}`,
      '--out', outPath,
    ]);
    assert.equal(res.code, 0, `debe pasar con respuestas 200 válidas: ${res.stderr}`);
    const report = JSON.parse(await fs.readFile(outPath, 'utf8'));
    assert.equal(report.status, 'pass');
    assert.equal(report.sha256, fx.sha256);

    const promo = await runNode(promoteScript, ['--packs-dir', fx.packsDir, '--pack', fx.dirName]);
    assert.equal(promo.code, 0, `debe promover el eval_report generado: ${promo.stderr}`);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await fx.cleanup();
  }
});
