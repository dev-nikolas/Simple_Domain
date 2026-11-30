import React from 'react';
import {
  Bot,
  CheckCircle2,
  Clock,
  Cpu,
  Database,
  FileCode,
  FolderGit2,
  GitBranch,
  Globe,
  SlidersHorizontal,
  Terminal,
} from 'lucide-react';

export interface McpToolItem {
  name: string;
  description?: string;
}

export interface ConnectorItem {
  id: string;
  name: string;
  category: 'Conector' | 'Agente';
  source: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  status: 'connected' | 'soon';
  statusLabel: string;
}

export const SYSTEM_CONNECTORS: ConnectorItem[] = [
  {
    id: 'workspace-fs',
    name: 'Workspace Local & Sandbox',
    category: 'Conector',
    source: 'Agentic Gateway (Nativo)',
    description: 'Lectura, inspección y escritura segura sobre el árbol de directorios activo del proyecto.',
    icon: FolderGit2,
    status: 'connected',
    statusLabel: 'Activo',
  },
  {
    id: 'relic-mcp-kernel',
    name: 'Microkernel MCP Rust',
    category: 'Conector',
    source: 'STDIO / JSON-RPC 2.0',
    description: 'Puente de baja latencia hacia herramientas compiladas en Rust y ejecución aislada.',
    icon: Terminal,
    status: 'connected',
    statusLabel: 'Conectado',
  },
  {
    id: 'relic-c99-engine',
    name: 'Motor Nativo RELIC C99',
    category: 'Agente',
    source: 'HTTP Local (8080/8081)',
    description: 'Inferencia local cuantizada y decodificación especulativa de alta velocidad.',
    icon: Cpu,
    status: 'connected',
    statusLabel: 'Activo',
  },
  {
    id: 'git-vcs',
    name: 'Integración Git / Control de Versiones',
    category: 'Conector',
    source: 'Extensión MCP',
    description: 'Inspección de ramas, diffs, historial de commits y auditoría de cambios.',
    icon: GitBranch,
    status: 'soon',
    statusLabel: 'Próximamente',
  },
];

function getToolIcon(toolName: string): React.ComponentType<{ className?: string }> {
  const lower = toolName.toLowerCase();
  if (lower.includes('file') || lower.includes('fs') || lower.includes('dir') || lower.includes('path')) return FolderGit2;
  if (lower.includes('shell') || lower.includes('exec') || lower.includes('cmd') || lower.includes('bash')) return Terminal;
  if (lower.includes('code') || lower.includes('ast') || lower.includes('lint')) return FileCode;
  if (lower.includes('search') || lower.includes('web') || lower.includes('http') || lower.includes('fetch')) return Globe;
  if (lower.includes('mem') || lower.includes('db') || lower.includes('store')) return Database;
  if (lower.includes('model') || lower.includes('engine') || lower.includes('relic')) return Cpu;
  return Bot;
}

const formatToolName = (name: string) => name.replace(/[_-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

export const ConnectorsCatalogSection: React.FC<{ items: ConnectorItem[] }> = ({ items }) => (
  <div className="space-y-4">
    <div className="flex items-center gap-2 border-b border-[#1b1e2c] pb-2">
      <SlidersHorizontal className="w-4 h-4 text-cyber-red" />
      <h2 className="text-xs uppercase tracking-wider text-gray-300 font-bold">Conectores del Sistema ({items.length})</h2>
    </div>
    <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
      {items.map((item) => {
        const IconComponent = item.icon;
        return (
          <div key={item.id} className="p-4 rounded-xl border border-[#232736] bg-[#0a0c14]/90 hover:border-cyber-red/50 transition-all flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-cyber-red/10 border border-cyber-red/30 flex items-center justify-center shrink-0">
              <IconComponent className="w-5 h-5 text-cyber-red" />
            </div>
            <div className="flex-1 min-w-0 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-white truncate">{item.name}</h3>
                {item.status === 'connected' ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-950/60 text-emerald-300 border border-emerald-500/30">
                    <CheckCircle2 className="w-3 h-3" />{item.statusLabel}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-950/50 text-amber-300 border border-amber-500/30">
                    <Clock className="w-3 h-3" />{item.statusLabel}
                  </span>
                )}
              </div>
              <p className="text-xs text-gray-400 leading-relaxed">{item.description}</p>
              <div className="text-[10px] text-gray-500 uppercase tracking-wider">Origen: {item.source}</div>
            </div>
          </div>
        );
      })}
    </div>
  </div>
);

export const McpToolsCatalogSection: React.FC<{
  tools: McpToolItem[];
  isLoading: boolean;
  search: string;
}> = ({ tools, isLoading, search }) => (
  <div className="space-y-4 pt-2">
    <div className="flex items-center gap-2 border-b border-[#1b1e2c] pb-2">
      <Terminal className="w-4 h-4 text-cyber-red" />
      <h2 className="text-xs uppercase tracking-wider text-gray-300 font-bold">Herramientas MCP ({tools.length})</h2>
    </div>
    {isLoading ? (
      <div className="p-8 border border-[#232736] rounded-xl text-center text-xs text-gray-400 bg-[#090a10]">
        Sincronizando catálogo de herramientas MCP...
      </div>
    ) : tools.length === 0 ? (
      <div className="p-8 border border-dashed border-[#232736] rounded-xl text-center space-y-2 bg-[#090a10]">
        <Terminal className="w-8 h-8 text-gray-600 mx-auto" />
        <p className="text-sm font-bold text-gray-400">No se encontraron herramientas MCP</p>
        <p className="text-xs text-gray-500">{search ? 'Prueba con otro término de búsqueda' : 'Verifica que el Agentic Gateway esté activo.'}</p>
      </div>
    ) : (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {tools.map((tool) => {
          const ToolIcon = getToolIcon(tool.name);
          return (
            <div key={tool.name} className="p-4 rounded-xl border border-[#232736] bg-[#0a0c14]/90 hover:border-cyber-red/50 transition-all flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-cyber-red/10 border border-cyber-red/30 flex items-center justify-center shrink-0">
                <ToolIcon className="w-5 h-5 text-cyber-red" />
              </div>
              <div className="flex-1 min-w-0 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-sm text-white truncate">{formatToolName(tool.name)}</span>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-cyber-red/15 border border-cyber-red/30 text-cyber-red font-bold shrink-0">MCP</span>
                </div>
                <p className="text-xs text-gray-300 leading-relaxed">{tool.description || 'Herramienta operativa del microkernel MCP.'}</p>
                <div className="text-[10px] text-gray-500 font-mono">ID: {tool.name}</div>
              </div>
            </div>
          );
        })}
      </div>
    )}
  </div>
);
