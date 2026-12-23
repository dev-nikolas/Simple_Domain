/**
 * Simple Domain — Panel de Plugins y Servidores MCP Externos
 */

import React, { useCallback, useEffect, useState } from 'react';
import { Plug, Plus, Trash2 } from 'lucide-react';
import { buildApiUrl } from '../../config/endpoints';
import { getStoredToken } from '../../services/controlPlaneAuth';

interface ExternalServer {
  id: string; name: string; transport: 'stdio' | 'http';
  command?: string; args?: string[]; url?: string;
}
interface McpTemplate {
  id: string; name: string; description: string;
  transport: 'stdio' | 'http'; command: string; args: string[];
}

function mcpHeaders(extra?: Record<string, string>): Record<string, string> {
  const token = getStoredToken();
  return { ...extra, ...(token ? { Authorization: `Bearer ${token}` } : {}) };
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

  const load = useCallback(async () => {
    try {
      const res = await fetch(buildApiUrl('/v1/mcp/servers'), { cache: 'no-store', headers: mcpHeaders(), signal: AbortSignal.timeout(15000) });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(typeof data?.error === 'string' ? data.error : `No se pudieron cargar los conectores (${res.status}).`);
        return;
      }
      const data = await res.json();
      setServers(Array.isArray(data.servers) ? data.servers : []);
      setTemplates(Array.isArray(data.templates) ? data.templates : []);
      setError(null);
    } catch (err) {
      setError(err instanceof Error && err.name === 'TimeoutError' ? 'Tiempo de espera agotado al consultar conectores.' : 'No se pudo conectar con el servicio de conectores.');
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const addServer = async (payload: Record<string, unknown>) => {
    setError(null);
    try {
      const res = await fetch(buildApiUrl('/v1/mcp/servers'), {
        method: 'POST', headers: mcpHeaders({ 'Content-Type': 'application/json' }), signal: AbortSignal.timeout(15000), body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setError(typeof err?.error === 'string' ? err.error : 'No se pudo registrar el conector.');
        return;
      }
      setShowForm(false); setName(''); setArgsText(''); setUrl('');
      await load();
    } catch { setError('No se pudo conectar para registrar el conector.'); }
  };

  const removeServer = async (id: string) => {
    setError(null);
    try {
      const res = await fetch(buildApiUrl(`/v1/mcp/servers/${encodeURIComponent(id)}`), { method: 'DELETE', headers: mcpHeaders(), signal: AbortSignal.timeout(15000) });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setError(typeof err?.error === 'string' ? err.error : `No se pudo eliminar el conector (${res.status}).`);
        return;
      }
      await load();
    } catch { setError('No se pudo conectar para eliminar el conector.'); }
  };

  return (
    <div className="space-y-4 pt-2">
      <div className="flex items-center justify-between border-b border-relic-border pb-2">
        <div className="flex items-center gap-2">
          <Plug className="w-4 h-4 text-relic-accent" />
          <h2 className="text-xs uppercase tracking-wider text-relic-text font-semibold">Conectores externos ({servers.length})</h2>
        </div>
        <button type="button" onClick={() => setShowForm((v) => !v)} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-control bg-relic-accent hover:bg-relic-accent-hover text-relic-accent-fg text-xs font-semibold cursor-pointer">
          <Plus className="w-3.5 h-3.5" />
          <span>{showForm ? 'Cancelar' : 'Agregar conector'}</span>
        </button>
      </div>

      {error && <p role="alert" className="text-xs text-relic-danger bg-relic-danger-subtle border border-relic-danger/40 rounded-control px-3 py-2">{error}</p>}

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
          className="p-4 rounded-card bg-relic-surface-1 border border-relic-border space-y-3 text-xs"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input type="text" required value={name} onChange={(e) => setName(e.target.value)} placeholder="Nombre del conector (ej. GitHub)" className="px-3 py-2 rounded-control bg-relic-bg border border-relic-border text-relic-text outline-none focus:border-relic-accent" />
            <select value={transport} onChange={(e) => setTransport(e.target.value as 'stdio' | 'http')} className="px-3 py-2 rounded-control bg-relic-bg border border-relic-border text-relic-text outline-none">
              <option value="stdio">Proceso local (STDIO)</option>
              <option value="http">Servidor remoto (HTTP/SSE)</option>
            </select>
          </div>
          {transport === 'stdio' ? (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input type="text" value={command} onChange={(e) => setCommand(e.target.value)} placeholder="Comando (ej. npx, python)" className="px-3 py-2 rounded-control bg-relic-bg border border-relic-border text-relic-text outline-none" />
              <input type="text" value={argsText} onChange={(e) => setArgsText(e.target.value)} placeholder="Argumentos" className="sm:col-span-2 px-3 py-2 rounded-control bg-relic-bg border border-relic-border text-relic-text outline-none" />
            </div>
          ) : (
            <input type="url" required value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://mi-servidor.local/mcp" className="w-full px-3 py-2 rounded-control bg-relic-bg border border-relic-border text-relic-text outline-none" />
          )}
          <div className="flex justify-end">
            <button type="submit" className="px-3.5 py-1.5 rounded-control bg-relic-accent hover:bg-relic-accent-hover text-relic-accent-fg font-semibold cursor-pointer">Guardar conector</button>
          </div>
        </form>
      )}

      {servers.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {servers.map((s) => (
            <div key={s.id} className="p-3.5 rounded-card border border-relic-border bg-relic-surface-1 flex items-center justify-between gap-2 text-xs">
              <div className="min-w-0">
                <div className="font-semibold text-relic-text truncate">{s.name}</div>
                <div className="text-xs font-mono text-relic-muted truncate">{s.transport === 'stdio' ? `${s.command} ${(s.args || []).join(' ')}` : s.url}</div>
              </div>
              <button type="button" onClick={() => void removeServer(s.id)} className="text-relic-muted hover:text-relic-danger cursor-pointer" aria-label={`Eliminar ${s.name}`} title="Eliminar">
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      )}

      {templates.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {templates.map((tpl) => (
            <div key={tpl.id} className="p-3 rounded-card border border-relic-border bg-relic-bg flex items-center justify-between gap-2 text-xs">
              <div className="min-w-0">
                <div className="font-semibold text-relic-text">{tpl.name}</div>
                <p className="text-xs text-relic-muted truncate">{tpl.description}</p>
              </div>
              <button type="button" onClick={() => void addServer({ name: tpl.name, transport: tpl.transport, command: tpl.command, args: tpl.args })} className="px-2.5 py-1 rounded-control bg-relic-surface-2 hover:bg-relic-surface-hover border border-relic-border text-relic-text text-xs font-medium cursor-pointer shrink-0">
                Instalar
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
