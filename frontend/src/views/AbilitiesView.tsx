/**
 * Simple Domain — Vista de Habilidades y Conectores (AbilitiesView /abilities)
 * Estilo Claude.ai (Pestañas: Todo | Conectores | Skills)
 * Distingue capacidades y conectores reales del workspace de las futuras extensiones.
 */

import React, { useState, useEffect } from 'react';
import { 
  Sparkles, 
  Plus, 
  RefreshCw, 
  Search, 
  GitBranch, 
  Database, 
  Terminal, 
  CheckCircle2, 
  Clock, 
  FolderGit2, 
  SlidersHorizontal,
  Bot
} from 'lucide-react';
import { getEpisodicMemories, recordEpisodicMemory, deleteEpisodicMemory } from '../services/relicMemoryService';
import { buildApiUrl } from '../config/endpoints';
import { EpisodicMemoryRule } from '../types/relic';
import { EpisodicRuleItem } from '../components/EpisodicRuleItem';
import { EpisodicRuleForm } from '../components/EpisodicRuleForm';

type TabType = 'all' | 'connectors' | 'skills' | 'tools';

interface McpToolItem {
  name: string;
  description?: string;
  parameters?: Record<string, any>;
  inputSchema?: Record<string, any>;
}

interface ConnectorItem {
  id: string;
  name: string;
  category: 'Conector' | 'Skill' | 'Agente';
  source: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  status: 'connected' | 'soon';
  statusLabel: string;
}

export const AbilitiesView: React.FC = () => {
  const [activeTab, setActiveTab] = useState<TabType>('all');
  const [memories, setMemories] = useState<EpisodicMemoryRule[]>([]);
  const [mcpTools, setMcpTools] = useState<McpToolItem[]>([]);
  const [isToolsLoading, setIsToolsLoading] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isAdding, setIsAdding] = useState<boolean>(false);
  const [search, setSearch] = useState<string>('');

  const fetchMemories = async () => {
    setIsLoading(true);
    const data = await getEpisodicMemories();
    setMemories(data);
    setIsLoading(false);
  };

  const fetchMcpTools = async () => {
    setIsToolsLoading(true);
    try {
      const res = await fetch(buildApiUrl('/v1/tools'));
      if (res.ok) {
        const data = await res.json();
        const list = Array.isArray(data) ? data : data.tools || data.data || [];
        setMcpTools(list);
      }
    } catch {
      setMcpTools([]);
    } finally {
      setIsToolsLoading(false);
    }
  };

  useEffect(() => {
    fetchMemories();
    fetchMcpTools();
  }, []);

  const handleAddRule = async (topic: string, conclusion: string) => {
    setIsLoading(true);
    const created = await recordEpisodicMemory(topic, conclusion);
    if (created) {
      setIsAdding(false);
      await fetchMemories();
    }
    setIsLoading(false);
  };

  const handleDeleteRule = async (id: string) => {
    if (!window.confirm('¿Eliminar esta habilidad de la memoria episódica permanente?')) return;
    setIsLoading(true);
    await deleteEpisodicMemory(id);
    await fetchMemories();
    setIsLoading(false);
  };

  // Conectores reales del proyecto frente a próximos
  const connectors: ConnectorItem[] = [
    {
      id: 'git-repo-reader',
      name: 'Git Worktree & Repo Reader',
      category: 'Conector',
      source: 'De RELIC Gateway / Workspace',
      description: 'Inspecciona diffs, historial de commits y cambios de código fuente en tiempo real.',
      icon: FolderGit2,
      status: 'connected',
      statusLabel: 'Conectado (Activo)',
    },
    {
      id: 'neuro-symbolic-rules',
      name: 'Persistencia de Reglas Neuro-Simbólicas',
      category: 'Conector',
      source: 'De relic_memory.json',
      description: 'Almacén episódico persistente con inyección heurística contextual en el prompt.',
      icon: Database,
      status: 'connected',
      statusLabel: 'Conectado (Activo)',
    },
    {
      id: 'microkernel-mcp',
      name: 'RELIC Microkernel Engine (C99 / Gateway :3000)',
      category: 'Conector',
      source: 'De Native Inference Pipeline',
      description: 'Canal local para inferencia token a token con memoria mapeada y AVX2/AVX-512.',
      icon: Terminal,
      status: 'connected',
      statusLabel: 'Conectado (Activo)',
    },
    {
      id: 'ast-inspector',
      name: 'AST Inspector & Symbol Graph',
      category: 'Conector',
      source: 'Extensión C99 / Tree-sitter',
      description: 'Extracción semántica y grafo de dependencias de archivos fuente multicódigo.',
      icon: GitBranch,
      status: 'soon',
      statusLabel: 'Próximamente',
    },
    {
      id: 'sandbox-eval',
      name: 'Sandbox de Ejecución de Código Aislado',
      category: 'Skill',
      source: 'MicroVM Subprocess Runner',
      description: 'Validación y ejecución segura de pruebas y snippets de código generados por RELIC.',
      icon: Bot,
      status: 'soon',
      statusLabel: 'Próximamente',
    },
  ];

  const filteredMemories = memories.filter(
    (m) =>
      m.topic.toLowerCase().includes(search.toLowerCase()) ||
      m.conclusion.toLowerCase().includes(search.toLowerCase())
  );

  const filteredConnectors = connectors.filter(
    (c) =>
      c.name.toLowerCase().includes(search.toLowerCase()) ||
      c.description.toLowerCase().includes(search.toLowerCase()) ||
      c.source.toLowerCase().includes(search.toLowerCase())
  );

  const filteredTools = mcpTools.filter(
    (t) =>
      t.name.toLowerCase().includes(search.toLowerCase()) ||
      (t.description || '').toLowerCase().includes(search.toLowerCase())
  );

  return (
    <main className="flex-1 overflow-y-auto bg-[#050508] p-3 sm:p-8 font-mono pb-20 sm:pb-8">
      <div className="max-w-5xl mx-auto space-y-6">
        
        {/* Encabezado Principal tipo Claude.ai */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[#1f2333] pb-5">
          <div className="flex items-center space-x-3">
            <div className="p-2 sm:p-2.5 bg-[#101117] border border-cyber-red/50 rounded-xl shrink-0 shadow-sm shadow-cyber-red/20">
              <Sparkles className="w-5 h-5 sm:w-6 sm:h-6 text-cyber-red animate-pulse" />
            </div>
            <div>
              <h1 className="font-tech text-xl sm:text-2xl font-black text-white tracking-wide">
                HABILIDADES & CONECTORES
              </h1>
              <p className="text-xs text-gray-400">
                Extensiones, integraciones de código y reglas de memoria aprendidas
              </p>
            </div>
          </div>

          {/* Barra de Búsqueda y Pestañas estilo Claude.ai */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            {/* Buscador */}
            <div className="relative min-w-[200px] sm:w-64">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar habilidad o conector..."
                className="w-full bg-[#0d0f17] border border-[#232736] focus:border-cyber-red rounded-lg pl-9 pr-3 py-1.5 text-xs text-gray-200 placeholder:text-gray-500 focus:outline-none transition-colors"
              />
            </div>

            {/* Segmented Control / Tabs estilo Claude (Todo | Conectores | Skills) */}
            <div className="inline-flex items-center p-1 bg-[#12141c] border border-[#232736] rounded-xl self-start sm:self-auto">
              <button
                type="button"
                onClick={() => setActiveTab('all')}
                className={`px-3 py-1 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                  activeTab === 'all'
                    ? 'bg-[#262a3d] text-white shadow-sm'
                    : 'text-gray-400 hover:text-gray-200'
                }`}
              >
                Todo
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('connectors')}
                className={`px-3 py-1 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                  activeTab === 'connectors'
                    ? 'bg-[#262a3d] text-white shadow-sm'
                    : 'text-gray-400 hover:text-gray-200'
                }`}
              >
                Conectores
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('skills')}
                className={`px-3 py-1 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                  activeTab === 'skills'
                    ? 'bg-[#262a3d] text-white shadow-sm'
                    : 'text-gray-400 hover:text-gray-200'
                }`}
              >
                Skills ({memories.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('tools')}
                className={`px-3 py-1 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                  activeTab === 'tools'
                    ? 'bg-[#262a3d] text-white shadow-sm'
                    : 'text-gray-400 hover:text-gray-200'
                }`}
              >
                Herramientas MCP ({mcpTools.length})
              </button>
            </div>
          </div>
        </div>

        {/* SECCIÓN 1: CONECTORES DE REPOSITORIO Y MOTOR */}
        {(activeTab === 'all' || activeTab === 'connectors') && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xs uppercase tracking-wider text-gray-400 font-bold flex items-center gap-2">
                <SlidersHorizontal className="w-3.5 h-3.5 text-cyber-red" />
                <span>Conectores de Repositorio & Runtime ({filteredConnectors.length})</span>
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {filteredConnectors.map((item) => {
                const Icon = item.icon;
                const isReal = item.status === 'connected';

                return (
                  <div
                    key={item.id}
                    className={`p-3.5 rounded-xl border transition-all ${
                      isReal
                        ? 'bg-[#0a0c14]/90 border-[#232736] hover:border-cyber-red/60 shadow-sm'
                        : 'bg-[#08090f]/60 border-[#1a1c26] opacity-75'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <div
                          className={`p-2 rounded-lg shrink-0 mt-0.5 border ${
                            isReal
                              ? 'bg-cyber-red/10 border-cyber-red/30 text-cyber-red'
                              : 'bg-white/5 border-white/10 text-gray-400'
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-bold text-sm text-gray-100 truncate">
                              {item.name}
                            </span>
                            <span className="text-[10px] px-1.5 py-0.2 bg-white/5 border border-white/10 text-gray-400 rounded">
                              {item.category}
                            </span>
                          </div>
                          <p className="text-[11px] text-gray-400 mt-0.5 truncate">
                            {item.source}
                          </p>
                          <p className="text-xs text-gray-300 mt-2 line-clamp-2 leading-relaxed">
                            {item.description}
                          </p>
                        </div>
                      </div>

                      {/* Badge de Estado Real vs Mock */}
                      <div className="shrink-0">
                        {isReal ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-green-950/60 border border-green-500/40 text-green-400">
                            <CheckCircle2 className="w-3 h-3 text-green-400" />
                            Activo
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-gray-800/60 border border-gray-700 text-gray-400">
                            <Clock className="w-3 h-3 text-gray-400" />
                            Próximamente
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* SECCIÓN 2: SKILLS Y REGLAS DE MEMORIA EPISÓDICA */}
        {(activeTab === 'all' || activeTab === 'skills') && (
          <div className="space-y-4 pt-2">
            <div className="flex items-center justify-between border-b border-[#1b1e2c] pb-2">
              <div className="flex items-center gap-2">
                <Database className="w-4 h-4 text-cyber-red" />
                <h2 className="text-xs uppercase tracking-wider text-gray-300 font-bold">
                  Skills de Memoria Episódica ({filteredMemories.length})
                </h2>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={fetchMemories}
                  disabled={isLoading}
                  className="p-1.5 sm:px-2.5 sm:py-1 bg-[#101117] hover:bg-[#181922] border border-[#232736] hover:border-cyber-red text-gray-300 hover:text-white rounded-lg text-xs transition-colors cursor-pointer flex items-center gap-1.5 active:scale-95"
                  title="Refrescar habilidades aprendidas"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
                  <span className="hidden sm:inline">Refrescar</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsAdding((prev) => !prev)}
                  className="px-2.5 py-1 bg-cyber-red hover:bg-cyber-red-bright text-white text-xs rounded-lg transition-colors font-bold cursor-pointer flex items-center gap-1 shadow-sm shadow-cyber-red/30 active:scale-95"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{isAdding ? 'Cerrar' : 'Nueva Skill'}</span>
                </button>
              </div>
            </div>

            {/* Formulario para agregar regla */}
            {isAdding && (
              <div className="animate-in fade-in slide-in-from-top-2 duration-200">
                <EpisodicRuleForm
                  onSubmit={handleAddRule}
                  isLoading={isLoading}
                />
              </div>
            )}

            {/* Listado de reglas aprendidas */}
            {filteredMemories.length === 0 ? (
              <div className="p-8 border border-dashed border-[#232736] rounded-xl text-center space-y-2 bg-[#090a10]">
                <Sparkles className="w-8 h-8 text-gray-600 mx-auto" />
                <p className="text-sm font-bold text-gray-400">No se encontraron skills o reglas aprendidas</p>
                <p className="text-xs text-gray-500">
                  {search ? 'Prueba con otro término de búsqueda' : 'Registra una nueva regla o interactúa con RELIC para auto-aprender'}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-2.5">
                {filteredMemories.map((rule) => (
                  <EpisodicRuleItem
                    key={rule.id}
                    rule={rule}
                    onDelete={handleDeleteRule}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {/* SECCIÓN 3: HERRAMIENTAS MCP (/v1/tools) */}
        {(activeTab === 'all' || activeTab === 'tools') && (
          <div className="space-y-4 pt-2">
            <div className="flex items-center justify-between border-b border-[#1b1e2c] pb-2">
              <div className="flex items-center gap-2">
                <Terminal className="w-4 h-4 text-cyber-red" />
                <h2 className="text-xs uppercase tracking-wider text-gray-300 font-bold">
                  Herramientas MCP ({filteredTools.length})
                </h2>
              </div>
              <button
                type="button"
                onClick={fetchMcpTools}
                disabled={isToolsLoading}
                className="px-2.5 py-1 bg-[#12141c] hover:bg-[#1a1d29] border border-[#232736] text-gray-300 text-xs rounded-lg transition-colors cursor-pointer flex items-center gap-1.5"
              >
                <RefreshCw className={`w-3 h-3 ${isToolsLoading ? 'animate-spin' : ''}`} />
                <span>Actualizar</span>
              </button>
            </div>

            {isToolsLoading ? (
              <div className="p-8 border border-[#232736] rounded-xl text-center text-xs text-gray-400 bg-[#090a10]">
                Cargando herramientas MCP desde /v1/tools...
              </div>
            ) : filteredTools.length === 0 ? (
              <div className="p-8 border border-dashed border-[#232736] rounded-xl text-center space-y-2 bg-[#090a10]">
                <Terminal className="w-8 h-8 text-gray-600 mx-auto" />
                <p className="text-sm font-bold text-gray-400">No se encontraron herramientas MCP</p>
                <p className="text-xs text-gray-500">
                  {search ? 'Prueba con otro término de búsqueda' : 'El gateway no reportó herramientas activas en /v1/tools'}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3">
                {filteredTools.map((tool) => {
                  const schema = tool.parameters || tool.inputSchema;
                  return (
                    <div
                      key={tool.name}
                      className="p-3.5 rounded-xl border border-[#232736] bg-[#0a0c14]/90 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-sm text-cyber-red">{tool.name}</span>
                        <span className="text-[10px] px-2 py-0.5 rounded bg-white/5 border border-white/10 text-gray-400">
                          MCP Tool
                        </span>
                      </div>
                      {tool.description && (
                        <p className="text-xs text-gray-300 leading-relaxed">{tool.description}</p>
                      )}
                      {schema && (
                        <pre className="p-2.5 rounded-lg bg-black/60 border border-[#1f2333] text-[11px] text-gray-300 overflow-x-auto whitespace-pre-wrap">
                          {JSON.stringify(schema, null, 2)}
                        </pre>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

      </div>
    </main>
  );
};
