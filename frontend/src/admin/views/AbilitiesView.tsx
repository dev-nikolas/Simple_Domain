/**
 * Simple Domain — Vista de Habilidades, Conectores y Herramientas MCP (/admin/abilities)
 * Muestra conectores del ecosistema y herramientas MCP activas con su icono y descripción limpia.
 */

import React, { useState, useEffect } from 'react';
import { Sparkles, RefreshCw, Search } from 'lucide-react';
import { buildApiUrl } from '../../config/endpoints';
import {
  ConnectorsCatalogSection,
  McpToolItem,
  McpToolsCatalogSection,
  SYSTEM_CONNECTORS,
} from './sections/AbilitiesCatalogSection';

type TabType = 'all' | 'connectors' | 'tools';

export const AbilitiesView: React.FC = () => {
  const [activeTab, setActiveTab] = useState<TabType>('all');
  const [mcpTools, setMcpTools] = useState<McpToolItem[]>([]);
  const [isToolsLoading, setIsToolsLoading] = useState<boolean>(false);
  const [toolsError, setToolsError] = useState<string | null>(null);
  const [search, setSearch] = useState<string>('');

  const fetchMcpTools = async () => {
    setIsToolsLoading(true);
    setToolsError(null);
    try {
      const res = await fetch(buildApiUrl('/v1/tools'), { cache: 'no-store' });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data = (await res.json()) as unknown;
      let list: McpToolItem[] = [];
      if (Array.isArray(data)) {
        list = data as McpToolItem[];
      } else if (data && typeof data === 'object') {
        const record = data as Record<string, unknown>;
        if (Array.isArray(record.tools)) {
          list = record.tools as McpToolItem[];
        } else if (Array.isArray(record.data)) {
          list = record.data as McpToolItem[];
        }
      }
      setMcpTools(list);
    } catch {
      setMcpTools([]);
      setToolsError('No se pudo obtener el catálogo de herramientas MCP desde /v1/tools.');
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

  const normalizedSearch = search.trim().toLowerCase();

  const filteredConnectors = SYSTEM_CONNECTORS.filter(
    (c) =>
      !normalizedSearch ||
      c.name.toLowerCase().includes(normalizedSearch) ||
      c.description.toLowerCase().includes(normalizedSearch)
  );

  const filteredTools = mcpTools.filter(
    (t) =>
      !normalizedSearch ||
      t.name.toLowerCase().includes(normalizedSearch) ||
      (t.description && t.description.toLowerCase().includes(normalizedSearch))
  );

  return (
    <div className="flex-1 overflow-y-auto bg-[#050508] text-gray-200 px-4 sm:px-8 py-8 font-mono">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#1b1e2c] pb-5">
          <div>
            <div className="flex items-center gap-2 text-xs uppercase tracking-widest text-cyber-red mb-1">
              <Sparkles className="w-3.5 h-3.5" />
              <span>RELIC-OS // CONECTORES Y HERRAMIENTAS MCP</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
              Catálogo de Habilidades y Herramientas MCP
            </h1>
            <p className="text-xs text-gray-400 mt-1">
              Conectores del sistema y herramientas operativas expuestas por el Agentic Gateway.
            </p>
          </div>

          <button
            type="button"
            onClick={fetchMcpTools}
            disabled={isToolsLoading}
            className="self-start sm:self-auto px-3 py-2 bg-[#101117] hover:bg-[#181922] border border-[#232736] hover:border-cyber-red text-gray-200 text-xs rounded-lg transition-colors cursor-pointer flex items-center gap-2"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isToolsLoading ? 'animate-spin' : ''}`} />
            <span>Sincronizar MCP</span>
          </button>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 bg-[#0b0d14] p-1 rounded-xl border border-[#1b1e2c]">
            <button
              type="button"
              onClick={() => setActiveTab('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                activeTab === 'all' ? 'bg-cyber-red text-white' : 'text-gray-400 hover:text-white'
              }`}
            >
              Todo ({filteredConnectors.length + filteredTools.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('connectors')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                activeTab === 'connectors'
                  ? 'bg-cyber-red text-white'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              Conectores ({filteredConnectors.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('tools')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                activeTab === 'tools' ? 'bg-cyber-red text-white' : 'text-gray-400 hover:text-white'
              }`}
            >
              Herramientas MCP ({filteredTools.length})
            </button>
          </div>

          <div className="relative flex-1 sm:max-w-xs">
            <Search className="w-3.5 h-3.5 text-gray-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar herramienta o conector..."
              className="w-full pl-9 pr-3 py-2 bg-[#0b0d14] border border-[#232736] focus:border-cyber-red rounded-xl text-xs text-gray-200 placeholder-gray-500 outline-none"
            />
          </div>
        </div>

        {toolsError && (
          <div className="px-4 py-3 rounded-xl bg-red-950/50 border border-red-500/40 text-xs text-red-200">
            {toolsError}
          </div>
        )}

        {(activeTab === 'all' || activeTab === 'connectors') && (
          <ConnectorsCatalogSection items={filteredConnectors} />
        )}

        {(activeTab === 'all' || activeTab === 'tools') && (
          <McpToolsCatalogSection
            tools={filteredTools}
            isLoading={isToolsLoading}
            search={search}
            onToggle={handleToggleTool}
            onRunTest={handleRunTest}
          />
        )}
      </div>
    </div>
  );
};
