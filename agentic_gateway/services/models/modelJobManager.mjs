// Simple Domain — Model Job Manager (SRP: ciclo de vida de jobs de descarga/conversión y pub/sub SSE)
import crypto from 'node:crypto';

const DEFAULT_JOB_TTL_MS = 30 * 60 * 1000; // 30 min
const DEFAULT_MAX_JOBS = 200;
const TERMINAL_STATUSES = new Set(['completed', 'failed', 'cancelled']);

export class ModelJobManager {
  constructor({ jobTtlMs = DEFAULT_JOB_TTL_MS, maxJobs = DEFAULT_MAX_JOBS } = {}) {
    this.jobs = new Map();
    this.activeConversionJobId = null;
    this.jobTtlMs = Number.isFinite(Number(jobTtlMs)) && Number(jobTtlMs) > 0 ? Number(jobTtlMs) : DEFAULT_JOB_TTL_MS;
    this.maxJobs = Number.isFinite(Number(maxJobs)) && Number(maxJobs) > 0 ? Math.trunc(maxJobs) : DEFAULT_MAX_JOBS;
  }

  pruneOldJobs(now = Date.now()) {
    for (const [id, job] of this.jobs.entries()) {
      if (!TERMINAL_STATUSES.has(job.status)) continue;
      const updatedMs = Date.parse(job.updatedAt || job.createdAt || '') || 0;
      if (now - updatedMs >= this.jobTtlMs) {
        this.jobs.delete(id);
      }
    }
    if (this.jobs.size <= this.maxJobs) return;
    const finished = [];
    for (const [id, job] of this.jobs.entries()) {
      if (!TERMINAL_STATUSES.has(job.status)) continue;
      finished.push({ id, ts: Date.parse(job.updatedAt || job.createdAt || '') || 0 });
    }
    finished.sort((a, b) => a.ts - b.ts);
    let idx = 0;
    while (this.jobs.size > this.maxJobs && idx < finished.length) {
      this.jobs.delete(finished[idx].id);
      idx += 1;
    }
  }

  createJob(type, meta) {
    this.pruneOldJobs();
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

  notify(job, patch = {}) {
    if (patch.logLine) {
      job.logs.push(patch.logLine);
      if (job.logs.length > 120) job.logs.shift();
    }
    const { logLine: _ignored, ...rest } = patch;
    Object.assign(job, rest, { updatedAt: new Date().toISOString() });
    const snap = this.serialize(job);
    for (const fn of job.listeners) {
      try {
        fn(snap);
      } catch (err) {
        console.warn('[ModelJobManager] Error notificando listener SSE:', err.message);
      }
    }
    if (TERMINAL_STATUSES.has(job.status)) {
      this.pruneOldJobs();
    }
  }

  serialize(job) {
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

  get(jobId) {
    const job = this.jobs.get(jobId);
    return job ? this.serialize(job) : null;
  }

  getRunning() {
    return Array.from(this.jobs.values())
      .filter((j) => j.status === 'running')
      .map((j) => this.serialize(j));
  }

  findRunningDownload(slug) {
    for (const j of this.jobs.values()) {
      if (j.type === 'download' && j.status === 'running' && j.meta?.stagingId === slug) {
        return j;
      }
    }
    return null;
  }

  hasRunningJobForSlug(slug) {
    for (const j of this.jobs.values()) {
      if (j.status === 'running' && j.meta?.stagingId === slug) return true;
    }
    return false;
  }

  getRunningConversion() {
    if (!this.activeConversionJobId) return null;
    const running = this.jobs.get(this.activeConversionJobId);
    return running && running.status === 'running' ? running : null;
  }

  subscribe(jobId, callback) {
    const job = this.jobs.get(jobId);
    if (!job) return null;
    job.listeners.add(callback);
    callback(this.serialize(job));
    return () => job.listeners.delete(callback);
  }

  async cancel(jobId) {
    const job = this.jobs.get(jobId);
    if (!job) {
      const err = new Error('Trabajo no encontrado.');
      err.httpStatus = 404;
      throw err;
    }
    if (job.status === 'running' && job.cancelFn) {
      await job.cancelFn();
    }
    return this.serialize(job);
  }
}
