// Simple Domain — Servicio Orquestador de Modelos RELIC (Fachada SRP sin rutas hardcodeadas)
import crypto from 'node:crypto';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { RECOMMENDED_MODELS, slugifyModelSource } from './models/recommendedCatalog.mjs';
import { scanInstalledRelicModels } from './models/relicHeaderReader.mjs';
import { inspectStagingFolder, scanAllStagingFolders } from './models/stagingInspector.mjs';
import { downloadModelToStaging } from './models/hfDownloader.mjs';
import { runRelicConversionSubprocess } from './models/conversionRunner.mjs';
import { analyzeModelTarget, browseModelsDirectory, resolveSafeModelsPath } from './models/fileBrowser.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export class ModelsService {
  constructor({
    relicProjectRoot,
    modelsDir,
    relicEngineBaseUrl = 'http://127.0.0.1:8080',
    slotPersistence = null,
    fetchImpl = globalThis.fetch,
    statfsFn = fsp.statfs,
    spawnImpl = undefined,
    defaultHfOrigin = 'https://huggingface.co',
  } = {}) {
    // Resolución 100% relativa respecto a la ubicación actual del proyecto
    this.relicProjectRoot = path.resolve(
      relicProjectRoot || process.env.RELIC_PROJECT_ROOT || path.resolve(__dirname, '..', '..', '..', 'RELIC-project')
    );
    this.modelsDir = path.resolve(modelsDir || process.env.RELIC_MODELS_DIR || path.join(this.relicProjectRoot, 'models'));
    this.stagingRoot = path.join(this.modelsDir, 'staging');
    this.catalogRoot = path.join(this.modelsDir, 'catalog');
    this.registryPath = path.join(this.modelsDir, 'registry.json');
    this.exportScriptPath = path.join(this.relicProjectRoot, 'tools', 'export_base_and_golden.py');

    this.relicEngineBaseUrl = relicEngineBaseUrl.replace(/\/+$/, '');
    this.slotPersistence = slotPersistence;
    this.fetchImpl = fetchImpl;
    this.statfsFn = statfsFn;
    this.spawnImpl = spawnImpl;
    this.defaultHfOrigin = defaultHfOrigin;

    this.jobs = new Map();
    this.activeConversionJobId = null;
    this.writingPaths = new Set();
  }

  async ensureDirectories() {
    await fsp.mkdir(this.stagingRoot, { recursive: true });
    await fsp.mkdir(this.catalogRoot, { recursive: true });
  }

  async readRegistry() {
    try {
      return JSON.parse(await fsp.readFile(this.registryPath, 'utf8'));
    } catch (err) {
      if (err.code !== 'ENOENT') console.warn('[ModelsService] registry.json ilegible:', err.message);
      return { activeModelId: 'models/relic_core.relic', activeDraftModelId: null };
    }
  }

  async writeRegistry(patch) {
    const cur = await this.readRegistry();
    const next = { ...cur, ...patch, updatedAt: new Date().toISOString() };
    await fsp.mkdir(this.modelsDir, { recursive: true });
    await fsp.writeFile(this.registryPath, JSON.stringify(next, null, 2), 'utf8');
    return next;
  }

  async queryEngineModels() {
    try {
      const res = await this.fetchImpl(`${this.relicEngineBaseUrl}/v1/models`, {
        signal: AbortSignal.timeout(2500),
      });
      if (!res.ok) return { online: false, activePath: null, draftPath: null, speculativeActive: false };
      const data = await res.json();
      const first = data?.data?.[0];
      const meta = first?.relic_meta || {};
      return {
        online: true,
        activePath: meta.path || first?.id || null,
        draftPath: meta.draft_path || null,
        speculativeActive: Boolean(meta.speculative_active),
        meta,
      };
    } catch (err) {
      if (err.name !== 'TimeoutError') {
        // Engine offline es normal cuando el usuario aún no levantó :8080
      }
      return { online: false, activePath: null, draftPath: null, speculativeActive: false };
    }
  }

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
      scanAllStagingFolders(this.stagingRoot),
      this.readRegistry(),
      this.queryEngineModels(),
      this.getFreeDiskBytes(),
    ]);

    let activeModelId = engine.activePath || registry.activeModelId || installed[0]?.id || null;
    // Si el motor antiguo devuelve "relic_core", normalizar al id relativo real
    if (activeModelId === 'relic_core') {
      const coreMatch = installed.find((m) => m.slug === 'relic_core');
      if (coreMatch) activeModelId = coreMatch.id;
    }

    const activeDraftModelId = engine.online
      ? engine.draftPath || null
      : registry.activeDraftModelId || null;

    const installedSlugs = new Set(installed.map((m) => m.slug.toLowerCase()));
    const installedRepos = new Set(installed.map((m) => (m.sourceRepo || '').toLowerCase()).filter(Boolean));
    const stagingBySlug = new Map(staging.map((s) => [s.stagingId.toLowerCase(), s]));

    const recommended = RECOMMENDED_MODELS.map((rec) => {
      const slug = slugifyModelSource(rec.repoId);
      const isInstalled =
        installedRepos.has(rec.repoId.toLowerCase()) ||
        installedSlugs.has(slug) ||
        installedSlugs.has(rec.id.toLowerCase());
      const stg = stagingBySlug.get(slug);
      return {
        ...rec,
        slug,
        installState: isInstalled ? 'installed' : stg ? `staging_${stg.status}` : 'not_downloaded',
        stagingId: stg?.stagingId || null,
      };
    });

    const activeJobs = Array.from(this.jobs.values())
      .filter((j) => j.status === 'running')
      .map((j) => this.serializeJob(j));

    return {
      activeModelId,
      activeDraftModelId,
      engineOnline: engine.online,
      speculativeActive: engine.speculativeActive,
      engineWarmedUp: Boolean(engine.meta?.warmed_up),
      freeDiskBytes,
      freeDiskGB: freeDiskBytes !== null ? Math.round((freeDiskBytes / 1024 ** 3) * 100) / 100 : null,
      modelsRootRelative: 'models/',
      installed,
      staging,
      recommended,
      activeJobs,
    };
  }

  createJobRecord(type, meta) {
    const id = `job_${type}_${crypto.randomUUID().slice(0, 8)}`;
    const job = {
      id,
      type,
      status: 'running',
      pct: 0,
      stage: 'initializing',
      detail: 'Inicializando tarea...',
      bytesDownloaded: 0,
      totalBytes: 0,
      speedMBps: 0,
      logs: [],
      error: null,
      result: null,
      meta,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      listeners: new Set(),
      cancelFn: null,
    };
    this.jobs.set(id, job);
    return job;
  }

  notifyJobUpdate(job, patch = {}) {
    if (patch.logLine) {
      job.logs.push(patch.logLine);
      if (job.logs.length > 120) job.logs.shift();
    }
    const { logLine: _ignored, ...rest } = patch;
    Object.assign(job, rest, { updatedAt: new Date().toISOString() });
    const snap = this.serializeJob(job);
    for (const fn of job.listeners) {
      try {
        fn(snap);
      } catch (err) {
        console.warn('[ModelsService] Error notificando listener SSE:', err.message);
      }
    }
  }

  serializeJob(job) {
    return {
      id: job.id,
      type: job.type,
      status: job.status,
      pct: job.pct,
      stage: job.stage,
      detail: job.detail,
      bytesDownloaded: job.bytesDownloaded,
      totalBytes: job.totalBytes,
      speedMBps: job.speedMBps,
      logs: job.logs.slice(-40),
      error: job.error,
      result: job.result,
      meta: job.meta,
      createdAt: job.createdAt,
      updatedAt: job.updatedAt,
    };
  }

  getJob(jobId) {
    const job = this.jobs.get(jobId);
    return job ? this.serializeJob(job) : null;
  }

  subscribeJob(jobId, callback) {
    const job = this.jobs.get(jobId);
    if (!job) return null;
    job.listeners.add(callback);
    callback(this.serializeJob(job));
    return () => job.listeners.delete(callback);
  }

  async startDownload(source) {
    await this.ensureDirectories();
    const slug = slugifyModelSource(source);
    const stagingDir = path.join(this.stagingRoot, slug);

    // Evitar duplicar descarga sobre el mismo slug si ya está corriendo
    for (const j of this.jobs.values()) {
      if (j.type === 'download' && j.status === 'running' && j.meta?.stagingId === slug) {
        return this.serializeJob(j);
      }
    }

    const abortController = new AbortController();
    const job = this.createJobRecord('download', { source, stagingId: slug });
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
          onProgress: (p) => this.notifyJobUpdate(job, p),
        });
        const inspected = await inspectStagingFolder(stagingDir);
        this.notifyJobUpdate(job, {
          status: 'completed',
          pct: 100,
          stage: 'ready_to_convert',
          detail: 'Descarga completada en models/staging/. Puedes iniciar el Paso 2 (Conversión a .relic).',
          result: { stagingId: slug, ...res, staging: inspected },
        });
      } catch (err) {
        const isCancelled = err.code === 'ERR_CANCELLED' || abortController.signal.aborted;
        this.notifyJobUpdate(job, {
          status: isCancelled ? 'cancelled' : 'failed',
          stage: isCancelled ? 'paused' : 'error',
          detail: err.message,
          error: {
            code: isCancelled ? 'ERR_CANCELLED' : err.code || 'ERR_DOWNLOAD_FAILED',
            title: isCancelled ? 'Descarga pausada' : 'Error en la descarga del modelo',
            message: err.message,
            hint: isCancelled
              ? 'Los fragmentos .part se conservaron en models/staging/. Pulsa Reanudar cuando quieras continuar.'
              : 'Verifica tu conexión a internet, el espacio libre en disco o el nombre del repositorio.',
          },
        });
      }
    })();

    return this.serializeJob(job);
  }

  async browseModels(relPath = '') {
    await this.ensureDirectories();
    const ov = await this.queryEngineModels();
    const activeRel = ov.activePath || '';
    return browseModelsDirectory(this.modelsDir, relPath, activeRel);
  }

  async analyzeTarget(targetPath = '') {
    await this.ensureDirectories();
    return analyzeModelTarget(this.modelsDir, targetPath, { statfsFn: this.statfsFn });
  }

  async startConversion({ stagingId, targetPath = null, quant = 'q4_0_4x4', fwht = true, removeStagingAfter = false }) {
    if (this.activeConversionJobId) {
      const running = this.jobs.get(this.activeConversionJobId);
      if (running && running.status === 'running') {
        const busyErr = new Error(
          `Ya hay una conversión en curso (${running.meta?.stagingId || running.id} al ${running.pct}%). Espera a que termine o cancélala antes de iniciar otra.`
        );
        busyErr.code = 'ERR_CONVERSION_BUSY';
        busyErr.httpStatus = 409;
        throw busyErr;
      }
    }

    let sourceDir = null;
    let cleanSlug = '';
    let stagingInfo = null;

    if (targetPath) {
      const resolved = await resolveSafeModelsPath(this.modelsDir, targetPath);
      sourceDir = resolved.canonTarget;
      cleanSlug = slugifyModelSource(path.basename(sourceDir).replace(/\.(gguf|relic)$/i, ''));
      const analyzed = await analyzeModelTarget(this.modelsDir, targetPath, { statfsFn: this.statfsFn });
      if (!analyzed.ok) {
        const err = new Error(analyzed.error?.explanation || 'El objetivo seleccionado no es convertible.');
        err.actionable = analyzed.error;
        err.httpStatus = 400;
        throw err;
      }
      stagingInfo = { totalBytes: analyzed.totalBytes, sourceRepo: targetPath, displayName: cleanSlug };
    } else {
      cleanSlug = String(stagingId || '').replace(/[^a-zA-Z0-9._-]/g, '');
      if (!cleanSlug) {
        const err = new Error('stagingId o targetPath inválido.');
        err.code = 'ERR_INVALID_STAGING_ID';
        err.httpStatus = 400;
        throw err;
      }
      sourceDir = path.join(this.stagingRoot, cleanSlug);
      stagingInfo = await inspectStagingFolder(sourceDir);
      if (!stagingInfo) {
        const err = new Error(`No existe la carpeta descargada models/staging/${cleanSlug}. Completa el Paso 1 primero.`);
        err.code = 'ERR_STAGING_NOT_FOUND';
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

    const stagingDir = sourceDir;

    const outFolder = path.join(this.catalogRoot, cleanSlug);
    const outRelicPath = path.join(outFolder, `${cleanSlug}.relic`);
    const resolvedOut = path.resolve(outRelicPath);

    const job = this.createJobRecord('convert', { stagingId: cleanSlug, quant, fwht: Boolean(fwht) });
    this.activeConversionJobId = job.id;
    this.writingPaths.add(resolvedOut);

    (async () => {
      try {
        await runRelicConversionSubprocess({
          exportScriptPath: this.exportScriptPath,
          relicProjectRoot: this.relicProjectRoot,
          stagingDir,
          outRelicPath,
          quant,
          fwht: Boolean(fwht),
          estimatedInputBytes: stagingInfo.totalBytes,
          statfsFn: this.statfsFn,
          spawnImpl: this.spawnImpl,
          registerProcess: (ctrl) => {
            job.cancelFn = ctrl.kill;
          },
          onProgress: (p) => this.notifyJobUpdate(job, p),
        });

        const recMatch = RECOMMENDED_MODELS.find((r) => slugifyModelSource(r.repoId) === cleanSlug);
        await fsp.writeFile(
          path.join(outFolder, 'metadata.json'),
          JSON.stringify(
            {
              slug: cleanSlug,
              displayName: recMatch?.displayName || stagingInfo.displayName || cleanSlug,
              geminiTier: recMatch?.geminiTier || undefined,
              sourceRepo: stagingInfo.sourceRepo,
              quant,
              fwht: Boolean(fwht),
              convertedAt: new Date().toISOString(),
            },
            null,
            2
          ),
          'utf8'
        );

        if (removeStagingAfter) {
          await fsp.rm(stagingDir, { recursive: true, force: true });
        }

        const relModelId = path.relative(this.relicProjectRoot, outRelicPath).split(path.sep).join('/');
        this.notifyJobUpdate(job, {
          status: 'completed',
          pct: 100,
          stage: 'completed',
          detail: `Modelo convertido y guardado en ${relModelId}`,
          result: { modelId: relModelId, slug: cleanSlug },
        });
      } catch (err) {
        const isCancelled = err.code === 'ERR_CANCELLED';
        this.notifyJobUpdate(job, {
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
        if (this.activeConversionJobId === job.id) {
          this.activeConversionJobId = null;
        }
      }
    })();

    return this.serializeJob(job);
  }

  async cancelJob(jobId) {
    const job = this.jobs.get(jobId);
    if (!job) {
      const err = new Error('Trabajo no encontrado.');
      err.httpStatus = 404;
      throw err;
    }
    if (job.status === 'running' && job.cancelFn) {
      await job.cancelFn();
    }
    return this.serializeJob(job);
  }

  async deleteStaging(stagingId) {
    const cleanSlug = String(stagingId || '').replace(/[^a-zA-Z0-9._-]/g, '');
    if (!cleanSlug) {
      const err = new Error('stagingId inválido.');
      err.httpStatus = 400;
      throw err;
    }
    // No borrar mientras una descarga o conversión activa lo esté usando
    for (const j of this.jobs.values()) {
      if (j.status === 'running' && j.meta?.stagingId === cleanSlug) {
        const err = new Error('Cancela primero la tarea activa sobre este modelo antes de borrar su carpeta staging.');
        err.httpStatus = 409;
        throw err;
      }
    }
    const target = path.join(this.stagingRoot, cleanSlug);
    await fsp.rm(target, { recursive: true, force: true });
    return { deleted: cleanSlug };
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

    // Intentar hot-reload en el motor C99 si está en línea
    let engineReloaded = false;
    try {
      const res = await this.fetchImpl(`${this.relicEngineBaseUrl}/v1/models/reload`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model_path: target.relativePath,
          draft_model_path: resolvedDraftId || '',
        }),
        signal: AbortSignal.timeout(30000),
      });
      if (res.ok) {
        engineReloaded = true;
      } else if (res.status !== 404) {
        const errBody = await res.json().catch(() => ({}));
        const err = new Error(errBody?.error?.message || `El motor C99 rechazó la recarga (HTTP ${res.status}).`);
        err.code = errBody?.error?.code || 'ERR_ENGINE_RELOAD';
        err.httpStatus = res.status;
        throw err;
      }
    } catch (err) {
      if (err.httpStatus) throw err;
      // Si el motor C99 está apagado (ECONNREFUSED), igual persistimos la selección en registry.json para el próximo arranque
      console.warn('[ModelsService] Motor C99 offline durante cambio de modelo; persistido en registry.json:', err.message);
    }

    // Purgar snapshots KV incompatibles del modelo anterior
    if (this.slotPersistence?.clearAllSnapshots) {
      await this.slotPersistence.clearAllSnapshots();
    }

    await this.writeRegistry({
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

  async warmupModel() {
    try {
      const res = await this.fetchImpl(`${this.relicEngineBaseUrl}/v1/models/warmup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(15000),
      });
      if (res.ok) {
        const data = await res.json().catch(() => ({ status: 'ok', warmed: true }));
        return { ok: true, data };
      }
      const errBody = await res.json().catch(() => ({}));
      const err = new Error(errBody?.error?.message || `Fallo al calentar modelo (HTTP ${res.status})`);
      err.httpStatus = res.status;
      throw err;
    } catch (err) {
      if (err.httpStatus) throw err;
      const wrapErr = new Error(`Motor C99 no disponible para warmup: ${err.message}`);
      wrapErr.httpStatus = 503;
      throw wrapErr;
    }
  }
}
