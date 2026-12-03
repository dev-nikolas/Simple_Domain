/**
 * Simple Domain — Cliente HTTP para el Explorador de Archivos RELIC (/v1/fs)
 */

import { API_BASE_URL } from '../config/env';
import { getStoredToken } from './controlPlaneAuth';

export interface FsEntry {
  name: string;
  path: string;
  isDirectory: boolean;
  size?: number;
}

export type FsRoot = string | { name?: string; label?: string; path: string };

export interface FsBrowseResponse {
  currentPath: string;
  parentPath: string | null;
  roots?: FsRoot[];
  entries: FsEntry[];
}

function buildHeaders(extra?: Record<string, string>): Record<string, string> {
  const token = getStoredToken();
  return {
    ...extra,
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

async function parseJson<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const rawMsg = data?.error?.message || data?.error || data?.message;
    const msg = typeof rawMsg === 'string' && rawMsg ? rawMsg : `Error HTTP ${res.status}`;
    throw new Error(msg);
  }
  return data as T;
}

export async function browseFs(path?: string): Promise<FsBrowseResponse> {
  const qs = path ? `?path=${encodeURIComponent(path)}` : '';
  const res = await fetch(`${API_BASE_URL}/v1/fs/browse${qs}`, {
    headers: buildHeaders(),
    signal: AbortSignal.timeout(15000),
  });
  const data = await parseJson<FsBrowseResponse & { items?: FsEntry[] }>(res);
  return {
    currentPath: data.currentPath || '',
    parentPath: data.parentPath ?? null,
    roots: Array.isArray(data.roots) ? data.roots : undefined,
    entries: Array.isArray(data.entries) ? data.entries : Array.isArray(data.items) ? data.items : [],
  };
}

export async function createFsFolder(parentPath: string, name: string): Promise<{ path: string }> {
  const res = await fetch(`${API_BASE_URL}/v1/fs/mkdir`, {
    method: 'POST',
    headers: buildHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ parentPath, name }),
    signal: AbortSignal.timeout(15000),
  });
  return parseJson<{ path: string }>(res);
}
