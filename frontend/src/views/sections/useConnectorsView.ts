import { useCallback, useEffect, useState } from 'react';
import { buildApiUrl } from '../../config/endpoints';
import { getStoredToken } from '../../services/controlPlaneAuth';
import { SYSTEM_CONNECTORS } from './BaseConnectorsSection';
import { ConnectorToolItem } from './ConnectorsCatalogSection';

export type PackFilter = 'all' | 'console' | 'documents' | 'network' | 'web_memory' | 'relic_mcp' | 'connectors';

export const FILTER_CHIPS: Array<{ id: PackFilter; label: string }> = [
  { id: 'all', label: 'Todo' },
  { id: 'console', label: 'Archivos y Código' },
  { id: 'documents', label: 'Documentos' },
  { id: 'network', label: 'Red' },
  { id: 'web_memory', label: 'Web y Memoria' },
  { id: 'relic_mcp', label: 'RELIC MCP' },
  { id: 'connectors', label: 'Conectores Base' },
];

function buildAuthHeaders(extra?: Record<string, string>): Record<string, string> {
  const token = getStoredToken();
  return { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...extra };
}

export function useConnectorsView(userRole: string) {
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
      const res = await fetch(buildApiUrl('/v1/connectors'), { cache: 'no-store', headers: buildAuthHeaders() });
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

  useEffect(() => { void fetchConnectors(); }, [fetchConnectors]);

  const handleToggle = async (name: string, enabled: boolean) => {
    if (readOnly) return;
    const res = await fetch(buildApiUrl(`/v1/connectors/${encodeURIComponent(name)}`), {
      method: 'PATCH',
      headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ enabled }),
    });
    if (res.ok) setConnectors((prev) => prev.map((t) => (t.name === name ? { ...t, enabled } : t)));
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

  return {
    readOnly, filter, setFilter, connectors, isLoading, error, search, setSearch,
    showExternalMcp, setShowExternalMcp, fetchConnectors, handleToggle, handleTogglePack, handleRunTest,
    visibleBaseConnectors, filteredTools, activeCount,
  };
}
