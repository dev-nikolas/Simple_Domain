// Simple Domain — Explorador Seguro de models/ (fs.realpath + límite 200) y Analizador O(1) 5-Tipos
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { detectGitLfsPointer } from './stagingInspector.mjs';

const MAX_DIR_ENTRIES = 200;
const RELIC_MAGIC = 0x52454c49;
const RELIC_MAGIC_RELC = 0x52454c43;
const GGUF_MAGIC = 0x46554747;
const SUPPORTED_MODEL_TYPES = new Set(['qwen2', 'llama', 'mistral']);

export function buildActionableError({
  code,
  title,
  explanation,
  recoveryAction = { type: 'none', label: 'Cerrar' },
  technicalDetails = '',
}) {
  return { code, title, explanation, recoveryAction, technicalDetails };
}

export async function resolveSafeModelsPath(modelsDir, relPath = '') {
  const canonRoot = await fsp.realpath(modelsDir);
  const cleanRel = String(relPath || '').replace(/^[/\\]+/, '');
  const candidate = cleanRel ? path.join(canonRoot, cleanRel) : canonRoot;
  const canonTarget = await fsp.realpath(candidate);

  const isRoot = canonTarget === canonRoot;
  const isInside = canonTarget.startsWith(canonRoot + path.sep);
  if (!isRoot && !isInside) {
    const err = new Error(`Acceso denegado fuera de models/: ${relPath}`);
    err.actionable = buildActionableError({
      code: 'ERR_PATH_FORBIDDEN',
      title: 'Ruta fuera del directorio models/',
      explanation: 'Por seguridad, solo se permite navegar y analizar archivos reales dentro de models/.',
      recoveryAction: { type: 'open_browser', label: 'Volver a la raíz models/' },
      technicalDetails: `canonRoot=${canonRoot}\ncanonTarget=${canonTarget}`,
    });
    err.httpStatus = 403;
    throw err;
  }
  return { canonRoot, canonTarget, relativePath: isRoot ? '' : path.relative(canonRoot, canonTarget).split(path.sep).join('/') };
}

function entryPriority(name, isDir) {
  if (isDir) return 0;
  const l = name.toLowerCase();
  if (l === 'config.json' || l === 'model.safetensors.index.json') return 1;
  if (l.endsWith('.safetensors') || l.endsWith('.gguf') || l.endsWith('.relic')) return 2;
  if (l.endsWith('.bin') || l === 'tokenizer.json') return 3;
  return 4;
}

export async function browseModelsDirectory(modelsDir, relPath = '', activeModelPath = '') {
  const { canonTarget, relativePath } = await resolveSafeModelsPath(modelsDir, relPath);
  const st = await fsp.stat(canonTarget);
  if (!st.isDirectory()) {
    throw new Error('La ruta solicitada no es un directorio.');
  }

  const rawEntries = await fsp.readdir(canonTarget, { withFileTypes: true });
  const visible = rawEntries.filter((e) => !e.name.startsWith('.') && e.name !== 'node_modules');

  visible.sort((a, b) => {
    const pa = entryPriority(a.name, a.isDirectory());
    const pb = entryPriority(b.name, b.isDirectory());
    if (pa !== pb) return pa - pb;
    return a.name.localeCompare(b.name);
  });

  const truncated = visible.length > MAX_DIR_ENTRIES;
  const sliced = visible.slice(0, MAX_DIR_ENTRIES);
  const items = [];

  const normActive = String(activeModelPath || '').replace(/^[/\\]+/, '').split('\\').join('/').toLowerCase();

  for (const e of sliced) {
    const abs = path.join(canonTarget, e.name);
    let sizeBytes = 0;
    try {
      if (e.isFile()) sizeBytes = (await fsp.stat(abs)).size;
    } catch (err) {
      console.warn('[fileBrowser] stat omitido:', err.message);
    }
    const itemRel = relativePath ? `${relativePath}/${e.name}` : e.name;
    const isRelicFile = !e.isDirectory && itemRel.toLowerCase().endsWith('.relic') && !itemRel.toLowerCase().endsWith('.lora.relic') && !itemRel.toLowerCase().endsWith('.kb.relic');
    const isActive = isRelicFile && (normActive.endsWith(itemRel.toLowerCase()) || itemRel.toLowerCase().endsWith(normActive));

    items.push({
      name: e.name,
      relativePath: itemRel,
      isDirectory: e.isDirectory(),
      isRelic: isRelicFile,
      isActive,
      sizeBytes,
      sizeMB: Math.round((sizeBytes / (1024 * 1024)) * 10) / 10,
    });
  }

  return {
    currentPath: relativePath,
    totalEntries: visible.length,
    truncated,
    maxEntries: MAX_DIR_ENTRIES,
    items,
  };
}

async function inspectGgufHeaderQuick(filePath) {
  let fh = null;
  try {
    const st = await fsp.stat(filePath);
    if (st.size < 24) return { ok: false, reason: 'Archivo GGUF demasiado pequeño' };
    fh = await fsp.open(filePath, 'r');
    const hdr = Buffer.alloc(Math.min(st.size, 8192));
    await fh.read(hdr, 0, hdr.length, 0);
    if (hdr.readUInt32LE(0) !== GGUF_MAGIC) return { ok: false, reason: 'Firma mágica GGUF inválida' };
    const textPreview = hdr.toString('latin1');
    const hasKQuant = /Q[2-6]_K|IQ[1-4]_/i.test(path.basename(filePath)) || /Q[2-6]_K/.test(textPreview);
    return { ok: true, sizeBytes: st.size, likelyKQuant: hasKQuant };
  } finally {
    if (fh) await fh.close();
  }
}

export async function analyzeModelTarget(
  modelsDir,
  targetRelPath = '',
  { statfsFn = fsp.statfs, totalMemFn = os.totalmem, freeMemFn = os.freemem } = {}
) {
  const { canonTarget, relativePath } = await resolveSafeModelsPath(modelsDir, targetRelPath);
  const st = await fsp.stat(canonTarget);

  // Caso A: Archivo individual (.gguf o .relic)
  if (st.isFile()) {
    const lower = canonTarget.toLowerCase();
    if (await detectGitLfsPointer(canonTarget)) {
      return {
        ok: false,
        classification: 'GIT_LFS_POINTER',
        error: buildActionableError({
          code: 'ERR_GIT_LFS_POINTER',
          title: 'Faltan los pesos reales (puntero Git LFS)',
          explanation: `El archivo "${path.basename(canonTarget)}" pesa ${st.size} bytes; se clonó sin git-lfs.`,
          recoveryAction: { type: 'clean_staging', label: 'Limpiar carpeta temporal', payload: relativePath.split('/')[1] || '' },
          technicalDetails: `file=${relativePath}\nsize=${st.size}`,
        }),
      };
    }
    if (lower.endsWith('.relic')) {
      const fh = await fsp.open(canonTarget, 'r');
      try {
        const buf = Buffer.alloc(Math.min(64, st.size));
        await fh.read(buf, 0, buf.length, 0);
        const magic = st.size >= 4 ? buf.readUInt32LE(0) : 0;
        const declSize = st.size >= 48 ? Number(buf.readBigUInt64LE(40)) : 0;
        if (st.size < 64 || (magic !== RELIC_MAGIC && magic !== RELIC_MAGIC_RELC) || (declSize > 0 && declSize !== st.size)) {
          return {
            ok: false,
            classification: 'CORRUPT_RELIC',
            error: buildActionableError({
              code: 'ERR_CORRUPT_RELIC',
              title: 'Archivo .relic corrupto o truncado',
              explanation: `La cabecera binaria de "${path.basename(canonTarget)}" no es válida (${st.size} bytes).`,
              recoveryAction: { type: 'clean_staging', label: 'Eliminar archivo dañado', payload: relativePath },
              technicalDetails: `magic=0x${magic.toString(16)}\ndeclaredSize=${declSize}\nactualSize=${st.size}`,
            }),
          };
        }
        return {
          ok: true,
          classification: 'RELIC_BINARY',
          targetPath: relativePath,
          totalBytes: st.size,
          estimatedRelicBytes: st.size,
          shardsCount: 1,
          warnings: [],
        };
      } finally {
        await fh.close();
      }
    }
    if (lower.endsWith('.gguf')) {
      const g = await inspectGgufHeaderQuick(canonTarget);
      if (!g.ok || g.likelyKQuant) {
        return {
          ok: false,
          classification: 'GGUF_INCOMPATIBLE',
          error: buildActionableError({
            code: 'ERR_GGUF_KQUANT_UNSUPPORTED',
            title: 'GGUF con cuantización comprimida no convertible directamente',
            explanation: `"${path.basename(canonTarget)}" usa bloques K-quant/I-quant que degradan la precisión si se re-cuantizan.`,
            recoveryAction: { type: 'download_hf', label: 'Ver recomendados Safetensors en /models' },
            technicalDetails: `file=${relativePath}\nsize=${st.size}\nreason=${g.reason || 'K-quant detected'}`,
          }),
        };
      }
      return {
        ok: true,
        classification: 'GGUF_FILE',
        targetPath: relativePath,
        totalBytes: st.size,
        estimatedRelicBytes: Math.ceil(st.size * 0.85),
        shardsCount: 1,
        warnings: [],
      };
    }
  }

  // Caso B: Directorio -> Clasificación estricta en 5 tipos
  const entries = await fsp.readdir(canonTarget, { withFileTypes: true });
  const fileNames = new Set(entries.filter((e) => e.isFile()).map((e) => e.name));

  // 1. LORA_ADAPTER
  if (fileNames.has('adapter_config.json')) {
    return {
      ok: false,
      classification: 'LORA_ADAPTER',
      error: buildActionableError({
        code: 'ERR_LORA_ADAPTER_NOT_BASE',
        title: 'Esto es un adaptador LoRA, no un modelo base',
        explanation: 'La carpeta contiene adapter_config.json y no puede convertirse en un modelo .relic independiente.',
        recoveryAction: { type: 'download_hf', label: 'Descargar un modelo base compatible' },
        technicalDetails: `dir=${relativePath}\ndetected=adapter_config.json`,
      }),
    };
  }

  // 2. Validar config.json si no hay GGUF directo
  const ggufFiles = entries.filter((e) => e.isFile() && e.name.toLowerCase().endsWith('.gguf'));
  if (!fileNames.has('config.json') && ggufFiles.length === 0) {
    return {
      ok: false,
      classification: 'MISSING_CONFIG',
      error: buildActionableError({
        code: 'ERR_CONFIG_MISSING',
        title: 'No se encontró config.json ni archivos .gguf',
        explanation: `La carpeta "${path.basename(canonTarget)}" no contiene la definición de arquitectura del modelo.`,
        recoveryAction: { type: 'open_browser', label: 'Explorar otra carpeta en models/' },
        technicalDetails: `dir=${relativePath}\nfilesCount=${fileNames.size}`,
      }),
    };
  }

  let archMeta = null;
  if (fileNames.has('config.json')) {
    const cfg = JSON.parse(await fsp.readFile(path.join(canonTarget, 'config.json'), 'utf8'));
    const modelType = String(cfg.model_type || '').toLowerCase();
    const archs = Array.isArray(cfg.architectures) ? cfg.architectures.join(',') : '';
    const hiddenSize = Number(cfg.hidden_size || 0);
    const numExperts = Number(cfg.num_local_experts || cfg.num_experts || 0);
    const isVisionOrMoe = /vl|vision|moe|mixtral/i.test(archs) || numExperts > 1;

    if (isVisionOrMoe || (modelType && !SUPPORTED_MODEL_TYPES.has(modelType)) || hiddenSize > 4096) {
      return {
        ok: false,
        classification: 'UNSUPPORTED_ARCH',
        error: buildActionableError({
          code: 'ERR_ARCH_UNSUPPORTED',
          title: `Arquitectura no soportada (${modelType || archs || 'desconocida'})`,
          explanation:
            hiddenSize > 4096
              ? `hidden_size=${hiddenSize} supera el límite de 4096 del runtime C99.`
              : `RELIC soporta modelos densos Qwen2/Llama/Mistral (no MoE ni Visión).`,
          recoveryAction: { type: 'download_hf', label: 'Ver modelos compatibles recomendados' },
          technicalDetails: `model_type=${modelType}\narchitectures=${archs}\nhidden_size=${hiddenSize}\nnum_local_experts=${numExperts}`,
        }),
      };
    }
    archMeta = { modelType, hiddenSize, numLayers: Number(cfg.num_hidden_layers || 0), vocabSize: Number(cfg.vocab_size || 0) };
  }

  // 3. Precedencia estricta: BASE_SAFETENSORS -> BASE_PYTORCH -> GGUF_FILE
  const stFiles = entries.filter((e) => e.isFile() && e.name.toLowerCase().endsWith('.safetensors'));
  const ptFiles = entries.filter((e) => e.isFile() && /^pytorch_model.*\.bin$/i.test(e.name));

  let classification = 'UNKNOWN';
  let weightFiles = [];
  if (stFiles.length > 0) {
    classification = 'BASE_SAFETENSORS';
    weightFiles = stFiles;
  } else if (ptFiles.length > 0) {
    classification = 'BASE_PYTORCH';
    weightFiles = ptFiles;
  } else if (ggufFiles.length > 1) {
    return {
      ok: false,
      classification: 'MULTIPLE_GGUF',
      error: buildActionableError({
        code: 'ERR_MULTIPLE_GGUF',
        title: `Se encontraron ${ggufFiles.length} archivos .gguf en la carpeta`,
        explanation: 'Selecciona un archivo .gguf específico en el explorador para analizarlo y convertirlo.',
        recoveryAction: { type: 'open_browser', label: 'Seleccionar archivo .gguf en la lista' },
        technicalDetails: ggufFiles.map((g) => g.name).join('\n'),
      }),
    };
  } else if (ggufFiles.length === 1) {
    return analyzeModelTarget(modelsDir, relativePath ? `${relativePath}/${ggufFiles[0].name}` : ggufFiles[0].name, {
      statfsFn,
      totalMemFn,
      freeMemFn,
    });
  } else {
    return {
      ok: false,
      classification: 'MISSING_WEIGHTS',
      error: buildActionableError({
        code: 'ERR_WEIGHTS_MISSING',
        title: 'Carpeta sin tensores de pesos',
        explanation: 'Hay config.json pero faltan los archivos .safetensors o .bin.',
        recoveryAction: { type: 'open_browser', label: 'Elegir otra carpeta' },
        technicalDetails: `dir=${relativePath}`,
      }),
    };
  }

  let totalBytes = 0;
  for (const wf of weightFiles) {
    const abs = path.join(canonTarget, wf.name);
    if (await detectGitLfsPointer(abs)) {
      return {
        ok: false,
        classification: 'GIT_LFS_POINTER',
        error: buildActionableError({
          code: 'ERR_GIT_LFS_POINTER',
          title: 'Faltan los pesos reales (puntero Git LFS)',
          explanation: `El archivo "${wf.name}" es un puntero LFS vacío; se clonó sin git-lfs.`,
          recoveryAction: { type: 'download_hf', label: 'Descargar por HTTPS nativo' },
          technicalDetails: `dir=${relativePath}\npointer=${wf.name}`,
        }),
      };
    }
    totalBytes += (await fsp.stat(abs)).size;
  }

  // Chequeo de RAM (os.totalmem para bloqueo duro >80%, os.freemem solo advertencia) y disco (statfs)
  const estimatedRelicBytes = Math.ceil(totalBytes * 0.45);
  const totalRam = totalMemFn();
  const freeRam = freeMemFn();
  const warnings = [];

  if (estimatedRelicBytes > totalRam * 0.8) {
    return {
      ok: false,
      classification,
      error: buildActionableError({
        code: 'ERR_INSUFFICIENT_SYSTEM_RAM',
        title: 'El modelo supera la RAM física del equipo',
        explanation: `El .relic estimado (~${(estimatedRelicBytes / 1024 ** 3).toFixed(1)} GB) supera el 80% de la RAM total (${(totalRam / 1024 ** 3).toFixed(1)} GB).`,
        recoveryAction: { type: 'download_hf', label: 'Elegir un modelo más ligero (1.5B / 3B)' },
        technicalDetails: `estimatedRelicBytes=${estimatedRelicBytes}\ntotalRam=${totalRam}\nfreeRam=${freeRam}`,
      }),
    };
  }
  if (estimatedRelicBytes > freeRam) {
    warnings.push(
      `RAM libre reportada (${(freeRam / 1024 ** 3).toFixed(1)} GB) menor al .relic estimado; el SO liberará caché de disco si es necesario.`
    );
  }

  try {
    const stfs = await statfsFn(modelsDir);
    const freeDisk = Number(stfs.bavail) * Number(stfs.bsize);
    if (freeDisk < estimatedRelicBytes + 64 * 1024 * 1024) {
      return {
        ok: false,
        classification,
        error: buildActionableError({
          code: 'ERR_DISK_SPACE',
          title: 'Espacio en disco insuficiente para convertir',
          explanation: `Se necesitan ~${(estimatedRelicBytes / 1024 ** 3).toFixed(2)} GB libres y hay ${(freeDisk / 1024 ** 3).toFixed(2)} GB disponibles.`,
          recoveryAction: { type: 'clean_staging', label: 'Liberar espacio en staging/' },
          technicalDetails: `freeDisk=${freeDisk}\nestimatedRelicBytes=${estimatedRelicBytes}`,
        }),
      };
    }
  } catch (err) {
    console.warn('[fileBrowser] statfs omitido:', err.message);
  }

  return {
    ok: true,
    classification,
    targetPath: relativePath,
    shardsCount: weightFiles.length,
    totalBytes,
    estimatedRelicBytes,
    archMeta,
    warnings,
  };
}
