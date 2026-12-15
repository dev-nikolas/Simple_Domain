import React, { useState } from 'react';
import { Bot, Database, FileCode, FileText, FolderGit2, Globe, Loader2, Play, Terminal } from 'lucide-react';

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

const FRIENDLY_LABELS: Record<string, string> = {
  ls: 'Explorar carpeta',
  find_path: 'Buscar archivo o ruta',
  read_file: 'Leer archivo',
  write_file: 'Escribir archivo',
  create_folder: 'Crear carpeta',
  run_code: 'Ejecutar código',
  edit_file: 'Editar archivo',
  doc_search: 'Buscar en documentos',
  doc_read_section: 'Leer sección de documento',
  doc_stats: 'Estadísticas de documentos',
  ping: 'Prueba de conectividad',
  port_scan: 'Escaneo de puertos',
  relic_web_search: 'Búsqueda en la web',
  relic_memorize: 'Guardar en memoria',
  relic_recall: 'Consultar memoria',
};

export const labelFor = (name: string) =>
  FRIENDLY_LABELS[name] || name.replace(/[_-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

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

export const ConnectorToolRow: React.FC<{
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
    <div className="rounded-2xl bg-surface border border-line-subtle hover:border-white/15 hover:bg-surface-raised p-4 space-y-2.5 m3-card-interactive">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
            tool.enabled ? 'bg-emerald-950/50 border-emerald-500/35 text-emerald-400' : 'bg-canvas border-line-subtle text-ink-muted'
          }`}>
            <Icon className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <span
              title={tool.name}
              className={`block text-sm font-medium truncate ${tool.enabled ? 'text-ink-primary' : 'text-ink-secondary'}`}
            >
              {labelFor(tool.name)}
            </span>
            <p className="text-xs text-ink-secondary line-clamp-2 mt-0.5">{tool.description || 'Conector del asistente.'}</p>
          </div>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          {canTest && (
            <button type="button" onClick={() => setTesting((v) => !v)} className="px-3 py-1 rounded-full text-xs font-medium bg-surface-elevated hover:bg-surface-hover border border-white/10 text-gray-300 hover:text-white transition-all duration-200 cursor-pointer flex items-center gap-1">
              <Play className="w-2.5 h-2.5 text-relic-muted" />
              <span>{testing ? 'Cerrar' : 'Probar'}</span>
            </button>
          )}
          {readOnly ? (
            <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">Activo</span>
          ) : (
            <button type="button" role="switch" aria-checked={Boolean(tool.enabled)} disabled={toggling} onClick={handleToggle} className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors cursor-pointer disabled:opacity-50 ${tool.enabled ? 'bg-emerald-500' : 'bg-white/15'}`} title={tool.enabled ? 'Desactivar' : 'Activar'}>
              <span className={`inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform ${tool.enabled ? 'translate-x-4.5' : 'translate-x-1'}`} />
            </button>
          )}
        </div>
      </div>

      {testing && canTest && (
        <form onSubmit={handleExecute} className="ml-7 p-3.5 rounded-xl bg-canvas border border-white/10 space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {paramKeys.map((key) => (
              <label key={key} className="block space-y-1">
                <span className="text-xs font-mono text-gray-400">{key}</span>
                <input type="text" value={formArgs[key] ?? ''} onChange={(e) => setFormArgs((prev) => ({ ...prev, [key]: e.target.value }))} className="w-full px-3 py-1.5 rounded-xl bg-surface border border-white/10 focus:border-relic-accent text-xs font-mono text-gray-200 outline-none transition-colors" />
              </label>
            ))}
          </div>
          <div className="flex justify-end">
            <button type="submit" disabled={running} className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-relic-accent hover:bg-relic-accent-hover text-relic-accent-fg text-xs font-medium transition-all duration-200 cursor-pointer disabled:opacity-50">
              {running ? <Loader2 className="w-3 h-3 animate-spin" /> : <Play className="w-3 h-3" />}
              <span>{running ? 'Ejecutando…' : 'Ejecutar'}</span>
            </button>
          </div>
          {testResult && (
            <pre className={`p-3 rounded-xl border text-xs font-mono overflow-x-auto whitespace-pre-wrap max-h-40 overflow-y-auto ${testResult.isError ? 'bg-red-950/30 border-red-500/30 text-red-200' : 'bg-surface border-white/10 text-gray-300'}`}>{testResult.output}</pre>
          )}
        </form>
      )}
    </div>
  );
};
