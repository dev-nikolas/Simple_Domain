// Simple Domain — Almacén Local Cifrado BYOK para Modo Local Standalone (AES-256-GCM)
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const DEFAULT_PATH = path.resolve(process.cwd(), 'data', 'local_external_credentials.json');
const ALLOWED_PROVIDERS = new Set(['gemini', 'qwen', 'openai_compatible', 'aws_bedrock', 'azure_openai']);

function deriveLocalKey() {
  const seed = process.env.CONTROL_PLANE_ENCRYPTION_KEY
    || process.env.CONTROL_PLANE_SECRET
    || 'relic-local-byok-fallback-key';
  return crypto.createHash('sha256').update(`relic:local:byok:${seed}`).digest();
}

function encryptSecret(plain) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', deriveLocalKey(), iv);
  const enc = Buffer.concat([cipher.update(String(plain), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `enc:local:${iv.toString('base64')}:${tag.toString('base64')}:${enc.toString('base64')}`;
}

function decryptSecret(encoded) {
  const parts = String(encoded || '').split(':');
  if (parts.length !== 5 || parts[0] !== 'enc' || parts[1] !== 'local') return '';
  const iv = Buffer.from(parts[2], 'base64');
  const tag = Buffer.from(parts[3], 'base64');
  const data = Buffer.from(parts[4], 'base64');
  const decipher = crypto.createDecipheriv('aes-256-gcm', deriveLocalKey(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
}

function maskSecret(secret) {
  const s = String(secret || '');
  return s.length <= 8 ? '••••' : `${s.slice(0, 4)}••••${s.slice(-4)}`;
}

function toPublicItem(row) {
  return {
    id: row.id,
    provider: row.provider,
    label: row.label,
    maskedHint: row.maskedHint,
    region: row.region || '',
    endpoint: row.endpoint || '',
    deployment: row.deployment || '',
    timeoutMs: row.timeoutMs || 30000,
    enabled: row.enabled !== false,
    createdAt: row.createdAt,
  };
}

export class LocalByokStore {
  constructor(storePath = DEFAULT_PATH) {
    this.storePath = storePath;
  }

  readAll() {
    try {
      if (!fs.existsSync(this.storePath)) return [];
      const parsed = JSON.parse(fs.readFileSync(this.storePath, 'utf8'));
      return Array.isArray(parsed) ? parsed : [];
    } catch (err) {
      console.warn('[LocalByokStore] Error leyendo credenciales locales:', err?.message || err);
      return [];
    }
  }

  writeAll(rows) {
    fs.mkdirSync(path.dirname(this.storePath), { recursive: true });
    fs.writeFileSync(this.storePath, JSON.stringify(rows, null, 2), 'utf8');
  }

  listPublic() {
    return this.readAll().map(toPublicItem);
  }

  create(payload) {
    const provider = String(payload?.provider || '').trim().toLowerCase();
    const secret = String(payload?.secret || '').trim();
    if (!ALLOWED_PROVIDERS.has(provider)) return { ok: false, status: 400, error: 'Proveedor externo no soportado.' };
    if (!secret) return { ok: false, status: 400, error: 'API Key / secreto requerido.' };

    const row = {
      id: `loc_cred_${crypto.randomUUID().slice(0, 12)}`,
      provider,
      label: String(payload?.label || provider).trim(),
      secretEnc: encryptSecret(secret),
      maskedHint: maskSecret(secret),
      region: String(payload?.region || '').trim(),
      endpoint: String(payload?.endpoint || '').trim(),
      deployment: String(payload?.deployment || '').trim(),
      timeoutMs: Math.min(180000, Math.max(1000, Number(payload?.timeoutMs) || 30000)),
      enabled: payload?.enabled !== false,
      createdAt: new Date().toISOString(),
    };
    const rows = this.readAll();
    rows.unshift(row);
    this.writeAll(rows);
    return { ok: true, status: 201, item: toPublicItem(row) };
  }

  remove(id) {
    const rows = this.readAll();
    const next = rows.filter((r) => r.id !== id);
    if (next.length === rows.length) return false;
    this.writeAll(next);
    return true;
  }

  resolveForProvider(provider, credentialId = null) {
    const rows = this.readAll().filter((r) => r.enabled !== false && r.provider === provider);
    const match = credentialId ? rows.find((r) => r.id === credentialId) : rows[0];
    if (!match) return { allowed: false, status: 424, code: 'EXTERNAL_CREDENTIAL_MISSING', error: `No hay credencial local configurada para ${provider}.` };
    return {
      allowed: true,
      source: 'local_byok',
      provider: match.provider,
      secret: decryptSecret(match.secretEnc),
      region: match.region,
      endpoint: match.endpoint,
      deployment: match.deployment,
      timeoutMs: match.timeoutMs,
    };
  }
}

export const defaultLocalByokStore = new LocalByokStore();
