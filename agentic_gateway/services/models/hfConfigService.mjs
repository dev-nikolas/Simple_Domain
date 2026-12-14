import fs from 'fs';
import path from 'path';

const DATA_DIR = process.env.RELIC_DATA_DIR || '/data/relic';
const CONFIG_DIR = path.join(DATA_DIR, 'config');
const CONFIG_FILE = path.join(CONFIG_DIR, 'hf.json');

function ensureDir() {
  fs.mkdirSync(CONFIG_DIR, { recursive: true });
}

function readRaw() {
  try {
    const raw = fs.readFileSync(CONFIG_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function getStoredHfToken() {
  const cfg = readRaw();
  const token = typeof cfg.hfToken === 'string' ? cfg.hfToken.trim() : '';
  return token;
}

export function getHfConfigStatus() {
  const token = getStoredHfToken();
  return {
    configured: Boolean(token),
    maskedToken: token ? `${token.slice(0, 4)}…${token.slice(-4)}` : null,
    source: token ? 'stored' : (String(process.env.HF_TOKEN || '').trim() ? 'env' : 'none'),
  };
}

export function resolveHfToken(explicitToken = '') {
  const explicit = String(explicitToken || '').trim();
  if (explicit) return explicit;
  const stored = getStoredHfToken();
  if (stored) return stored;
  return String(process.env.HF_TOKEN || '').trim();
}

export function saveHfToken(token) {
  const clean = String(token || '').trim();
  ensureDir();
  const next = { hfToken: clean, updatedAt: new Date().toISOString() };
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(next, null, 2), 'utf8');
  try { fs.chmodSync(CONFIG_FILE, 0o600); } catch (err) {
    console.warn('[HfConfigService] chmod 0600 skipped:', err?.message || err);
  }
  return getHfConfigStatus();
}

export function clearHfToken() {
  ensureDir();
  const next = { hfToken: '', updatedAt: new Date().toISOString() };
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(next, null, 2), 'utf8');
  return getHfConfigStatus();
}
