// Simple Domain — Connection Profile Service (Red Local / VPS + Dominio + SSH)
// Prohibido aceptar, persistir o registrar en logs llaves privadas SSH (PEM).
import fs from 'node:fs';
import path from 'node:path';
import { detectRequestTopology } from './requestTopologyDetector.mjs';

const PEM_PRIVATE_KEY_RE = /-----BEGIN\s+[A-Z0-9\s]*PRIVATE\s+KEY-----/i;
const MAX_BACKOFF_MS = 30_000;

export class ConnectionProfileService {
  constructor({ storePath = null } = {}) {
    this.storePath = storePath;
    this.configuredManually = false;
    this.profile = {
      mode: 'local_network',
      localUrl: '',
      vpsHost: '',
      sshUser: 'relic',
      sshPort: 22,
      sshKeyPath: '',
      sshKeyFingerprint: '',
      status: 'disconnected',
      reconnectAttempts: 0,
      nextRetryMs: 1000,
      lastCheckedAt: null,
      lastLatencyMs: null,
      lastError: null,
      recoverySteps: [],
    };
    this.loadPersisted();
  }

  loadPersisted() {
    if (!this.storePath) return;
    try {
      if (!fs.existsSync(this.storePath)) return;
      const raw = JSON.parse(fs.readFileSync(this.storePath, 'utf8'));
      if (raw && typeof raw === 'object') {
        this.profile = { ...this.profile, ...raw };
        this.configuredManually = true;
      }
    } catch (err) {
      console.warn('[ConnectionProfileService] No se pudo leer perfil persistido:', err?.message || err);
    }
  }

  savePersisted() {
    if (!this.storePath) return;
    try {
      fs.mkdirSync(path.dirname(this.storePath), { recursive: true });
      fs.writeFileSync(this.storePath, JSON.stringify(this.profile, null, 2), 'utf8');
    } catch (err) {
      console.warn('[ConnectionProfileService] No se pudo guardar perfil:', err?.message || err);
    }
  }

  static containsPrivateKeyMaterial(payload) {
    if (!payload || typeof payload !== 'object') return false;
    const forbiddenKeys = ['privateKey', 'sshPrivateKey', 'pem', 'keyContent'];
    for (const k of forbiddenKeys) {
      if (payload[k] !== undefined && String(payload[k]).trim() !== '') {
        return true;
      }
    }
    const serialized = JSON.stringify(payload);
    return PEM_PRIVATE_KEY_RE.test(serialized);
  }

  getSanitizedProfile() {
    return {
      mode: this.profile.mode,
      localUrl: this.profile.localUrl,
      vpsHost: this.profile.vpsHost,
      sshUser: this.profile.sshUser,
      sshPort: this.profile.sshPort,
      sshKeyPath: this.profile.sshKeyPath,
      sshKeyFingerprint: this.profile.sshKeyFingerprint,
      status: this.profile.status,
      reconnectAttempts: this.profile.reconnectAttempts,
      nextRetryMs: this.profile.nextRetryMs,
      lastCheckedAt: this.profile.lastCheckedAt,
      lastLatencyMs: this.profile.lastLatencyMs,
      lastError: this.profile.lastError,
      recoverySteps: this.profile.recoverySteps,
    };
  }

  getEffectiveProfile(req = null) {
    const base = this.getSanitizedProfile();
    const detected = detectRequestTopology(req, this.configuredManually ? base : null);
    if (!this.configuredManually && detected.topology !== 'local_loopback') {
      return {
        ...base,
        mode: 'vps_ssh',
        vpsHost: detected.host,
        status: 'connected',
        lastError: null,
        recoverySteps: [],
        detected,
      };
    }
    return {
      ...base,
      status: !this.configuredManually ? 'connected' : base.status,
      detected,
    };
  }

  updateProfile(payload) {
    if (ConnectionProfileService.containsPrivateKeyMaterial(payload)) {
      return {
        ok: false,
        status: 400,
        error: 'Llaves privadas SSH prohibidas en el servidor. Usa ruta local o agente SSH en tu equipo.',
      };
    }

    const mode = payload?.mode === 'vps_ssh' ? 'vps_ssh' : 'local_network';
    const sshPortNum = Number(payload?.sshPort || 22);
    if (!Number.isInteger(sshPortNum) || sshPortNum < 1 || sshPortNum > 65535) {
      return { ok: false, status: 400, error: 'Puerto SSH inválido (1-65535).' };
    }

    if (mode === 'vps_ssh' && !String(payload?.vpsHost || '').trim()) {
      return { ok: false, status: 400, error: 'Se requiere vpsHost o dominio para el modo vps_ssh.' };
    }

    this.profile = {
      ...this.profile,
      mode,
      localUrl: String(payload?.localUrl || '').trim(),
      vpsHost: String(payload?.vpsHost || '').trim(),
      sshUser: String(payload?.sshUser || 'relic').trim() || 'relic',
      sshPort: sshPortNum,
      sshKeyPath: String(payload?.sshKeyPath || '').trim(),
      sshKeyFingerprint: String(payload?.sshKeyFingerprint || '').trim(),
      lastError: null,
    };
    this.configuredManually = true;
    this.savePersisted();

    return { ok: true, profile: this.getSanitizedProfile() };
  }

  async probe({ fetchImpl = globalThis.fetch, timeoutMs = 3000 } = {}) {
    const targetUrl = this.resolveProbeUrl();
    if (!targetUrl) {
      this.markDisconnected('No hay URL destino configurada para probar la conexión.');
      return this.getSanitizedProfile();
    }

    const started = Date.now();
    try {
      const res = await fetchImpl(`${targetUrl}/health`, {
        method: 'GET',
        signal: AbortSignal.timeout(timeoutMs),
      });
      const latencyMs = Date.now() - started;
      if (res.ok) {
        this.profile.status = 'connected';
        this.profile.reconnectAttempts = 0;
        this.profile.nextRetryMs = 1000;
        this.profile.lastError = null;
        this.profile.recoverySteps = [];
      } else {
        this.profile.status = 'degraded';
        this.profile.lastError = `Destino respondió HTTP ${res.status}`;
        this.profile.recoverySteps = ['Verifica que el servicio gateway en el destino esté activo.'];
      }
      this.profile.lastLatencyMs = latencyMs;
      this.profile.lastCheckedAt = new Date().toISOString();
      return this.getSanitizedProfile();
    } catch (err) {
      this.markDisconnected(err?.message || 'Timeout o conexión rechazada');
      return this.getSanitizedProfile();
    }
  }

  resolveProbeUrl() {
    const raw = this.profile.mode === 'vps_ssh' ? this.profile.vpsHost : this.profile.localUrl;
    const trimmed = String(raw || '').trim().replace(/\/+$/, '');
    if (!trimmed) return '';
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    return `https://${trimmed}`;
  }

  markDisconnected(reason) {
    const attempts = this.profile.reconnectAttempts + 1;
    this.profile.status = 'disconnected';
    this.profile.reconnectAttempts = attempts;
    this.profile.nextRetryMs = Math.min(MAX_BACKOFF_MS, 1000 * (2 ** Math.min(attempts, 5)));
    this.profile.lastCheckedAt = new Date().toISOString();
    this.profile.lastLatencyMs = null;
    this.profile.lastError = reason;
    this.profile.recoverySteps = this.profile.mode === 'vps_ssh'
      ? [
          `Verifica tu túnel SSH: ssh -N -L 3001:127.0.0.1:3001 ${this.profile.sshUser}@${this.profile.vpsHost || '<vps>'} -p ${this.profile.sshPort}`,
          'Confirma que tu agente SSH local tenga cargada la llave autorizada (ssh-add -l).',
        ]
      : [
          'Verifica que el servidor en red local esté encendido y accesible en el puerto configurado.',
          'Comprueba que tu API Key de gateway (rlk_gw_*) no haya sido revocada.',
        ];
  }
}

export const defaultConnectionProfileService = new ConnectionProfileService({
  storePath: path.resolve(process.cwd(), 'data', 'connection_profile.json'),
});
