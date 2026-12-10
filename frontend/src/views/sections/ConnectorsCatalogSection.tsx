import React, { useState } from 'react';
import {
  Bot,
  ChevronDown,
  Database,
  FileCode,
  FileText,
  FolderGit2,
  Globe,
  Loader2,
  Play,
  Sparkles,
  Terminal,
  Wrench,
} from 'lucide-react';

export interface ConnectorToolItem {
  name: string;
  description?: string;
  category?: string;
  enabled?: boolean;
  parameters?: {
    properties?: Record<string, { type?: string; description?: string }>;
    required?: string[];
  };
}

const TESTABLE_TOOLS = new Set(['ping', 'port_scan', 'ls', 'read_file', 'relic_web_search']);
const DEFAULT_TEST_ARGS: Record<string, Record<string, string>> = {
  ping: { host: '127.0.0.1', count: '2' },
  port_scan: { host: '127.0.0.1', ports: '80,3000,5173,8080' },
  ls: { path: '.' },
  read_file: { path: 'package.json' },
  relic_web_search: { query: 'RELIC neuro-symbolic' },
};

const labelFor = (name: string) =>
  name.replace(/[_-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

function iconFor(toolName: string): React.ComponentType<{ className?: string }> {
  const l = toolName.toLowerCase();
  if (l === 'ls' || l.includes('file') || l.includes('folder') || l.includes('path')) return FolderGit2;
  if (l === 'ping' || l === 'port_scan' || l.includes('shell') || l.includes('ssh')) return Terminal;
  if (l.startsWith('doc_')) return FileText;
  if (l.includes('code')) return FileCode;
  if (l.includes('web')) return Globe;
  if (l.startsWith('relic_')) return Database;
  return Bot;
}

const ConnectorRow: React.FC<{
  tool: ConnectorToolItem;
  readOnly: boolean;
  onToggle: (name: string, enabled: boolean) => Promise<void>;
  onRunTest: (name: string, args: Record<string, unknown>) => Promise<{ output: string; isError: boolean }>;
}> = ({ tool, readOnly, onToggle, onRunTest }) => {
  const Icon = iconFor(tool.name);
  const canTest = !readOnly && TESTABLE_TOOLS.has(tool.name);
  const [testing, setTesting] = useState(false);
  const [running, setRunning] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [formArgs, setFormArgs] = useState<Record<string, string>>(DEFAULT_TEST_ARGS[tool.name] || {});
  const [testResult, setTestResult] = useState<{ output: string; isError: boolean } | null>(null);
  const paramKeys = Object.keys(tool.parameters?.properties || DEFAULT_TEST_ARGS[tool.name] || {});

  const handleToggle = async () => {
    setToggling(true);
    try { await onToggle(tool.name, !tool.enabled); } finally { setToggling(false); }
  };

  const handleExecute = async (e: React.FormEvent) => {
    e.preventDefault();
    setRunning(true);
    try {
      const payload: Record<string, unknown> = { ...formArgs };
      if (tool.name === 'ping' && payload.count) payload.count = Number(payload.count);
      setTestResult(await onRunTest(tool.name, payload));
    } finally { setRunning(false); }
  };

  return (
    <div className="px-5 py-3.5 space-y-2.5">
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
            <p className="text-xs text-gray-400 truncate">{tool.description || 'Conector del asistente.'}</p>
          </div>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          {canTest && (
            <button
              type="button"
              onClick={() => setTesting((v) => !v)}
              className="px-3 py-1 rounded-full text-[11px] font-medium bg-surface-elevated hover:bg-surface-hover border border-white/10 text-gray-300 hover:text-white transition-all duration-200 cursor-pointer flex items-center gap-1"
            >
              <Play className="w-2.5 h-2.5 text-accent-soft" />
              <span>{testing ? 'Cerrar' : 'Probar'}</span>
            </button>
          )}
          {readOnly ? (
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
              Activo
            </span>
          ) : (
            <button
              type="button"
              role="switch"
              aria-checked={Boolean(tool.enabled)}
              disabled={toggling}
              onClick={handleToggle}
              className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors cursor-pointer disabled:opacity-50 ${
                tool.enabled ? 'bg-emerald-500' : 'bg-white/15'
              }`}
              title={tool.enabled ? 'Desactivar' : 'Activar'}
            >
              <span
                className={`inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform ${
                  tool.enabled ? 'translate-x-4.5' : 'translate-x-1'
                }`}
              />
            </button>
          )}
        </div>
      </div>

      {testing && canTest && (
        <form onSubmit={handleExecute} className="ml-7 p-3.5 rounded-xl bg-canvas border border-white/10 space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {paramKeys.map((key) => (
              <label key={key} className="block space-y-1">
                <span className="text-[11px] font-mono text-gray-400">{key}</span>
                <input
                  type="text"
                  value={formArgs[key] ?? ''}
                  onChange={(e) => setFormArgs((prev) => ({ ...prev, [key]: e.target.value }))}
                  className="w-full px-3 py-1.5 rounded-xl bg-surface border border-white/10 focus:border-accent-muted text-xs font-mono text-gray-200 outline-none transition-colors"
                />
              </label>
            ))}
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={running}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-accent-muted hover:bg-accent text-white text-xs font-medium transition-all duration-200 cursor-pointer disabled:opacity-50"
            >
              {running ? <Loader2 className="w-3 h-3 animate-spin" /> : <Play className="w-3 h-3" />}
              <span>{running ? 'Ejecutando…' : 'Ejecutar'}</span>
            </button>
          </div>
          {testResult && (
            <pre
              className={`p-3 rounded-xl border text-[11px] font-mono overflow-x-auto whitespace-pre-wrap max-h-40 overflow-y-auto ${
                testResult.isError
                  ? 'bg-red-950/30 border-red-500/30 text-red-200'
                  : 'bg-surface border-white/10 text-gray-300'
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

const PACK_META: Array<{ id: string; title: string; subtitle: string; icon: React.ComponentType<{ className?: string }>; defaultOpen: boolean }> = [
  { id: 'console', title: 'Archivos y Código', subtitle: 'Crear carpetas, escribir archivos, listar directorios, editar y ejecutar código.', icon: FolderGit2, defaultOpen: true },
  { id: 'documents', title: 'Documentos', subtitle: 'Búsqueda, lectura por secciones y estadísticas de documentos autorizados.', icon: FileText, defaultOpen: true },
  { id: 'network', title: 'Red y Acceso Remoto', subtitle: 'Diagnóstico con ping, escaneo de puertos TCP y comandos SSH en red local.', icon: Terminal, defaultOpen: false },
  { id: 'web_memory', title: 'Web y Memoria', subtitle: 'Búsqueda de información actualizada y recuerdos persistentes entre sesiones.', icon: Globe, defaultOpen: false },
  { id: 'relic_mcp', title: 'RELIC MCP', subtitle: 'Primitivas neuro-simbólicas, verificación y recuperación de contexto.', icon: Sparkles, defaultOpen: false },
  { id: 'internal', title: 'Avanzado / Motor Interno', subtitle: 'Herramientas de consola avanzada y primitivas internas del sistema.', icon: Wrench, defaultOpen: false },
];

export const ConnectorToolsCatalogSection: React.FC<{
  tools: ConnectorToolItem[];
  isLoading: boolean;
  search: string;
  readOnly: boolean;
  onToggle: (name: string, enabled: boolean) => Promise<void>;
  onTogglePack: (names: string[], enabled: boolean) => Promise<void>;
  onRunTest: (name: string, args: Record<string, unknown>) => Promise<{ output: string; isError: boolean }>;
}> = ({ tools, isLoading, search, readOnly, onToggle, onTogglePack, onRunTest }) => {
  const [openPacks, setOpenPacks] = useState<Record<string, boolean>>({ console: true, documents: true });
  const [busyPack, setBusyPack] = useState<string | null>(null);

  if (isLoading) {
    return (
      <div className="p-8 rounded-2xl bg-surface border border-white/10 text-center text-xs text-gray-400">
        Sincronizando conectores…
      </div>
    );
  }
  if (tools.length === 0) {
    return (
      <div className="p-8 rounded-2xl bg-surface border border-dashed border-white/15 text-center space-y-1.5">
        <p className="text-sm font-medium text-gray-300">No se encontraron conectores</p>
        <p className="text-xs text-gray-500">{search ? 'Prueba con otra palabra.' : 'Verifica que el gateway esté activo.'}</p>
      </div>
    );
  }

  const knownIds = new Set(PACK_META.map((p) => p.id));
  const extraCategories = Array.from(new Set(tools.map((t) => t.category || 'console').filter((c) => !knownIds.has(c))));
  const allPacks = [
    ...PACK_META,
    ...extraCategories.map((id) => ({ id, title: labelFor(id), subtitle: `Conectores de categoría ${id}.`, icon: Bot, defaultOpen: false })),
  ];

  return (
    <div className="space-y-3.5 font-sans">
      {allPacks.map((pack) => {
        const packTools = tools.filter((t) => (t.category || 'console') === pack.id);
        if (packTools.length === 0) return null;
        const Icon = pack.icon;
        const open = openPacks[pack.id] ?? pack.defaultOpen;
        const enabledCount = packTools.filter((t) => t.enabled).length;
        const allEnabled = enabledCount === packTools.length;
        return (
          <div
            key={pack.id}
            className="rounded-2xl bg-surface border border-white/10 hover:border-white/20 transition-all duration-200 overflow-hidden"
          >
            <div
              onClick={() => setOpenPacks((p) => ({ ...p, [pack.id]: !open }))}
              className="px-5 py-4 flex items-center justify-between gap-3 cursor-pointer hover:bg-white/[0.02] transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="p-2.5 rounded-xl bg-surface-elevated border border-white/10 shrink-0">
                  <Icon className="w-4 h-4 text-accent-soft" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="text-sm font-semibold text-white">{pack.title}</h2>
                    <span className="text-xs font-mono text-gray-400">
                      {enabledCount}/{packTools.length}
                    </span>
                  </div>
                  <p className="text-xs text-gray-400 truncate">{pack.subtitle}</p>
                </div>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                {!readOnly && (
                  <button
                    type="button"
                    disabled={busyPack === pack.id}
                    onClick={async (e) => {
                      e.stopPropagation();
                      setBusyPack(pack.id);
                      try { await onTogglePack(packTools.map((t) => t.name), !allEnabled); } finally { setBusyPack(null); }
                    }}
                    className={`px-3 py-1 rounded-full text-[11px] font-medium border cursor-pointer transition-all duration-200 disabled:opacity-50 ${
                      allEnabled
                        ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/25'
                        : 'bg-surface-elevated hover:bg-surface-hover border-white/10 text-gray-300 hover:text-white'
                    }`}
                  >
                    {allEnabled ? 'Desactivar paquete' : 'Activar todo'}
                  </button>
                )}
                <ChevronDown className={`w-4 h-4 text-gray-400 transition-transform ${open ? 'rotate-180' : ''}`} />
              </div>
            </div>
            {open && (
              <div className="border-t border-white/10 divide-y divide-white/[0.06]">
                {packTools.map((tool) => (
                  <ConnectorRow key={tool.name} tool={tool} readOnly={readOnly} onToggle={onToggle} onRunTest={onRunTest} />
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};
