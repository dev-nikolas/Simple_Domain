// Simple Domain — Agentic Gateway Configuration
// Exclusivo para integración nativa con RELIC Engine & Microkernel MCP
import path from 'node:path';

export const PORT = parseInt(process.env.PORT || '3000', 10);
export const HOST = process.env.HOST || '0.0.0.0';

export const RELIC_SERVER_URL = process.env.RELIC_SERVER_URL || process.env.RELIC_CORE_URL || process.env.RELIC_ENGINE_URL || 'http://127.0.0.1:8080';
export const RELIC_CORE_URL = process.env.RELIC_CORE_URL || (RELIC_SERVER_URL.endsWith('/v1/chat/completions')
  ? RELIC_SERVER_URL
  : `${RELIC_SERVER_URL.replace(/\/+$/, '')}/v1/chat/completions`);
export const RELIC_ENGINE_URL = RELIC_CORE_URL;
export const RELIC_ENGINE_BASE_URL = RELIC_SERVER_URL.replace(/\/+$/, '').split('/v1')[0];

export const CONVERSATIONAL_SERVER_URL = process.env.CONVERSATIONAL_SERVER_URL || process.env.CONVERSATIONAL_ENGINE_URL || 'http://127.0.0.1:8081';
export const CONVERSATIONAL_ENGINE_URL = CONVERSATIONAL_SERVER_URL.endsWith('/v1/chat/completions')
  ? CONVERSATIONAL_SERVER_URL
  : `${CONVERSATIONAL_SERVER_URL.replace(/\/+$/, '')}/v1/chat/completions`;
export const ENGINE_TIMEOUT_MS = parseInt(process.env.ENGINE_TIMEOUT_MS || '180000', 10);

export const SESSIONS_FILE = process.env.SESSIONS_FILE || path.resolve(process.cwd(), 'data', 'sessions.json');
export const MEMORY_FILE = process.env.MEMORY_FILE || path.resolve(process.cwd(), 'data', 'relic_memory.json');
export const QUARANTINE_DIR = process.env.QUARANTINE_DIR || path.resolve(process.cwd(), 'data', 'quarantine');

export const SLOTS_CACHE_DIR = process.env.SLOTS_CACHE_DIR || path.resolve(process.cwd(), 'data', 'slots_cache');
export const MAX_SLOTS_CACHE_BYTES = parseInt(process.env.MAX_SLOTS_CACHE_BYTES || '5368709120', 10); // 5 GB
export const KV_SAVE_TOKEN_THRESHOLD = parseInt(process.env.KV_SAVE_TOKEN_THRESHOLD || '500', 10);

export const DEFAULT_SYSTEM_PROMPT = process.env.DEFAULT_SYSTEM_PROMPT || '';

export const CONTROL_PLANE_URL = process.env.CONTROL_PLANE_URL || 'http://127.0.0.1:4100';
export const CONTROL_PLANE_SERVICE_TOKEN = process.env.CONTROL_PLANE_SERVICE_TOKEN || '';
export const ENABLE_CLOUD_BILLING = String(process.env.ENABLE_CLOUD_BILLING || 'false').toLowerCase() === 'true';

export const REDIS_URL = process.env.REDIS_URL || '';
export const DATABASE_URL = process.env.DATABASE_URL || process.env.ConnectionStrings__Postgres || '';
export const MAX_BODY_BYTES = parseInt(process.env.MAX_BODY_BYTES || '1048576', 10); // 1 MB
export const MAX_CONCURRENT_STREAMS_PER_USER = parseInt(process.env.MAX_CONCURRENT_STREAMS_PER_USER || '3', 10);
export const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

export const HARNESS_PACKS_ENABLED = String(process.env.HARNESS_PACKS_ENABLED || 'false').toLowerCase() === 'true';
export const HARNESS_PACKS_DIR = process.env.HARNESS_PACKS_DIR || path.resolve(process.cwd(), 'harness_packs');
export const HARNESS_PACK_ACTIVE_POINTER = process.env.HARNESS_PACK_ACTIVE_POINTER || 'active.json';
export const HARNESS_PACK_MAX_TOKENS = parseInt(process.env.HARNESS_PACK_MAX_TOKENS || '1500', 10);
export const HARNESS_PACK_RELOAD_MS = parseInt(process.env.HARNESS_PACK_RELOAD_MS || '0', 10); // 0 = solo arranque/reload explicito


export const config = {
  PORT,
  HOST,
  RELIC_CORE_URL,
  RELIC_ENGINE_URL,
  RELIC_ENGINE_BASE_URL,
  CONVERSATIONAL_ENGINE_URL,
  CONVERSATIONAL_SERVER_URL,
  ENGINE_TIMEOUT_MS,
  SESSIONS_FILE,
  MEMORY_FILE,
  QUARANTINE_DIR,
  SLOTS_CACHE_DIR,
  MAX_SLOTS_CACHE_BYTES,
  KV_SAVE_TOKEN_THRESHOLD,
  DEFAULT_SYSTEM_PROMPT,
  CONTROL_PLANE_URL,
  CONTROL_PLANE_SERVICE_TOKEN,
  ENABLE_CLOUD_BILLING,
  REDIS_URL,
  DATABASE_URL,
  MAX_BODY_BYTES,
  MAX_CONCURRENT_STREAMS_PER_USER,
  ALLOWED_ORIGINS,
  HARNESS_PACKS_ENABLED,
  HARNESS_PACKS_DIR,
  HARNESS_PACK_ACTIVE_POINTER,
  HARNESS_PACK_MAX_TOKENS,
  HARNESS_PACK_RELOAD_MS,
};
