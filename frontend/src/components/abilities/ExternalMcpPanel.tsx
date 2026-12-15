/**
 * Simple Domain — Panel de Plugins y Servidores MCP Externos (< 180 líneas, SRP)
 */

import React, { useEffect, useState } from 'react';
import { Plug, Plus, Trash2 } from 'lucide-react';
import { buildApiUrl } from '../../config/endpoints';

interface ExternalServer {
  id: string; name: string; transport: 'stdio' | 'http';
  command?: string; args?: string[]; url?: string;
}
interface McpTemplate {
  id: string; name: string; description: string;
  transport: 'stdio' | 'http'; command: string; args: string[];
}

export const ExternalMcpPanel: React.FC = () => {
  const [servers, setServers] = useState<ExternalServer[]>([]);
  const [templates, setTemplates] = useState<McpTemplate[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState('');
  const [transport, setTransport] = useState<'stdio' | 'http'>('stdio');
  const [command, setCommand] = useState('npx');
  const [argsText, setArgsText] = useState('');
  const [url, setUrl] = useState('');
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    try {
      const res = await fetch(buildApiUrl('/v1/mcp/servers'), { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        setServers(Array.isArray(data.servers) ? data.servers : []);
        setTemplates(Array.isArray(data.templates) ? data.templates : []);
      }
    } catch { /* ignorar */ }
  };

  useEffect(() => { void load(); }, []);

  const addServer = async (payload: Record<string, unknown>) => {
    setError(null);
    const res = await fetch(buildApiUrl('/v1/mcp/servers'), {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      setError(err.error || 'No se pudo registrar el plugin MCP.');
      return;
    }
    setShowForm(false); setName(''); setArgsText(''); setUrl('');
    await load();
  };

  const removeServer = async (id: string) => {
    await fetch(buildApiUrl(`/v1/mcp/servers/${encodeURIComponent(id)}`), { method: 'DELETE' });
    await load();
  };

  return (
    <div className="space-y-4 pt-2">
      <div className="flex items-center justify-between border-b border-line-muted pb-2">
        <div className="flex items-center gap-2">
          <Plug className="w-4 h-4 text-relic-accent" />
          <h2 className="text-xs uppercase tracking-wider text-gray-300 font-bold">
            Plugins y Servidores MCP Externos ({servers.length})
          </h2>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-relic-accent hover:bg-relic-accent-hover text-relic-accent-fg text-xs font-bold cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{showForm ? 'Cancelar' : 'Agregar MCP externo'}</span>
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void addServer({
              name, transport,
              command: transport === 'stdio' ? command : undefined,
              args: transport === 'stdio' ? argsText.split(/\s+/).filter(Boolean) : [],
              url: transport === 'http' ? url : undefined,
            });
          }}
          className="p-4 rounded-xl bg-canvas border border-line-muted space-y-3 text-xs"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input type="text" required value={name} onChange={(e) => setName(e.target.value)}
              placeholder="Nombre del plugin (ej. Mi GitHub MCP)"
              className="px-3 py-2 rounded-lg bg-canvas-deep border border-line-muted text-gray-200 outline-none focus:border-relic-accent" />
            <select value={transport} onChange={(e) => setTransport(e.target.value as 'stdio' | 'http')}
              className="px-3 py-2 rounded-lg bg-canvas-deep border border-line-muted text-gray-200 outline-none">
              <option value="stdio">STDIO (comando local / npx / python)</option>
              <option value="http">HTTP / SSE (servidor remoto o local)</option>
            </select>
          </div>
          {transport === 'stdio' ? (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input type="text" value={command} onChange={(e) => setCommand(e.target.value)}
                placeholder="Comando (ej. npx, python)"
                className="px-3 py-2 rounded-lg bg-canvas-deep border border-line-muted text-gray-200 outline-none" />
              <input type="text" value={argsText} onChange={(e) => setArgsText(e.target.value)}
                placeholder="Argumentos (ej. -y @modelcontextprotocol/server-github)"
                className="sm:col-span-2 px-3 py-2 rounded-lg bg-canvas-deep border border-line-muted text-gray-200 outline-none" />
            </div>
          ) : (
            <input type="url" required value={url} onChange={(e) => setUrl(e.target.value)}
              placeholder="https://mi-servidor-mcp.local/mcp"
              className="w-full px-3 py-2 rounded-lg bg-canvas-deep border border-line-muted text-gray-200 outline-none" />
          )}
          {error && <p role="alert" className="text-red-400">{error}</p>}
          <div className="flex justify-end">
            <button type="submit" className="px-3.5 py-1.5 rounded-lg bg-relic-accent-subtle text-white font-bold cursor-pointer">
              Guardar plugin
            </button>
          </div>
        </form>
      )}

      {servers.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {servers.map((s) => (
            <div key={s.id} className="p-3.5 rounded-xl border border-line-muted bg-canvas flex items-center justify-between gap-2 text-xs">
              <div className="min-w-0">
                <div className="font-bold text-white truncate">{s.name}</div>
                <div className="text-xs font-mono text-gray-400 truncate">
                  {s.transport === 'stdio' ? `${s.command} ${(s.args || []).join(' ')}` : s.url}
                </div>
              </div>
              <button type="button" onClick={() => void removeServer(s.id)} className="text-gray-500 hover:text-red-400 cursor-pointer" title="Eliminar">
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      )}

      {templates.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {templates.map((tpl) => (
            <div key={tpl.id} className="p-3 rounded-xl border border-line-muted bg-canvas-deep flex items-center justify-between gap-2 text-xs">
              <div className="min-w-0">
                <div className="font-bold text-gray-200">{tpl.name}</div>
                <p className="text-xs text-gray-500 truncate">{tpl.description}</p>
              </div>
              <button type="button"
                onClick={() => void addServer({ name: tpl.name, transport: tpl.transport, command: tpl.command, args: tpl.args })}
                className="px-2.5 py-1 rounded bg-surface-alt hover:bg-relic-accent-subtle border border-line-muted text-gray-200 hover:text-white text-xs font-bold cursor-pointer shrink-0">
                Instalar
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
