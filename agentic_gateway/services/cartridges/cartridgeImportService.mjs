// Simple Domain — Importa adaptadores HF a cartuchos RELIC (.lora.relic) y moc_bank.json
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';

const DEFAULT_TOOL = process.env.RELIC_LORA_IMPORT_TOOL
  || path.resolve(process.env.RELIC_PROJECT_ROOT || path.resolve(process.cwd(), '..', 'RELIC-project'), 'tools', 'import_hf_lora.py');

function badRequest(message, code = 'ERR_CARTRIDGE_IMPORT_BAD_REQUEST') {
  const err = new Error(message);
  err.httpStatus = 400;
  err.code = code;
  err.actionable = { code, message };
  return err;
}

async function assertDir(p, label) {
  if (!p || typeof p !== 'string') throw badRequest(`${label} es requerido.`);
  const resolved = path.resolve(p);
  let st;
  try { st = await fs.stat(resolved); } catch {
    throw badRequest(`${label} no existe: ${resolved}`, 'ERR_CARTRIDGE_IMPORT_PATH_NOT_FOUND');
  }
  if (!st.isDirectory()) throw badRequest(`${label} debe ser un directorio: ${resolved}`);
  return resolved;
}

function pushArg(args, flag, value) {
  if (value === undefined || value === null || value === '') return;
  args.push(flag, String(value));
}

export async function runHfLoraImport(payload = {}, opts = {}) {
  const adapterDir = await assertDir(payload.adapter_dir || payload.adapterDir, 'adapter_dir');
  const modelDir = await assertDir(payload.model_dir || payload.modelDir, 'model_dir');

  // Light validation of expected HF adapter files
  const stPath = path.join(adapterDir, 'adapter_model.safetensors');
  try {
    await fs.stat(stPath);
  } catch {
    throw badRequest(`Falta adapter_model.safetensors en ${adapterDir}`, 'ERR_HF_ADAPTER_MISSING');
  }

  const toolPath = path.resolve(opts.toolPath || payload.tool_path || DEFAULT_TOOL);
  try {
    await fs.stat(toolPath);
  } catch {
    const err = new Error(`Importador no encontrado: ${toolPath}`);
    err.httpStatus = 500;
    err.code = 'ERR_IMPORT_TOOL_NOT_FOUND';
    err.actionable = { code: err.code, message: err.message };
    throw err;
  }

  const args = [toolPath, '--adapter-dir', adapterDir, '--model-dir', modelDir];
  pushArg(args, '--out', payload.out);
  pushArg(args, '--name', payload.name);
  pushArg(args, '--target', payload.target);
  pushArg(args, '--tensor-name', payload.tensor_name || payload.tensorName);
  pushArg(args, '--hidden-dim', payload.hidden_dim ?? payload.hiddenDim);
  pushArg(args, '--vocab-size', payload.vocab_size ?? payload.vocabSize);
  pushArg(args, '--alpha', payload.alpha);
  pushArg(args, '--base-model-hash', payload.base_model_hash || payload.baseModelHash);
  // Vincula hash base + firma FNV-1a al modelo base (requerido por lora_validate.c)
  let baseModelPath = payload.base_model || payload.baseModel || '';
  if (!baseModelPath) {
    try {
      const entries = await fs.readdir(modelDir);
      const relic = entries.find((n) => n.endsWith('.relic') && !n.endsWith('.lora.relic') && !n.endsWith('.kb.relic'));
      if (relic) baseModelPath = path.join(modelDir, relic);
    } catch (err) {
      console.warn("[CartridgeImport] Could not inspect modelDir for base .relic:", err?.message || err);
    }
  }
  pushArg(args, '--base-model', baseModelPath || modelDir);
  pushArg(args, '--id', payload.id);
  pushArg(args, '--version', payload.version);
  pushArg(args, '--gate-dim', payload.gate_dim ?? payload.gateDim);
  pushArg(args, '--default-top-k', payload.default_top_k ?? payload.defaultTopK);
  pushArg(args, '--eta-max', payload.eta_max ?? payload.etaMax);

  if (payload.w_gate !== undefined) {
    const v = typeof payload.w_gate === 'string' ? payload.w_gate : JSON.stringify(payload.w_gate);
    pushArg(args, '--w-gate', v);
  }
  if (payload.gate_bias !== undefined) {
    const v = typeof payload.gate_bias === 'string' ? payload.gate_bias : JSON.stringify(payload.gate_bias);
    pushArg(args, '--gate-bias', v);
  }
  // Ortogonalizar contra cartuchos activos previos en moc_bank.json (O-LoRA)
  if (!(payload.no_orthogonalize || payload.noOrthogonalize)) {
    const explicit = payload.orthogonalize_against || payload.orthogonalizeAgainst;
    const against = Array.isArray(explicit) ? explicit : (explicit ? [explicit] : []);
    try {
      const bankPath = path.join(modelDir, 'moc_bank.json');
      const bank = JSON.parse(await fs.readFile(bankPath, 'utf8'));
      for (const cart of (bank?.cartridges || [])) {
        if (!cart) continue;
        const pth = typeof cart === 'string' ? cart : (cart.path || cart.file || cart.cartridge);
        if (!pth) continue;
        const abs = path.isAbsolute(pth) ? pth : path.join(modelDir, pth);
        if (!against.includes(abs)) against.push(abs);
      }
    } catch (err) {
      console.warn("[CartridgeImport] Could not read moc_bank.json for orthogonalization:", err?.message || err);
    }
    for (const pth of against) pushArg(args, '--orthogonalize-against', pth);
  } else {
    args.push('--no-orthogonalize');
  }
  if (payload.no_update_bank || payload.noUpdateBank) args.push('--no-update-bank');
  if (payload.dry_run || payload.dryRun) args.push('--dry-run');

  const pythonBin = process.env.PYTHON_BIN || process.env.PYTHON || 'python3';
  const timeoutMs = Math.min(Math.max(Number(payload.timeout_ms || opts.timeoutMs || 120000), 1000), 600000);

  const result = await new Promise((resolve) => {
    const child = spawn(pythonBin, args, {
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env },
    });
    let stdout = '';
    let stderr = '';
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      try { child.kill('SIGKILL'); } catch (killErr) { console.warn("[CartridgeImport] Failed to kill timed-out import process:", killErr?.message || killErr); }
      resolve({ ok: false, code: 'ERR_IMPORT_TIMEOUT', exitCode: null, stdout, stderr, timedOut: true });
    }, timeoutMs);
    child.stdout.on('data', (d) => { stdout += String(d); if (stdout.length > 256000) stdout = stdout.slice(-256000); });
    child.stderr.on('data', (d) => { stderr += String(d); if (stderr.length > 256000) stderr = stderr.slice(-256000); });
    child.on('error', (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ ok: false, code: 'ERR_IMPORT_SPAWN', exitCode: null, stdout, stderr: stderr + '\n' + String(err?.message || err), timedOut: false });
    });
    child.on('close', (exitCode) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ ok: exitCode === 0, code: exitCode === 0 ? 'OK' : 'ERR_IMPORT_FAILED', exitCode, stdout, stderr, timedOut: false });
    });
  });

  let parsed = null;
  const outTrim = result.stdout.trim();
  if (outTrim) {
    try { parsed = JSON.parse(outTrim); } catch {
      // try last JSON object in output
      const m = outTrim.match(/\{[\s\S]*\}\s*$/);
      if (m) { try { parsed = JSON.parse(m[0]); } catch (parseErr) { console.warn("[CartridgeImport] Failed to parse trailing JSON output:", parseErr?.message || parseErr); } }
    }
  }

  return {
    ok: result.ok,
    code: result.code,
    exitCode: result.exitCode,
    timedOut: result.timedOut,
    tool: { python: pythonBin, toolPath, args: args.slice(1) },
    adapterDir,
    modelDir,
    result: parsed,
    stdout: result.stdout.slice(-8000),
    stderr: result.stderr.slice(-8000),
  };
}
