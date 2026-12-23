// Simple Domain — Redis response cache (fail-open)
// Cachea respuestas JSON de endpoints GET semi-estáticos.

import { REDIS_URL } from '../config.mjs';

let client = null;
let initTried = false;
let available = false;
let lastInitAt = 0;
const RETRY_MS = 5000;

async function getClient() {
  const url = String(process.env.REDIS_URL || REDIS_URL || '').trim();
  if (!url) return null;
  if (client && available) return client;
  const now = Date.now();
  if (initTried && !available && (now - lastInitAt) < RETRY_MS) return null;
  initTried = true;
  lastInitAt = now;
  try {
    if (client) {
      try { await client.quit(); } catch { try { client.disconnect(); } catch (discErr) { console.warn('[ResponseCache] Redis disconnect error:', discErr?.message || discErr); } }
      client = null;
    }
    const mod = await import('ioredis');
    const Redis = mod.default || mod.Redis || mod;
    const c = new Redis(url, {
      lazyConnect: true,
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
      connectTimeout: 800,
      retryStrategy: () => null,
    });
    c.on('error', () => { available = false; });
    c.on('end', () => { available = false; });
    c.on('ready', () => { available = true; });
    await c.connect();
    client = c;
    available = true;
    return client;
  } catch (err) {
    available = false;
    if (client) {
      try { client.disconnect(); } catch (discErr) { console.warn('[ResponseCache] Redis cleanup disconnect error:', discErr?.message || discErr); }
      client = null;
    }
    console.warn('[ResponseCache] Redis no disponible, cache deshabilitado:', err?.message || err);
    return null;
  }
}

export async function cacheGetJson(key) {
  try {
    const c = await getClient();
    if (!c) return null;
    const raw = await c.get(key);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    available = false;
    return null;
  }
}

export async function cacheSetJson(key, value, ttlSeconds = 30) {
  try {
    const c = await getClient();
    if (!c) return false;
    await c.set(key, JSON.stringify(value), 'EX', Math.max(1, ttlSeconds));
    return true;
  } catch {
    available = false;
    return false;
  }
}

export async function cacheDelPrefix(prefix) {
  try {
    const c = await getClient();
    if (!c) return 0;
    const pattern = `${prefix}*`;
    let cursor = '0';
    let deleted = 0;
    do {
      const [nextCursor, keys] = await c.scan(cursor, 'MATCH', pattern, 'COUNT', 100);
      cursor = String(nextCursor);
      if (Array.isArray(keys) && keys.length > 0) {
        await c.del(...keys);
        deleted += keys.length;
      }
    } while (cursor !== '0');
    return deleted;
  } catch {
    available = false;
    return 0;
  }
}

export async function cacheDel(key) {
  try {
    const c = await getClient();
    if (!c) return false;
    await c.del(key);
    return true;
  } catch {
    available = false;
    return false;
  }
}

export async function closeResponseCacheRedis() {
  available = false;
  initTried = false;
  lastInitAt = 0;
  const current = client;
  client = null;
  if (!current) return;
  try {
    if (typeof current.quit === 'function') {
      await current.quit();
    } else if (typeof current.disconnect === 'function') {
      current.disconnect();
    }
  } catch {
    try {
      current.disconnect?.();
    } catch {
      // ignore
    }
  }
}
