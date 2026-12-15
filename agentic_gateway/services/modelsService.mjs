// Simple Domain — Servicio Orquestador de Modelos RELIC (Fachada SRP modularizada)
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { RECOMMENDED_MODELS, slugifyModelSource } from './models/recommendedCatalog.mjs';
import { scanInstalledRelicModels } from './models/relicHeaderReader.mjs';
import { inspectStagingFolder, scanAllSourceFolders, pruneAlternateSources, sourceDirForModel } from './models/stagingInspector.mjs';
import { downloadModelToStaging } from './models/hfDownloader.mjs';
import { runRelicConversionSubprocess } from './models/conversionRunner.mjs';
import { analyzeModelTarget, browseModelsDirectory, resolveSafeModelsPath } from './models/fileBrowser.mjs';
import { ModelJobManager } from './models/modelJobManager.mjs';
import { ModelRegistryStore } from './models/modelRegistryStore.mjs';
import { RelicEngineClient } from './models/engineClient.mjs';
import { detectHardwareProfile, evaluateRecommendedModel } from './models/hardwareProfiler.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export class ModelsService {
  constructor({
    relicProjectRoot,
    modelsDir,
    relicEngineBaseUrl = process.env.RELIC_SERVER_URL || 'http://127.0.0.1:8080',
    runtimeTargetManager = null,
    slotPersistence = null,
    fetchImpl = globalThis.fetch,
    statfsFn = fsp.statfs,
    spawnImpl = undefined,
    defaultHfOrigin = 'https://huggingface.co',
  } = {}) {
    this.relicProjectRoot = path.resolve(
      relicProjectRoot || process.env.RELIC_PROJECT_ROOT || path.resolve(__dirname, '..', '..', '..', 'RELIC-project')
    );
    this.modelsDir = path.resolve(modelsDir || process.env.RELIC_MODELS_DIR || path.join(this.relicProjectRoot, 'models'));
    this.exportScriptPath = path.join(this.relicProjectRoot, 'tools', 'export_base_and_golden.py');

    this.runtimeTargetManager = runtimeTargetManager;
    this.slotPersistence = slotPersistence;
    this.fetchImpl = fetchImpl;
    this.statfsFn = statfsFn;
    this.spawnImpl = spawnImpl;
    this.defaultHfOrigin = defaultHfOrigin;

    this.jobManager = new ModelJobManager();
    this.registryStore = new ModelRegistryStore(this.modelsDir);
    this.engineClient = new RelicEngineClient(runtimeTargetManager || relicEngineBaseUrl, fetchImpl);
    this.writingPaths = new Set();
  }

  async ensureDirectories() {
    await fsp.mkdir(this.modelsDir, { recursive: true });
  }

  readRegistry() { return this.registryStore.readRegistry(); }
  writeRegistry(patch) { return this.registryStore.writeRegistry(patch); }
  getModelSettings(slug) { return this.registryStore.getModelSettings(slug); }
  updateModelSettings(slug, patch) { return this.registryStore.updateModelSettings(slug, patch); }
  queryEngineModels() { return this.engineClient.queryModels(); }
  warmupModel() { return this.engineClient.warmup(); }
  getJob(jobId) { return this.jobManager.get(jobId); }
  subscribeJob(jobId, cb) { return this.jobManager.subscribe(jobId, cb); }
  cancelJob(jobId) { return this.jobManager.cancel(jobId); }

  async getFreeDiskBytes() {
    try {
      await fsp.mkdir(this.modelsDir, { recursive: true });
      const st = await this.statfsFn(this.modelsDir);
      return Number(st.bavail) * Number(st.bsize);
    } catch (err) {
      console.warn('[ModelsService] statfs no disponible:', err.message);
      return null;
    }
  }

  async getOverview() {
    await this.ensureDirectories();
    const [installed, staging, registry, engine, freeDiskBytes] = await Promise.all([
      scanInstalledRelicModels(this.modelsDir, this.relicProjectRoot, this.writingPaths),
      scanAllSourceFolders(this.modelsDir),
      this.registryStore.readRegistry(),
      this.engineClient.queryModels(),
      this.getFreeDiskBytes(),
    ]);

    let activeModelId = engine.activePath || registry.activeModelId || installed[0]?.id || null;
    if (activeModelId === 'relic_core') {
      const coreMatch = installed.find((m) => m.slug === 'relic_core');
      if (coreMatch) activeModelId = coreMatch.id;
    }

    const activeDraftModelId = engine.online ? engine.draftPath || null : registry.activeDraftModelId || null;
    const installedSlugs = new Set(installed.map((m) => m.slug.toLowerCase()));
    const installedRepos = new Set(installed.map((m) => (m.sourceRepo || '').toLowerCase()).filter(Boolean));
    const stagingBySlug = new Map(staging.map((s) => [s.stagingId.toLowerCase(), s]));

    const hardwareProfile = detectHardwareProfile();
    let effectiveBudget = null;
    try {
      const { getResourceConfigStatus } = await import('./models/resourceConfigService.mjs');
      effectiveBudget = getResourceConfigStatus()?.effective ?? null;
    } catch (err) {
      console.warn('[ModelsService] No se pudo leer resourceConfigService para recomendados:', err?.message || err);
    }
    const fitOrder = { optimal: 0, tight: 1, incompatible_ram: 2, no_avx2: 3 };

    const recommended = RECOMMENDED_MODELS.map((rec) => {
      const slug = slugifyModelSource(rec.repoId);
      const isInstalled =
        installedRepos.has(rec.repoId.toLowerCase()) ||
        installedSlugs.has(slug) ||
        installedSlugs.has(rec.id.toLowerCase());
      const stg = stagingBySlug.get(slug);
      const evaluated = evaluateRecommendedModel(rec, hardwareProfile, effectiveBudget);
      return {
        ...evaluated,
        slug,
        installState: isInstalled ? 'installed' : stg ? `staging_${stg.status}` : 'not_downloaded',
        stagingId: stg?.stagingId || null,
      };
    }).sort((a, b) => (fitOrder[a.fitStatus] ?? 9) - (fitOrder[b.fitStatus] ?? 9));

    return {
      activeModelId,
      activeDraftModelId,
      engineOnline: engine.online,
      speculativeActive: engine.speculativeActive,
      engineWarmedUp: Boolean(engine.meta?.warmed_up),
      freeDiskBytes,
      freeDiskGB: freeDiskBytes !== null ? Math.round((freeDiskBytes / 1024 ** 3) * 100) / 100 : null,
      modelsRootRelative: 'models/',
      hardwareProfile,
      effectiveBudget,
      installed,
      staging,
      recommended,
      activeJobs: this.jobManager.getRunning(),
    };
  }

  async startDownload(source, hfToken = '') {
    await this.ensureDirectories();
    const slug = slugifyModelSource(source);
    const stagingDir = sourceDirForModel(this.modelsDir, slug);

    const existing = this.jobManager.findRunningDownload(slug);
    if (existing) return this.jobManager.serialize(existing);

    const abortController = new AbortController();
    const job = this.jobManager.createJob('download', { source, stagingId: slug });
    job.cancelFn = async () => abortController.abort();

    (async () => {
      try {
        const res = await downloadModelToStaging({
          source,
          stagingDir,
          abortSignal: abortController.signal,
          fetchImpl: this.fetchImpl,
          statfsFn: this.statfsFn,
          defaultHfOrigin: this.defaultHfOrigin,
          hfToken: String(hfToken || process.env.HF_TOKEN || '').trim(),
          onProgress: (p) => this.jobManager.notify(job, p),
        });
        const inspected = await inspectStagingFolder(stagingDir);
        this.jobManager.notify(job, {
          status: 'completed',
          pct: 100,
          stage: 'ready_to_convert',
          detail: `Descarga completada en models/${slug}/source/. Listo para convertir a .relic.`,
          result: { stagingId: slug, ...res, staging: inspected },
        });
      } catch (err) {
        const isCancelled = err.code === 'ERR_CANCELLED' || abortController.signal.aborted;
        this.jobManager.notify(job, {
          status: isCancelled ? 'cancelled' : 'failed',
          stage: isCancelled ? 'paused' : 'error',
          detail: err.message,
          error: {
            code: isCancelled ? 'ERR_CANCELLED' : err.code || 'ERR_DOWNLOAD_FAILED',
            title: isCancelled ? 'Descarga pausada' : 'Error en la descarga del modelo',
            message: err.message,
            hint: isCancelled
              ? 'Los fragmentos .part se conservaron en la carpeta source/ del modelo. Pulsa Reanudar cuando quieras continuar.'
              : 'Verifica tu conexión a internet, el espacio libre en disco o el nombre del repositorio.',
          },
        });
      }
    })();

    return this.jobManager.serialize(job);
  }

  async _resolveAllowedRoot(customRoot = '') {
    const trimmed = String(customRoot || '').trim();
    if (!trimmed) return this.modelsDir;

    const allowedRoots = [await fsp.realpath(this.modelsDir)];
    const extraRoots = String(process.env.ALLOWED_MODEL_ROOTS || '')
      .split(',')
      .map((entry) => entry.trim())
      .filter(Boolean);

    for (const extra of extraRoots) {
      try {
        allowedRoots.push(await fsp.realpath(extra));
      } catch (err) {
        if (err?.code !== 'ENOENT') {
          console.warn(`[ModelsService] ALLOWED_MODEL_ROOTS inválido (${extra}):`, err.message);
        }
      }
    }

    let canonCustom;
    try {
      canonCustom = await fsp.realpath(trimmed);
    } catch (err) {
      if (err?.code === 'ENOENT') {
        const notFoundErr = new Error('El directorio raíz especificado no existe.');
        notFoundErr.httpStatus = 404;
        notFoundErr.code = 'ERR_ROOT_NOT_FOUND';
        throw notFoundErr;
      }
      const forbiddenErr = new Error('Directorio raíz no permitido fuera de models/.');
      forbiddenErr.httpStatus = 403;
      forbiddenErr.code = 'ERR_ROOT_FORBIDDEN';
      throw forbiddenErr;
    }

    const isAllowed = allowedRoots.some((allowed) => {
      if (canonCustom === allowed) return true;
      const prefix = allowed.endsWith(path.sep) ? allowed : allowed + path.sep;
      return canonCustom.startsWith(prefix);
    });

    if (!isAllowed) {
      const err = new Error('Directorio raíz no permitido fuera de models/.');
      err.httpStatus = 403;
      err.code = 'ERR_ROOT_FORBIDDEN';
      throw err;
    }

    return canonCustom;
  }

  async browseModels(relPath = '', customRoot = '') {
    await this.ensureDirectories();
    const effectiveRoot = await this._resolveAllowedRoot(customRoot);
    const ov = await this.engineClient.queryModels();
    const data = await browseModelsDirectory(effectiveRoot, relPath, ov.activePath || '');
    return { ...data, rootPath: effectiveRoot };
  }

  async analyzeTarget(targetPath = '', customRoot = '') {
    await this.ensureDirectories();
    const effectiveRoot = await this._resolveAllowedRoot(customRoot);
    return analyzeModelTarget(effectiveRoot, targetPath, { statfsFn: this.statfsFn });
  }

  async _readSourceModelHints(sourceDir) {
    const hints = {};
    const readJson = async (name) => {
      try { return JSON.parse(await fsp.readFile(path.join(sourceDir, name), 'utf8')); }
      catch { return null; }
    };
    const cfg = await readJson('config.json');
    const tok = await readJson('tokenizer_config.json');
    const gen = await readJson('generation_config.json');
    const maxSeq = cfg?.max_position_embeddings ?? cfg?.max_seq_len ?? cfg?.seq_length ?? cfg?.n_ctx;
    if (Number.isFinite(Number(maxSeq)) && Number(maxSeq) > 0) hints.max_seq_len = Number(maxSeq);
    const chatTemplate = tok?.chat_template ?? cfg?.chat_template;
    if (typeof chatTemplate === 'string' && chatTemplate.trim()) hints.chat_template = chatTemplate;
    const sampling = {};
    for (const [k, srcKey] of [['temperature','temperature'], ['top_p','top_p'], ['top_k','top_k'], ['repeat_penalty','repetition_penalty']]) {
      const v = gen?.[srcKey];
      if (Number.isFinite(Number(v))) sampling[k] = Number(v);
    }
    if (Object.keys(sampling).length > 0) hints.sampling = sampling;
    return hints;
  }

  async startConversion({ modelId = null, stagingId = null, targetPath = null, quant = undefined, fwht = undefined, removeStagingAfter = false, autoWarmup = false }) {
    const running = this.jobManager.getRunningConversion();
    if (running) {
      const busyErr = new Error(
        `Ya hay una conversión en curso (${running.meta?.stagingId || running.id} al ${running.pct}%). Espera a que termine o cancélala antes de iniciar otra.`
      );
      busyErr.code = 'ERR_CONVERSION_BUSY';
      busyErr.httpStatus = 409;
      throw busyErr;
    }

    let sourceDir = null;
    let cleanSlug = '';
    let stagingInfo = null;

    const effectiveId = modelId || stagingId;

    if (targetPath) {
      const resolved = await resolveSafeModelsPath(this.modelsDir, targetPath);
      const targetStat = await fsp.stat(resolved.canonTarget).catch(() => null);
      sourceDir = targetStat?.isDirectory() ? resolved.canonTarget : path.dirname(resolved.canonTarget);
      const baseName = path.basename(sourceDir).toLowerCase();
      cleanSlug = baseName === 'source'
        ? path.basename(path.dirname(sourceDir))
        : slugifyModelSource(path.basename(sourceDir).replace(/\.(gguf|relic)$/i, ''));
      const analyzed = await analyzeModelTarget(this.modelsDir, targetPath, { statfsFn: this.statfsFn });
      if (!analyzed.ok) {
        const err = new Error(analyzed.error?.explanation || 'El objetivo seleccionado no es convertible.');
        err.actionable = analyzed.error;
        err.httpStatus = 400;
        throw err;
      }
      stagingInfo = { totalBytes: analyzed.totalBytes, sourceRepo: targetPath, displayName: cleanSlug };
    } else {
      cleanSlug = String(effectiveId || '').replace(/[^a-zA-Z0-9._-]/g, '');
      if (!cleanSlug) {
        const err = new Error('modelId, stagingId o targetPath requerido para convertir.');
        err.code = 'ERR_INVALID_MODEL_ID';
        err.httpStatus = 400;
        throw err;
      }
      sourceDir = sourceDirForModel(this.modelsDir, cleanSlug);
      stagingInfo = await inspectStagingFolder(sourceDir, cleanSlug);
      if (!stagingInfo) {
        const err = new Error(`No existe la fuente descargada models/${cleanSlug}/source/.`);
        err.code = 'ERR_SOURCE_NOT_FOUND';
        err.httpStatus = 404;
        throw err;
      }
      if (stagingInfo.status === 'partial') {
        const err = new Error(`La descarga de "${cleanSlug}" está incompleta (.part pendientes). Reanúdala antes de convertir.`);
        err.code = 'ERR_INCOMPLETE_DOWNLOAD';
        err.httpStatus = 400;
        throw err;
      }
    }

    const outFolder = path.join(this.modelsDir, cleanSlug);
    const outRelicPath = path.join(outFolder, `${cleanSlug}.relic`);
    const resolvedOut = path.resolve(outRelicPath);

    const recMatch = RECOMMENDED_MODELS.find((r) => slugifyModelSource(r.repoId) === cleanSlug);
    const quantExplicit = typeof quant === 'string' && quant.trim().length > 0;
    const quantIsBlindDefault = quantExplicit && quant.trim() === 'q4_0_4x4';
    const resolvedQuant = quantExplicit && !(quantIsBlindDefault && recMatch?.recommendedQuant)
      ? quant.trim()
      : (recMatch?.recommendedQuant || (quantExplicit ? quant.trim() : 'q4_0_4x4'));
    const fwhtExplicit = typeof fwht === 'boolean';
    const fwhtIsBlindDefault = fwhtExplicit && fwht === true;
    const resolvedFwht = fwhtExplicit && !(fwhtIsBlindDefault && recMatch && typeof recMatch.recommendedFwht === 'boolean')
      ? fwht
      : (typeof recMatch?.recommendedFwht === 'boolean' ? recMatch.recommendedFwht : (fwhtExplicit ? fwht : true));

    const hiddenSize = stagingInfo?.archInfo?.hiddenSize || 0;
    const effectiveFwht = Boolean(resolvedFwht) && (hiddenSize === 0 || hiddenSize % 256 === 0);
    const job = this.jobManager.createJob('convert', { stagingId: cleanSlug, quant: resolvedQuant, fwht: effectiveFwht });
    this.jobManager.activeConversionJobId = job.id;
    this.writingPaths.add(resolvedOut);

    (async () => {
      try {
        await runRelicConversionSubprocess({
          exportScriptPath: this.exportScriptPath,
          relicProjectRoot: this.relicProjectRoot,
          stagingDir: sourceDir,
          outRelicPath,
          quant: resolvedQuant,
          fwht: effectiveFwht,
          estimatedInputBytes: stagingInfo.totalBytes,
          statfsFn: this.statfsFn,
          spawnImpl: this.spawnImpl,
          registerProcess: (ctrl) => { job.cancelFn = ctrl.kill; },
          onProgress: (p) => this.jobManager.notify(job, p),
        });

        const sourceHints = await this._readSourceModelHints(sourceDir);
        const recommendedSampling = recMatch?.recommendedSampling || undefined;
        const metadata = {
          slug: cleanSlug,
          displayName: recMatch?.displayName || stagingInfo.displayName || cleanSlug,
          geminiTier: recMatch?.geminiTier || undefined,
          sourceRepo: stagingInfo.sourceRepo,
          quant: resolvedQuant,
          fwht: effectiveFwht,
          convertedAt: new Date().toISOString(),
        };
        const maxSeqLen = sourceHints.max_seq_len ?? recMatch?.recommendedMaxSeqLen;
        if (Number.isFinite(Number(maxSeqLen)) && Number(maxSeqLen) > 0) metadata.max_seq_len = Number(maxSeqLen);
        if (typeof sourceHints.chat_template === 'string' && sourceHints.chat_template.trim()) {
          metadata.chat_template = sourceHints.chat_template;
        }
        const sampling = sourceHints.sampling || recommendedSampling;
        if (sampling && typeof sampling === 'object') metadata.sampling = sampling;
        await fsp.writeFile(path.join(outFolder, 'metadata.json'), JSON.stringify(metadata, null, 2), 'utf8');

        // Deja una sola fuente (BF16/F16) dentro de models/<slug>/source/.
        // Nunca se borra el .relic; solo cuantizaciones alternativas y .part.
        try {
          const pruned = await pruneAlternateSources(sourceDir);
          if (pruned.removed.length > 0) {
            console.log(`[ModelsService] Fuentes podadas en ${cleanSlug}: ${pruned.removed.join(', ')} (se conserva ${pruned.kept})`);
          }
        } catch (err) {
          console.warn('[ModelsService] No se pudieron podar fuentes alternativas:', err.message);
        }

        if (removeStagingAfter) {
          await fsp.rm(sourceDir, { recursive: true, force: true });
        }

        const relModelId = path.relative(this.relicProjectRoot, outRelicPath).split(path.sep).join('/');
        if (autoWarmup) {
          try {
            await this.activateModel({ modelId: relModelId, draftModelId: null });
            await this.warmupModel();
          } catch {
            // No fallar la conversión si el motor está apagado
          }
        }
        this.jobManager.notify(job, {
          status: 'completed',
          pct: 100,
          stage: 'completed',
          detail: `Modelo convertido y guardado en ${relModelId}`,
          result: { modelId: relModelId, slug: cleanSlug },
        });
      } catch (err) {
        const isCancelled = err.code === 'ERR_CANCELLED';
        this.jobManager.notify(job, {
          status: isCancelled ? 'cancelled' : 'failed',
          stage: isCancelled ? 'cancelled' : 'error',
          detail: err.message,
          error: {
            code: err.code || 'ERR_CONVERSION_FAILED',
            title: err.title || (isCancelled ? 'Conversión cancelada' : 'Fallo en la conversión a .relic'),
            message: err.message,
            hint: err.hint || 'Verifica la arquitectura del modelo y el espacio disponible en disco.',
          },
        });
      } finally {
        this.writingPaths.delete(resolvedOut);
        if (this.jobManager.activeConversionJobId === job.id) {
          this.jobManager.activeConversionJobId = null;
        }
      }
    })();

    return this.jobManager.serialize(job);
  }

  async deleteInstalledModel(modelId) {
    if (!modelId || typeof modelId !== 'string') {
      const err = new Error('modelId inválido.');
      err.httpStatus = 400;
      throw err;
    }

    const normId = modelId.replace(/^[/\\]+/, '').split('\\').join('/').toLowerCase();
    const installed = await scanInstalledRelicModels(this.modelsDir, this.relicProjectRoot, this.writingPaths);
    const target = installed.find((m) => {
      const mId = m.id.toLowerCase();
      const mRel = m.relativePath.toLowerCase();
      const mSlug = m.slug.toLowerCase();
      return (
        mId === normId ||
        mRel === normId ||
        mSlug === normId ||
        mId.endsWith(normId) ||
        normId.endsWith(mId)
      );
    });

    if (!target) {
      const err = new Error(`El modelo "${modelId}" no existe en models/.`);
      err.httpStatus = 404;
      throw err;
    }

    // Proteger el modelo activo
    const registry = await this.registryStore.readRegistry();
    const activeId = (registry.activeModelId || installed[0]?.id || '').toLowerCase();
    if (target.id.toLowerCase() === activeId || target.slug.toLowerCase() === activeId || target.relativePath.toLowerCase() === activeId) {
      const err = new Error('No puedes eliminar el modelo actualmente activo. Activa otro modelo antes de eliminarlo.');
      err.httpStatus = 409;
      throw err;
    }

    if (this.jobManager.hasRunningJobForSlug(target.slug)) {
      const err = new Error('Cancela primero las tareas en curso sobre este modelo antes de eliminarlo.');
      err.httpStatus = 409;
      throw err;
    }

    const absModelPath = path.resolve(this.relicProjectRoot, target.relativePath);
    await fsp.rm(absModelPath, { force: true });

    // Si el directorio del modelo queda sin más archivos .relic o .gguf, o es models/<slug>, limpiamos
    const modelDir = path.dirname(absModelPath);
    if (path.resolve(modelDir) !== path.resolve(this.modelsDir)) {
      try {
        const remaining = await fsp.readdir(modelDir);
        // Si solo queda metadata.json o está vacío, eliminamos la carpeta
        if (remaining.length === 0 || (remaining.length === 1 && remaining[0] === 'metadata.json')) {
          await fsp.rm(modelDir, { recursive: true, force: true });
        }
      } catch {
        // Ignorar si ya fue removido
      }
    }

    return { deleted: target.id, slug: target.slug };
  }

  async deleteModelSource(modelId) {
    const cleanSlug = String(modelId || '').replace(/[^a-zA-Z0-9._-]/g, '');
    if (!cleanSlug) {
      const err = new Error('modelId inválido.');
      err.httpStatus = 400;
      throw err;
    }
    if (this.jobManager.hasRunningJobForSlug(cleanSlug)) {
      const err = new Error('Cancela primero la tarea activa sobre este modelo antes de borrar su carpeta source.');
      err.httpStatus = 409;
      throw err;
    }
    await fsp.rm(sourceDirForModel(this.modelsDir, cleanSlug), { recursive: true, force: true });
    return { deleted: cleanSlug };
  }

  /** Alias retrocompatible para deleteModelSource */
  async deleteStaging(stagingId) {
    return this.deleteModelSource(stagingId);
  }

  async activateModel({ modelId, draftModelId = null }) {
    if (!modelId || typeof modelId !== 'string') {
      const err = new Error('Debes especificar modelId.');
      err.httpStatus = 400;
      throw err;
    }

    const installed = await scanInstalledRelicModels(this.modelsDir, this.relicProjectRoot, this.writingPaths);
    const target = installed.find((m) => m.id === modelId || m.slug === modelId);
    if (!target) {
      const absCandidate = path.resolve(this.relicProjectRoot, modelId);
      if (this.writingPaths.has(absCandidate)) {
        const err = new Error('Ese modelo aún se está convirtiendo y escribiendo en disco. Espera a que finalice.');
        err.code = 'ERR_MODEL_WRITING';
        err.httpStatus = 409;
        throw err;
      }
      const err = new Error(`El modelo "${modelId}" no existe en models/ o no es un archivo .relic válido.`);
      err.code = 'ERR_MODEL_NOT_FOUND';
      err.httpStatus = 404;
      throw err;
    }

    let resolvedDraftId = null;
    if (draftModelId) {
      const draft = installed.find((m) => m.id === draftModelId || m.slug === draftModelId);
      if (!draft) {
        const err = new Error(`El modelo draft "${draftModelId}" no existe en models/.`);
        err.code = 'ERR_DRAFT_NOT_FOUND';
        err.httpStatus = 404;
        throw err;
      }
      if (draft.vocabSize !== target.vocabSize) {
        const err = new Error(
          `El modelo draft (${draft.vocabSize} tokens) debe tener el mismo vocab_size que el modelo principal (${target.vocabSize} tokens).`
        );
        err.code = 'ERR_DRAFT_VOCAB_MISMATCH';
        err.httpStatus = 400;
        throw err;
      }
      resolvedDraftId = draft.id;
    }

    let resourceLimits = null;
    try {
      const { getResourceConfigStatus } = await import('./models/resourceConfigService.mjs');
      const rc = getResourceConfigStatus();
      resourceLimits = {
        max_inference_threads: rc.effective.threads_effective,
        max_context_tokens: rc.config.max_context_tokens,
        max_prefill_chunk_tokens: rc.config.max_prefill_chunk_tokens,
        power_profile: rc.config.power_profile,
        allow_swap_spill: rc.config.allow_swap_spill,
        ram_budget_mb: rc.effective.ram_effective_mb,
      };
    } catch (err) {
      console.warn('[ModelsService] Resource config load failed, using defaults:', err?.message || err);
    }
    const engineReloaded = await this.engineClient.reloadModel(target.relativePath, resolvedDraftId || '', resourceLimits);

    if (this.slotPersistence?.clearAllSnapshots) {
      await this.slotPersistence.clearAllSnapshots();
    }

    await this.registryStore.writeRegistry({
      activeModelId: target.id,
      activeDraftModelId: resolvedDraftId,
    });

    return {
      activeModelId: target.id,
      activeDraftModelId: resolvedDraftId,
      engineReloaded,
      model: target,
    };
  }
}
