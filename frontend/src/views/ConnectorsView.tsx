/**
 * Simple Domain — Conectores y Herramientas (/admin/connectors y /user/connectors)
 * Consulta /v1/connectors con Bearer token; modo solo lectura para userRole === 'user'.
 */

import React, { useCallback, useEffect, useState } from 'react';
import { Lock, Plus, RefreshCw, Search, X } from 'lucide-react';
import { buildApiUrl } from '../config/endpoints';
import { getStoredToken } from '../services/controlPlaneAuth';
import { BaseConnectorsSection, SYSTEM_CONNECTORS } from './sections/BaseConnectorsSection';
import {
  ConnectorToolItem,
  ConnectorToolsCatalogSection,
} from './sections/ConnectorsCatalogSection';
import { ExternalMcpPanel } from '../components/abilities/ExternalMcpPanel';
import { OpenAiSdkPanel } from '../components/models/OpenAiSdkPanel';

type PackFilter = 'all' | 'console' | 'documents' | 'network' | 'web_memory' | 'relic_mcp' | 'connectors';

const FILTER_CHIPS: Array<{ id: PackFilter; label: string }> = [
  { id: 'all', label: 'Todo' },
  { id: 'console', label: 'Archivos y Código' },
  { id: 'documents', label: 'Documentos' },
  { id: 'network', label: 'Red' },
  { id: 'web_memory', label: 'Web y Memoria' },
  { id: 'relic_mcp', label: 'RELIC MCP' },
  { id: 'connectors', label: 'Conectores Base' },
];

export interface ConnectorsViewProps {
  userRole?: string;
}

function buildAuthHeaders(extra?: Record<string, string>): Record<string, string> {
  const token = getStoredToken();
  return {
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...extra,
  };
}

export const ConnectorsView: React.FC<ConnectorsViewProps> = ({ userRole = 'user' }) => {
  const readOnly = userRole === 'user';
  const [filter, setFilter] = useState<PackFilter>('all');
  const [connectors, setConnectors] = useState<ConnectorToolItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState<string>('');
  const [showExternalMcp, setShowExternalMcp] = useState<boolean>(false);

  const fetchConnectors = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await fetch(buildApiUrl('/v1/connectors'), {
        cache: 'no-store',
        headers: buildAuthHeaders(),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as unknown;
      let list: ConnectorToolItem[] = [];
      if (Array.isArray(data)) list = data as ConnectorToolItem[];
      else if (data && typeof data === 'object') {
        const rec = data as Record<string, unknown>;
        if (Array.isArray(rec.connectors)) list = rec.connectors as ConnectorToolItem[];
        else if (Array.isArray(rec.tools)) list = rec.tools as ConnectorToolItem[];
        else if (Array.isArray(rec.data)) list = rec.data as ConnectorToolItem[];
      }
      setConnectors(list);
    } catch {
      setConnectors([]);
      setError('No se pudo conectar con el catálogo de conectores en /v1/connectors.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchConnectors();
  }, [fetchConnectors]);

  const handleToggle = async (name: string, enabled: boolean) => {
    if (readOnly) return;
    const res = await fetch(buildApiUrl(`/v1/connectors/${encodeURIComponent(name)}`), {
      method: 'PATCH',
      headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ enabled }),
    });
    if (res.ok) {
      setConnectors((prev) => prev.map((t) => (t.name === name ? { ...t, enabled } : t)));
    }
  };

  const handleTogglePack = async (names: string[], enabled: boolean) => {
    if (readOnly) return;
    await Promise.all(names.map((n) => handleToggle(n, enabled)));
  };

  const handleRunTest = async (name: string, args: Record<string, unknown>) => {
    const res = await fetch(buildApiUrl('/v1/tools/execute'), {
      method: 'POST',
      headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ name, arguments: args }),
    });
    const data = await res.json();
    const output = data.output || data.content?.[0]?.text || JSON.stringify(data, null, 2);
    return { output, isError: Boolean(data.isError) };
  };

  const q = search.trim().toLowerCase();
  const visibleBaseConnectors = SYSTEM_CONNECTORS.filter(
    (c) => (!readOnly || c.status === 'connected') && (!q || c.name.toLowerCase().includes(q) || c.description.toLowerCase().includes(q))
  );
  const filteredTools = connectors.filter((t) => {
    if (readOnly && !t.enabled) return false;
    const matchesQuery = !q || t.name.toLowerCase().includes(q) || (t.description && t.description.toLowerCase().includes(q));
    if (!matchesQuery) return false;
    return filter === 'all' || filter === 'connectors' || (t.category || 'console') === filter;
  });

  const activeCount = connectors.filter((t) => t.enabled).length;

  return (
    <div className="flex-1 overflow-y-auto bg-canvas text-gray-200 px-4 sm:px-8 py-7 font-sans">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-white/10 pb-5">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-xl sm:text-2xl font-semibold text-white tracking-tight">Conectores</h1>
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-medium">
                <span className="font-mono">{activeCount}</span> activos en chat
              </span>
              {readOnly && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-surface border border-white/10 text-gray-300 text-xs font-medium">
                  <Lock className="w-3 h-3 text-accent-soft" />
                  Solo lectura
                </span>
              )}
            </div>
            <p className="text-sm text-gray-400">
              {readOnly
                ? 'Conectores y capacidades activas disponibles para tus conversaciones.'
                : 'Activa o agrupa los conectores que el asistente puede usar en carpetas, documentos, red y MCP.'}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={fetchConnectors}
              disabled={isLoading}
              className="px-4 py-2 rounded-full bg-surface-elevated hover:bg-surface-hover border border-white/10 text-gray-200 hover:text-white text-xs font-medium transition-all duration-200 cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              <span>Sincronizar</span>
            </button>
            {!readOnly && (
              <button
                type="button"
                onClick={() => setShowExternalMcp((v) => !v)}
                className={`px-4 py-2 rounded-full text-xs font-medium transition-all duration-200 cursor-pointer flex items-center gap-1.5 ${
                  showExternalMcp
                    ? 'bg-surface-elevated hover:bg-surface-hover border border-white/10 text-white'
                    : 'bg-accent-muted hover:bg-accent text-white'
                }`}
              >
                {showExternalMcp ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                <span>{showExternalMcp ? 'Cerrar MCP externo' : 'Conectar MCP'}</span>
              </button>
            )}
          </div>
        </div>

        {!readOnly && showExternalMcp && <ExternalMcpPanel />}

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {FILTER_CHIPS.map((chip) => (
              <button
                key={chip.id}
                type="button"
                onClick={() => setFilter(chip.id)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition-all duration-200 cursor-pointer ${
                  filter === chip.id
                    ? 'bg-accent-muted text-white'
                    : 'bg-surface border border-white/10 text-gray-400 hover:text-white hover:border-white/20'
                }`}
              >
                {chip.label}
              </button>
            ))}
          </div>

          <div className="relative flex-1 sm:max-w-xs">
            <Search className="w-3.5 h-3.5 text-gray-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar conector..."
              className="w-full pl-9 pr-4 py-2 rounded-full bg-surface border border-white/10 focus:border-accent-muted text-xs text-gray-200 placeholder-gray-500 outline-none transition-colors"
            />
          </div>
        </div>

        {error && (
          <div className="px-4 py-3 rounded-2xl bg-red-950/40 border border-red-500/30 text-xs text-red-200">
            {error}
          </div>
        )}

        {filter !== 'connectors' && (
          <ConnectorToolsCatalogSection
            tools={filteredTools}
            isLoading={isLoading}
            search={search}
            readOnly={readOnly}
            onToggle={handleToggle}
            onTogglePack={handleTogglePack}
            onRunTest={handleRunTest}
          />
        )}

        {(filter === 'all' || filter === 'connectors') && (
          <BaseConnectorsSection items={visibleBaseConnectors} />
        )}

        {(filter === 'all' || filter === 'connectors') && (
          <OpenAiSdkPanel />
        )}
      </div>
    </div>
  );
};
