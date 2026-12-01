import React, { useState } from 'react';
import {
  Bot,
  CheckCircle2,
  ChevronDown,
  Clock,
  Cpu,
  Database,
  FileCode,
  FolderGit2,
  GitBranch,
  Globe,
  Loader2,
  Play,
  SlidersHorizontal,
  Terminal,
  Wrench,
} from 'lucide-react';

export interface McpToolItem {
  name: string;
  description?: string;
  category?: 'console' | 'network' | 'web_memory' | 'internal';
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
    name: 'Carpetas locales seguras',
    category: 'Conector',
    source: 'Gateway nativo',
    description: 'Lectura, creación y edición controlada dentro de las carpetas que autorices.',
    icon: FolderGit2,
    status: 'connected',
    statusLabel: 'Activo',
  },
  {
    id: 'relic-mcp-kernel',
    name: 'Puente MCP local',
    category: 'Conector',
    source: 'STDIO / JSON-RPC',
    description: 'Ejecución aislada de herramientas nativas y servidores MCP conectados.',
    icon: Terminal,
    status: 'connected',
    statusLabel: 'Conectado',
  },
  {
    id: 'relic-c99-engine',
    name: 'Motor local RELIC',
    category: 'Agente',
    source: 'Inferencia local',
    description: 'Ejecuta tus modelos en este computador sin enviar datos fuera.',
    icon: Cpu,
    status: 'connected',
    statusLabel: 'Activo',
  },
  {
    id: 'git-vcs',
    name: 'Control de versiones Git',
    category: 'Conector',
    source: 'Extensión MCP',
    description: 'Consulta de ramas, diferencias e historial de cambios.',
    icon: GitBranch,
    status: 'soon',
    statusLabel: 'Próximamente',
  },
];

const HUMAN_TOOL_LABELS: Record<string, string> = {
  ls: 'Listar carpeta',
  read_file: 'Leer archivo',
  write_file: 'Crear o guardar archivo',
  create_folder: 'Crear carpeta',
  find_path: 'Buscar archivo o carpeta',
  edit_file: 'Editar archivo con vista previa',
  run_code: 'Ejecutar código',
  doc_search: 'Buscar dentro de documento',
  doc_read_section: 'Leer sección de documento',
  doc_stats: 'Resumen rápido de documento',
  ping: 'Comprobar conexión (ping)',
  port_scan: 'Escanear puertos',
  ssh: 'Comando remoto SSH',
  relic_web_search: 'Buscar en la web',
  relic_memorize: 'Guardar en memoria',
};

const ADVANCED_TOOL_NAMES = new Set(['relic_shell_exec', 'read_code_file', 'relic_fs_modify']);
const TESTABLE_TOOLS = new Set(['ping', 'port_scan', 'ls', 'read_file', 'relic_web_search']);
const DEFAULT_TEST_ARGS: Record<string, Record<string, string>> = {
  ping: { host: '127.0.0.1', count: '2' },
  port_scan: { host: '127.0.0.1', ports: '80,3000,5173,8080' },
  ls: { path: '.' },
  read_file: { path: 'package.json' },
  relic_web_search: { query: 'RELIC neuro-symbolic' },
};

const labelFor = (name: string) =>
  HUMAN_TOOL_LABELS[name] || name.replace(/[_-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

function iconFor(toolName: string): React.ComponentType<{ className?: string }> {
  const l = toolName.toLowerCase();
  if (l === 'ls' || l.includes('file') || l.includes('folder') || l.includes('path')) return FolderGit2;
  if (l === 'ping' || l === 'port_scan' || l.includes('shell') || l.includes('ssh')) return Terminal;
  if (l.includes('code') || l.includes('doc')) return FileCode;
  if (l.includes('web')) return Globe;
  if (l.includes('mem')) return Database;
  return Bot;
}

export const ConnectorsCatalogSection: React.FC<{ items: ConnectorItem[] }> = ({ items }) => (
  <section className="space-y-3 pt-2">
    <div className="flex items-center gap-2 text-xs font-semibold text-gray-300">
      <SlidersHorizontal className="w-4 h-4 text-cyber-red" />
      <span>Conectores base ({items.length})</span>
    </div>
    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
      {items.map((item) => {
        const Icon = item.icon;
        return (
          <div
            key={item.id}
            className="p-3.5 rounded-xl border border-[#1f2334] bg-[#0a0c14] flex items-start gap-3"
          >
            <div className="p-2 rounded-lg bg-[#121521] border border-[#232736] shrink-0">
              <Icon className="w-4 h-4 text-gray-300" />
            </div>
            <div className="flex-1 min-w-0 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-white truncate">{item.name}</h3>
                {item.status === 'connected' ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-950/50 text-emerald-300 border border-emerald-500/40 shrink-0">
                    <CheckCircle2 className="w-3 h-3" />
                    {item.statusLabel}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-amber-950/50 text-amber-300 border border-amber-500/40 shrink-0">
                    <Clock className="w-3 h-3" />
                    {item.statusLabel}
                  </span>
                )}
              </div>
              <p className="text-xs text-gray-400 leading-relaxed">{item.description}</p>
            </div>
          </div>
        );
      })}
    </div>
  </section>
);

const ToolRow: React.FC<{
  tool: McpToolItem;
  onToggle: (name: string, enabled: boolean) => Promise<void>;
  onRunTest: (name: string, args: Record<string, unknown>) => Promise<{ output: string; isError: boolean; ms?: number }>;
}> = ({ tool, onToggle, onRunTest }) => {
  const Icon = iconFor(tool.name);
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
      setTestResult(await onRunTest(tool.name, payload));
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="px-4 py-3 space-y-2.5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Icon className={`w-4 h-4 shrink-0 ${tool.enabled ? 'text-emerald-400' : 'text-gray-500'}`} />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className={`text-sm font-medium truncate ${tool.enabled ? 'text-white' : 'text-gray-400'}`}>
                {labelFor(tool.name)}
              </span>
              <span className="hidden sm:inline text-[11px] font-mono text-gray-500">{tool.name}</span>
            </div>
            <p className="text-xs text-gray-400 truncate">{tool.description || 'Herramienta del asistente.'}</p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {canTest && (
            <button
              type="button"
              onClick={() => setTesting((v) => !v)}
              className="px-2.5 py-1 rounded-md text-[11px] font-medium bg-[#121521] hover:bg-[#1a1e2e] border border-[#232736] text-gray-300 hover:text-white cursor-pointer flex items-center gap-1"
            >
              <Play className="w-2.5 h-2.5 text-cyber-red" />
              <span>{testing ? 'Cerrar' : 'Probar'}</span>
            </button>
          )}
          <button
            type="button"
            role="switch"
            aria-checked={Boolean(tool.enabled)}
            disabled={toggling}
            onClick={handleToggle}
            className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors cursor-pointer disabled:opacity-50 ${
              tool.enabled ? 'bg-emerald-500' : 'bg-white/15'
            }`}
            title={tool.enabled ? 'Desactivar en chat' : 'Activar en chat'}
          >
            <span
              className={`inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform ${
                tool.enabled ? 'translate-x-4.5' : 'translate-x-1'
              }`}
            />
          </button>
        </div>
      </div>

      {testing && canTest && (
        <form onSubmit={handleExecute} className="ml-7 p-3 rounded-lg bg-[#06070c] border border-[#1d2130] space-y-2">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {paramKeys.map((key) => (
              <label key={key} className="block space-y-1">
                <span className="text-[11px] font-mono text-gray-400">{key}</span>
                <input
                  type="text"
                  value={formArgs[key] ?? ''}
                  onChange={(e) => setFormArgs((prev) => ({ ...prev, [key]: e.target.value }))}
                  className="w-full px-2.5 py-1.5 rounded bg-[#0c0e16] border border-[#232736] focus:border-cyber-red text-xs font-mono text-gray-200 outline-none"
                />
              </label>
            ))}
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={running}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded bg-cyber-red hover:bg-cyber-red-bright text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              {running ? <Loader2 className="w-3 h-3 animate-spin" /> : <Play className="w-3 h-3" />}
              <span>{running ? 'Ejecutando…' : 'Ejecutar'}</span>
            </button>
          </div>
          {testResult && (
            <pre
              className={`p-2.5 rounded border text-[11px] font-mono overflow-x-auto whitespace-pre-wrap max-h-40 overflow-y-auto ${
                testResult.isError
                  ? 'bg-red-950/30 border-red-500/40 text-red-200'
                  : 'bg-black/60 border-[#232736] text-gray-300'
              }`}
            >
              {testResult.output}
            </pre>
          )}
        </form>
      )}
    </div>
  );
};

const PackAccordion: React.FC<{
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  tools: McpToolItem[];
  defaultOpen?: boolean;
  onToggle: (name: string, enabled: boolean) => Promise<void>;
  onTogglePack: (names: string[], enabled: boolean) => Promise<void>;
  onRunTest: (name: string, args: Record<string, unknown>) => Promise<{ output: string; isError: boolean; ms?: number }>;
}> = ({ title, subtitle, icon: Icon, tools, defaultOpen = true, onToggle, onTogglePack, onRunTest }) => {
  const [open, setOpen] = useState(defaultOpen);
  const [busy, setBusy] = useState(false);
  const enabledCount = tools.filter((t) => t.enabled).length;
  const allEnabled = enabledCount === tools.length && tools.length > 0;

  if (tools.length === 0) return null;

  const toggleAll = async (e: React.MouseEvent) => {
    e.stopPropagation();
    setBusy(true);
    try {
      await onTogglePack(tools.map((t) => t.name), !allEnabled);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-xl border border-[#1f2334] bg-[#0a0c14] overflow-hidden">
      <div
        onClick={() => setOpen((v) => !v)}
        className="px-4 py-3.5 flex items-center justify-between gap-3 cursor-pointer hover:bg-white/[0.02] transition-colors"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="p-2 rounded-lg bg-[#121521] border border-[#232736] shrink-0">
            <Icon className="w-4 h-4 text-cyber-red" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-white">{title}</h2>
              <span className="text-xs font-mono text-gray-500">
                {enabledCount}/{tools.length}
              </span>
            </div>
            <p className="text-xs text-gray-400 truncate">{subtitle}</p>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            disabled={busy}
            onClick={toggleAll}
            className={`px-2.5 py-1 rounded-md text-[11px] font-medium border cursor-pointer transition-colors disabled:opacity-50 ${
              allEnabled
                ? 'bg-emerald-950/50 border-emerald-500/40 text-emerald-300 hover:bg-emerald-950/80'
                : 'bg-[#121521] border-[#262b3f] text-gray-300 hover:text-white'
            }`}
          >
            {allEnabled ? 'Desactivar paquete' : 'Activar todo'}
          </button>
          <ChevronDown className={`w-4 h-4 text-gray-400 transition-transform ${open ? 'rotate-180' : ''}`} />
        </div>
      </div>

      {open && (
        <div className="border-t border-[#1b1f2e] divide-y divide-white/[0.05]">
          {tools.map((tool) => (
            <ToolRow key={tool.name} tool={tool} onToggle={onToggle} onRunTest={onRunTest} />
          ))}
        </div>
      )}
    </div>
  );
};

export const McpToolsCatalogSection: React.FC<{
  tools: McpToolItem[];
  isLoading: boolean;
  search: string;
  onToggle: (name: string, enabled: boolean) => Promise<void>;
  onTogglePack: (names: string[], enabled: boolean) => Promise<void>;
  onRunTest: (name: string, args: Record<string, unknown>) => Promise<{ output: string; isError: boolean; ms?: number }>;
}> = ({ tools, isLoading, search, onToggle, onTogglePack, onRunTest }) => {
  if (isLoading) {
    return (
      <div className="p-8 border border-[#1f2334] rounded-xl text-center text-xs text-gray-400 bg-[#0a0c14]">
        Sincronizando habilidades…
      </div>
    );
  }

  if (tools.length === 0) {
    return (
      <div className="p-8 border border-dashed border-[#232736] rounded-xl text-center space-y-1.5 bg-[#0a0c14]">
        <p className="text-sm font-medium text-gray-300">No se encontraron habilidades</p>
        <p className="text-xs text-gray-500">
          {search ? 'Prueba con otra palabra.' : 'Verifica que el gateway esté activo.'}
        </p>
      </div>
    );
  }

  const filesCode = tools.filter(
    (t) => (t.category || 'console') === 'console' && !ADVANCED_TOOL_NAMES.has(t.name)
  );
  const network = tools.filter((t) => t.category === 'network');
  const webMem = tools.filter((t) => t.category === 'web_memory');
  const advanced = tools.filter((t) => t.category === 'internal' || ADVANCED_TOOL_NAMES.has(t.name));

  return (
    <div className="space-y-3.5">
      <PackAccordion
        title="Archivos y Código"
        subtitle="Crear carpetas, escribir archivos, listar directorios, editar y ejecutar código."
        icon={FolderGit2}
        tools={filesCode}
        defaultOpen={true}
        onToggle={onToggle}
        onTogglePack={onTogglePack}
        onRunTest={onRunTest}
      />
      <PackAccordion
        title="Red y Acceso Remoto"
        subtitle="Diagnóstico con ping, escaneo de puertos TCP y comandos SSH en red local."
        icon={Terminal}
        tools={network}
        defaultOpen={false}
        onToggle={onToggle}
        onTogglePack={onTogglePack}
        onRunTest={onRunTest}
      />
      <PackAccordion
        title="Web y Memoria"
        subtitle="Búsqueda de información actualizada y recuerdos persistentes entre sesiones."
        icon={Globe}
        tools={webMem}
        defaultOpen={false}
        onToggle={onToggle}
        onTogglePack={onTogglePack}
        onRunTest={onRunTest}
      />
      <PackAccordion
        title="Avanzado / Motor Interno"
        subtitle="Herramientas de consola avanzada y primitivas internas del sistema."
        icon={Wrench}
        tools={advanced}
        defaultOpen={false}
        onToggle={onToggle}
        onTogglePack={onTogglePack}
        onRunTest={onRunTest}
      />
    </div>
  );
};
