/**
 * Simple Domain — Taller de Habilidades y Conectores MCP (/admin/abilities)
 * Arquitectura organizada por paquetes con interruptor maestro, búsqueda instantánea y panel MCP bajo demanda.
 */

import React, { useEffect, useState } from 'react';
import { Plus, RefreshCw, Search, X } from 'lucide-react';
import { buildApiUrl } from '../../config/endpoints';
import {
  ConnectorsCatalogSection,
  McpToolItem,
  McpToolsCatalogSection,
  SYSTEM_CONNECTORS,
} from './sections/AbilitiesCatalogSection';
import { ExternalMcpPanel } from '../components/abilities/ExternalMcpPanel';

type PackFilter = 'all' | 'console' | 'network' | 'web_memory' | 'connectors';

const FILTER_CHIPS: Array<{ id: PackFilter; label: string }> = [
  { id: 'all', label: 'Todo' },
  { id: 'console', label: 'Archivos y Código' },
  { id: 'network', label: 'Red' },
  { id: 'web_memory', label: 'Web y Memoria' },
  { id: 'connectors', label: 'Conectores' },
];

export const AbilitiesView: React.FC = () => {
  const [filter, setFilter] = useState<PackFilter>('all');
  const [mcpTools, setMcpTools] = useState<McpToolItem[]>([]);
  const [isToolsLoading, setIsToolsLoading] = useState<boolean>(false);
  const [toolsError, setToolsError] = useState<string | null>(null);
  const [search, setSearch] = useState<string>('');
  const [showExternalMcp, setShowExternalMcp] = useState<boolean>(false);

  const fetchMcpTools = async () => {
    setIsToolsLoading(true);
    setToolsError(null);
    try {
      const res = await fetch(buildApiUrl('/v1/tools'), { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as unknown;
      let list: McpToolItem[] = [];
      if (Array.isArray(data)) list = data as McpToolItem[];
      else if (data && typeof data === 'object') {
        const rec = data as Record<string, unknown>;
        if (Array.isArray(rec.tools)) list = rec.tools as McpToolItem[];
        else if (Array.isArray(rec.data)) list = rec.data as McpToolItem[];
      }
      setMcpTools(list);
    } catch {
      setMcpTools([]);
      setToolsError('No se pudo conectar con el catálogo de herramientas en /v1/tools.');
    } finally {
      setIsToolsLoading(false);
    }
  };

  useEffect(() => {
    void fetchMcpTools();
  }, []);

  const handleToggleTool = async (name: string, enabled: boolean) => {
    const res = await fetch(buildApiUrl(`/v1/tools/${encodeURIComponent(name)}`), {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled }),
    });
    if (res.ok) {
      setMcpTools((prev) => prev.map((t) => (t.name === name ? { ...t, enabled } : t)));
    }
  };

  const handleTogglePack = async (names: string[], enabled: boolean) => {
    await Promise.all(names.map((n) => handleToggleTool(n, enabled)));
  };

  const handleRunTest = async (name: string, args: Record<string, unknown>) => {
    const res = await fetch(buildApiUrl('/v1/tools/execute'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, arguments: args }),
    });
    const data = await res.json();
    const output = data.output || data.content?.[0]?.text || JSON.stringify(data, null, 2);
    return { output, isError: Boolean(data.isError), ms: data.ms };
  };

  const q = search.trim().toLowerCase();
  const filteredConnectors = SYSTEM_CONNECTORS.filter(
    (c) => !q || c.name.toLowerCase().includes(q) || c.description.toLowerCase().includes(q)
  );
  const filteredTools = mcpTools.filter((t) => {
    const matchesQuery =
      !q ||
      t.name.toLowerCase().includes(q) ||
      (t.description && t.description.toLowerCase().includes(q));
    if (!matchesQuery) return false;
    if (filter === 'all' || filter === 'connectors') return true;
    return (t.category || 'console') === filter;
  });

  const activeCount = mcpTools.filter((t) => t.enabled).length;

  return (
    <div className="flex-1 overflow-y-auto bg-[#050508] text-gray-200 px-4 sm:px-8 py-7 font-sans">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#1b1e2c] pb-5">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">Habilidades y Conectores</h1>
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-950/50 border border-emerald-500/40 text-emerald-300 text-xs font-medium">
                {activeCount} activas en chat
              </span>
            </div>
            <p className="text-sm text-gray-400">
              Activa o agrupa las capacidades que el asistente puede usar en tus carpetas, red y servidores externos.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={fetchMcpTools}
              disabled={isToolsLoading}
              className="px-3 py-2 bg-[#0e1018] hover:bg-[#161926] border border-[#232736] text-gray-300 hover:text-white text-xs font-medium rounded-lg transition-colors cursor-pointer flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isToolsLoading ? 'animate-spin' : ''}`} />
              <span>Sincronizar</span>
            </button>
            <button
              type="button"
              onClick={() => setShowExternalMcp((v) => !v)}
              className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 ${
                showExternalMcp
                  ? 'bg-[#1a1e2e] border border-[#323850] text-white'
                  : 'bg-cyber-red hover:bg-cyber-red-bright text-white'
              }`}
            >
              {showExternalMcp ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
              <span>{showExternalMcp ? 'Cerrar MCP externo' : 'Conectar MCP'}</span>
            </button>
          </div>
        </div>

        {showExternalMcp && <ExternalMcpPanel />}

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {FILTER_CHIPS.map((chip) => (
              <button
                key={chip.id}
                type="button"
                onClick={() => setFilter(chip.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  filter === chip.id
                    ? 'bg-cyber-red text-white'
                    : 'bg-[#0b0d14] border border-[#1f2334] text-gray-400 hover:text-white hover:border-[#323850]'
                }`}
              >
                {chip.label}
              </button>
            ))}
          </div>

          <div className="relative flex-1 sm:max-w-xs">
            <Search className="w-3.5 h-3.5 text-gray-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar habilidad..."
              className="w-full pl-9 pr-3 py-2 bg-[#0b0d14] border border-[#232736] focus:border-cyber-red rounded-lg text-xs text-gray-200 placeholder-gray-500 outline-none"
            />
          </div>
        </div>

        {toolsError && (
          <div className="px-4 py-3 rounded-xl bg-red-950/40 border border-red-500/40 text-xs text-red-200">
            {toolsError}
          </div>
        )}

        {filter !== 'connectors' && (
          <McpToolsCatalogSection
            tools={filteredTools}
            isLoading={isToolsLoading}
            search={search}
            onToggle={handleToggleTool}
            onTogglePack={handleTogglePack}
            onRunTest={handleRunTest}
          />
        )}

        {(filter === 'all' || filter === 'connectors') && (
          <ConnectorsCatalogSection items={filteredConnectors} />
        )}
      </div>
    </div>
  );
};
