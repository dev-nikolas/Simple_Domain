// Simple Domain — Ejecutor de Conversión Paso 2 (Mutex 1-job, statfs, SIGTERM y parseo [ERROR_JSON])
import fsp from 'node:fs/promises';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { verifyAvailableDiskSpace } from './hfDownloader.mjs';

export function resolvePythonExecutable() {
  if (process.env.PYTHON_BIN) return process.env.PYTHON_BIN;
  return process.platform === 'win32' ? 'python' : 'python3';
}

export async function runRelicConversionSubprocess({
  pythonBin = resolvePythonExecutable(),
  exportScriptPath,
  relicProjectRoot,
  stagingDir,
  outRelicPath,
  quant = 'q4_0_4x4',
  fwht = true,
  estimatedInputBytes = 0,
  registerProcess,
  onProgress,
  statfsFn = fsp.statfs,
  spawnImpl = spawn,
  allowKquant = process.env.RELIC_ALLOW_KQUANT === '1',
}) {
  // Estimación conservadora del tamaño .relic de salida (~60% de FP16 para INT8, ~35% para Q4_0)
  const ratio = quant.startsWith('q4_0') ? 0.42 : 0.65;
  const estOutBytes = Math.max(128 * 1024 * 1024, Math.ceil(estimatedInputBytes * ratio));
  await verifyAvailableDiskSpace(path.dirname(outRelicPath), estOutBytes, statfsFn);

  await fsp.mkdir(path.dirname(outRelicPath), { recursive: true });
  const args = [
    exportScriptPath,
    '--model',
    stagingDir,
    '--out-relic',
    outRelicPath,
    '--quant',
    quant,
    '--skip-golden',
  ];
  if (fwht && quant.startsWith('q4_0')) {
    args.push('--fwht');
  }
  if (allowKquant) {
    args.push('--allow-kquant');
  }

  return new Promise((resolve, reject) => {
    const proc = spawnImpl(pythonBin, args, {
      cwd: relicProjectRoot,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, PYTHONIOENCODING: 'utf-8', PYTHONUNBUFFERED: '1' },
    });

    let cancelled = false;
    registerProcess?.({
      kill: async () => {
        cancelled = true;
        try {
          if (process.platform === 'win32' && proc.pid) {
            spawnImpl('taskkill', ['/F', '/T', '/PID', String(proc.pid)], { stdio: 'ignore' });
          } else {
            proc.kill('SIGTERM');
          }
        } catch (err) {
          console.warn('[conversionRunner] Error deteniendo subproceso Python:', err.message);
        }
        try {
          await fsp.unlink(`${outRelicPath}.tmp`);
        } catch (err) {
          if (err.code !== 'ENOENT') console.warn('[conversionRunner] Error borrando .tmp:', err.message);
        }
      },
    });

    let structuredError = null;
    let lastStep = 'Inicializando script de conversión';
    let stderrTail = '';
    let stdoutBuf = '';
    let stderrBuf = '';

    const handleStdoutLine = (line) => {
      const trimmed = line.trim();
      if (!trimmed) return;
      if (trimmed.startsWith('[PROGRESS]')) {
        try {
          const payload = JSON.parse(trimmed.slice('[PROGRESS]'.length).trim());
          if (payload.detail) lastStep = payload.detail;
          onProgress?.({
            pct: payload.pct ?? 50,
            stage: payload.stage || 'quantizing',
            detail: payload.detail || trimmed,
            logLine: trimmed,
          });
          return;
        } catch (err) {
          console.warn('[conversionRunner] Línea PROGRESS malformada:', err.message);
        }
      }
      onProgress?.({ logLine: trimmed });
    };

    const handleStderrLine = (line) => {
      const trimmed = line.trim();
      if (!trimmed) return;
      if (trimmed.startsWith('[ERROR_JSON]')) {
        try {
          structuredError = JSON.parse(trimmed.slice('[ERROR_JSON]'.length).trim());
          return;
        } catch (err) {
          console.warn('[conversionRunner] ERROR_JSON malformado:', err.message);
        }
      }
      stderrTail = `${stderrTail}\n${trimmed}`.slice(-1000);
      onProgress?.({ logLine: trimmed });
    };

    proc.stdout?.on('data', (chunk) => {
      stdoutBuf += chunk.toString('utf8');
      const lines = stdoutBuf.split(/\r?\n/);
      stdoutBuf = lines.pop() || '';
      for (const l of lines) handleStdoutLine(l);
    });

    proc.stderr?.on('data', (chunk) => {
      stderrBuf += chunk.toString('utf8');
      const lines = stderrBuf.split(/\r?\n/);
      stderrBuf = lines.pop() || '';
      for (const l of lines) handleStderrLine(l);
    });

    proc.on('error', (err) => {
      const wrapped = new Error(`No se pudo iniciar Python (${pythonBin}): ${err.message}`);
      wrapped.code = 'ERR_PYTHON_SPAWN';
      reject(wrapped);
    });

    proc.on('close', async (code) => {
      if (stdoutBuf.trim()) handleStdoutLine(stdoutBuf);
      if (stderrBuf.trim()) handleStderrLine(stderrBuf);

      if (cancelled) {
        try {
          await fsp.unlink(`${outRelicPath}.tmp`);
        } catch (err) {
          if (err.code !== 'ENOENT') console.warn('[conversionRunner] Limpieza post-cancelación:', err.message);
        }
        const err = new Error('Conversión cancelada por el usuario. El archivo temporal .tmp fue eliminado limpiamente.');
        err.code = 'ERR_CANCELLED';
        reject(err);
        return;
      }

      if (code === 0) {
        resolve({ outRelicPath });
        return;
      }

      const err = new Error(
        structuredError?.message || stderrTail.trim() || `export_base_and_golden.py finalizó con código ${code}.`
      );
      err.code = structuredError?.code || 'ERR_CONVERSION_FAILED';
      err.title = structuredError?.title || 'Error durante la conversión a .relic';
      err.hint = structuredError?.hint || 'Revisa el detalle técnico del registro de conversión.';
      err.technicalDetails = `Último paso: ${lastStep}\nCódigo salida: ${code}\n${stderrTail.trim()}`;
      reject(err);
    });
  });
}
