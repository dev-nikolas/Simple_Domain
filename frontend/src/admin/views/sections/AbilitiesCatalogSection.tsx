import React, { useState } from 'react';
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
  Play,
  SlidersHorizontal,
  Terminal,
  Loader2,
} from 'lucide-react';

export interface McpToolItem {
  name: string;
  description?: string;
  category?: 'console' | 'web_memory' | 'internal';
  enabled?: boolean;
  parameters?: {
    properties?: Record<string, { type?: string; description?: string }>;
    required?: string[];
  };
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
  if (lower === 'ls' || lower.includes('file') || lower.includes('fs') || lower.includes('dir') || lower.includes('path')) return FolderGit2;
  if (lower === 'ping' || lower === 'port_scan' || lower.includes('shell') || lower.includes('exec')) return Terminal;
  if (lower.includes('code') || lower.includes('ast') || lower.includes('lint')) return FileCode;
  if (lower.includes('search') || lower.includes('web') || lower.includes('http')) return Globe;
  if (lower.includes('mem') || lower.includes('db') || lower.includes('store')) return Database;
  if (lower.includes('model') || lower.includes('engine') || lower.includes('relic')) return Cpu;
  return Bot;
}

const formatToolName = (name: string) => name.replace(/[_-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

const TESTABLE_TOOLS = new Set(['ping', 'port_scan', 'ls', 'read_file', 'relic_web_search']);

const DEFAULT_TEST_ARGS: Record<string, Record<string, string>> = {
  ping: { host: '127.0.0.1', count: '2' },
  port_scan: { host: '127.0.0.1', ports: '80,3000,5173,8080' },
  ls: { path: '.' },
  read_file: { path: 'package.json' },
  relic_web_search: { query: 'RELIC neuro-symbolic' },
};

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

interface ToolCardProps {
  tool: McpToolItem;
  onToggle: (name: string, enabled: boolean) => Promise<void>;
  onRunTest: (name: string, args: Record<string, unknown>) => Promise<{ output: string; isError: boolean; ms?: number }>;
}

const ToolCard: React.FC<ToolCardProps> = ({ tool, onToggle, onRunTest }) => {
  const ToolIcon = getToolIcon(tool.name);
  const canTest = TESTABLE_TOOLS.has(tool.name);
  const [testing, setTesting] = useState(false);
  const [running, setRunning] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [formArgs, setFormArgs] = useState<Record<string, string>>(DEFAULT_TEST_ARGS[tool.name] || {});
  const [testResult, setTestResult] = useState<{ output: string; isError: boolean; ms?: number } | null>(null);

  const paramKeys = Object.keys(tool.parameters?.properties || DEFAULT_TEST_ARGS[tool.name] || {});

  const handleToggle = async () => {
    setToggling(true);
    try {
      await onToggle(tool.name, !tool.enabled);
    } finally {
      setToggling(false);
    }
  };

  const handleExecute = async (e: React.FormEvent) => {
    e.preventDefault();
    setRunning(true);
    try {
      const payload: Record<string, unknown> = { ...formArgs };
      if (tool.name === 'ping' && payload.count) payload.count = Number(payload.count);
      const res = await onRunTest(tool.name, payload);
      setTestResult(res);
    } finally {
      setRunning(false);
    }
  };

  return (
    <div
      className={`p-4 rounded-xl border bg-[#0a0c14]/90 transition-all space-y-3 ${
        tool.enabled ? 'border-[#232736] hover:border-cyber-red/50' : 'border-[#191b24] opacity-70'
      }`}
    >
      <div className="flex items-start gap-3.5">
        <div className="w-10 h-10 rounded-xl bg-cyber-red/10 border border-cyber-red/30 flex items-center justify-center shrink-0">
          <ToolIcon className="w-5 h-5 text-cyber-red" />
        </div>
        <div className="flex-1 min-w-0 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold text-sm text-white truncate">{formatToolName(tool.name)}</span>
            <div className="flex items-center gap-1.5 shrink-0">
              {canTest && (
                <button
                  type="button"
                  onClick={() => setTesting((prev) => !prev)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-[#141724] hover:bg-[#1e2234] text-gray-200 border border-[#2a2f45] cursor-pointer"
                >
                  <Play className="w-2.5 h-2.5 text-cyber-red" />
                  <span>{testing ? 'Cerrar' : 'Probar'}</span>
                </button>
              )}
              <button
                type="button"
                disabled={toggling}
                onClick={handleToggle}
                aria-pressed={Boolean(tool.enabled)}
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold border cursor-pointer transition-colors ${
                  tool.enabled
                    ? 'bg-emerald-950/60 text-emerald-300 border-emerald-500/40 hover:bg-emerald-900/60'
                    : 'bg-gray-900 text-gray-400 border-gray-700 hover:text-gray-200'
                }`}
              >
                {tool.enabled ? 'Activa en chat' : 'Inactiva'}
              </button>
            </div>
          </div>
          <p className="text-xs text-gray-300 leading-relaxed">{tool.description || 'Herramienta operativa del microkernel MCP.'}</p>
          <div className="text-[10px] text-gray-500 font-mono">ID: {tool.name}</div>
        </div>
      </div>

      {testing && canTest && (
        <form onSubmit={handleExecute} className="pt-2 border-t border-[#1b1e2c] space-y-2">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {paramKeys.map((key) => (
              <label key={key} className="block space-y-1">
                <span className="text-[10px] text-gray-400 uppercase">{key}</span>
                <input
                  type="text"
                  value={formArgs[key] ?? ''}
                  onChange={(e) => setFormArgs((prev) => ({ ...prev, [key]: e.target.value }))}
                  className="w-full px-2.5 py-1.5 rounded bg-[#05060a] border border-[#232736] focus:border-cyber-red text-xs text-gray-200 outline-none"
                />
              </label>
            ))}
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={running}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded bg-cyber-red hover:bg-cyber-red-bright text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
            >
              {running ? <Loader2 className="w-3 h-3 animate-spin" /> : <Play className="w-3 h-3" />}
              <span>{running ? 'Ejecutando...' : 'Ejecutar prueba'}</span>
            </button>
          </div>
          {testResult && (
            <div role={testResult.isError ? 'alert' : undefined} className="space-y-1">
              <div className="flex items-center justify-between text-[10px] text-gray-400">
                <span>Salida real</span>
                {testResult.ms !== undefined && <span>{testResult.ms} ms</span>}
              </div>
              <pre
                className={`p-2 rounded border text-[11px] overflow-x-auto whitespace-pre-wrap max-h-40 overflow-y-auto ${
                  testResult.isError
                    ? 'bg-red-950/30 border-red-500/40 text-red-200'
                    : 'bg-black/60 border-[#232736] text-gray-300'
                }`}
              >
                {testResult.output}
              </pre>
            </div>
          )}
        </form>
      )}
    </div>
  );
};

export const McpToolsCatalogSection: React.FC<{
  tools: McpToolItem[];
  isLoading: boolean;
  search: string;
  onToggle: (name: string, enabled: boolean) => Promise<void>;
  onRunTest: (name: string, args: Record<string, unknown>) => Promise<{ output: string; isError: boolean; ms?: number }>;
}> = ({ tools, isLoading, search, onToggle, onRunTest }) => {
  const consoleTools = tools.filter((t) => (t.category || 'console') === 'console');
  const webMemTools = tools.filter((t) => t.category === 'web_memory');
  const internalTools = tools.filter((t) => t.category === 'internal');

  if (isLoading) {
    return (
      <div className="p-8 border border-[#232736] rounded-xl text-center text-xs text-gray-400 bg-[#090a10]">
        Sincronizando catálogo de herramientas...
      </div>
    );
  }

  if (tools.length === 0) {
    return (
      <div className="p-8 border border-dashed border-[#232736] rounded-xl text-center space-y-2 bg-[#090a10]">
        <Terminal className="w-8 h-8 text-gray-600 mx-auto" />
        <p className="text-sm font-bold text-gray-400">No se encontraron herramientas</p>
        <p className="text-xs text-gray-500">{search ? 'Prueba con otro término de búsqueda' : 'Verifica que el Agentic Gateway esté activo.'}</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 pt-2">
      {consoleTools.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center gap-2 border-b border-[#1b1e2c] pb-2">
            <Terminal className="w-4 h-4 text-cyber-red" />
            <h2 className="text-xs uppercase tracking-wider text-gray-300 font-bold">
              Consola, Red y Archivos ({consoleTools.length})
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {consoleTools.map((tool) => (
              <ToolCard key={tool.name} tool={tool} onToggle={onToggle} onRunTest={onRunTest} />
            ))}
          </div>
        </div>
      )}

      {webMemTools.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center gap-2 border-b border-[#1b1e2c] pb-2">
            <Globe className="w-4 h-4 text-cyber-red" />
            <h2 className="text-xs uppercase tracking-wider text-gray-300 font-bold">
              Web y Memoria ({webMemTools.length})
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {webMemTools.map((tool) => (
              <ToolCard key={tool.name} tool={tool} onToggle={onToggle} onRunTest={onRunTest} />
            ))}
          </div>
        </div>
      )}

      {internalTools.length > 0 && (
        <details className="rounded-xl border border-[#1b1e2c] bg-[#08090f] p-4">
          <summary className="cursor-pointer text-xs uppercase tracking-wider text-gray-400 hover:text-gray-200 font-bold select-none">
            Primitivas Internas del Motor Cognitivo / Blackwall ({internalTools.length})
          </summary>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 mt-4">
            {internalTools.map((tool) => (
              <ToolCard key={tool.name} tool={tool} onToggle={onToggle} onRunTest={onRunTest} />
            ))}
          </div>
        </details>
      )}
    </div>
  );
};
