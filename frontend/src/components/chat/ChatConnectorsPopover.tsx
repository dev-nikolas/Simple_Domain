import React, { useEffect, useRef, useState } from 'react';
import { Blocks, CheckCircle2, Globe, FolderGit2, FileText, Terminal, Database, FileCode, Bot } from 'lucide-react';
import { buildApiUrl } from '../../config/endpoints';
import { getStoredToken } from '../../services/controlPlaneAuth';

interface ChatConnectorSummary {
  name: string;
  description?: string;
  enabled?: boolean;
}

const FRIENDLY_NAMES: Record<string, string> = {
  ls: 'Explorar carpeta',
  find_path: 'Buscar ruta',
  read_file: 'Leer archivo',
  write_file: 'Escribir archivo',
  edit_file: 'Editar archivo',
  run_code: 'Ejecutar código',
  doc_search: 'Buscar en documentos',
  doc_read_section: 'Leer documento',
  relic_web_search: 'Búsqueda Web',
  relic_memorize: 'Guardar en memoria',
  relic_recall: 'Consultar memoria',
  ping: 'Conectividad',
  port_scan: 'Escaneo de puertos',
};

function iconForConnector(name: string): React.ComponentType<{ className?: string }> {
  const n = name.toLowerCase();
  if (n.includes('web')) return Globe;
  if (n.includes('doc')) return FileText;
  if (n.includes('code')) return FileCode;
  if (n.includes('file') || n.includes('folder') || n === 'ls' || n.includes('path')) return FolderGit2;
  if (n.includes('ping') || n.includes('port')) return Terminal;
  if (n.startsWith('relic_')) return Database;
  return Bot;
}

export const ChatConnectorsPopover: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [items, setItems] = useState<ChatConnectorSummary[]>([]);
  const [loaded, setLoaded] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setIsOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) setIsOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [isOpen]);

  useEffect(() => {
    const token = getStoredToken();
    fetch(buildApiUrl('/v1/connectors'), {
      cache: 'no-store',
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: unknown) => {
        if (!data) return;
        const rec = data as Record<string, unknown>;
        const list = Array.isArray(data)
          ? data
          : Array.isArray(rec.connectors)
            ? rec.connectors
            : Array.isArray(rec.tools)
              ? rec.tools
              : [];
        setItems(list as ChatConnectorSummary[]);
      })
      .catch(() => {
        // Keep silent if gateway is offline
      })
      .finally(() => setLoaded(true));
  }, []);

  const activeItems = items.filter((c) => c.enabled !== false);

  return (
    <div className="relative font-sans select-none" ref={ref}>
      <button
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        title="Herramientas y conectores disponibles"
        className={`h-9 px-3 rounded-control border text-xs font-medium inline-flex items-center gap-1.5 transition-all duration-200 cursor-pointer ${
          isOpen
            ? 'bg-relic-surface-2 border-relic-border text-relic-text'
            : 'bg-relic-surface-2 hover:bg-relic-surface-hover border-relic-border text-relic-muted hover:text-relic-text'
        }`}
      >
        <Blocks className="w-3.5 h-3.5 text-relic-ok shrink-0" />
        <span className="hidden sm:inline">Herramientas</span>
      </button>

      {isOpen && (
        <div
          role="dialog"
          aria-label="Herramientas disponibles"
          className="absolute bottom-full left-0 mb-2 w-72 sm:w-80 bg-relic-surface-1 border border-relic-border rounded-card p-4 space-y-2.5 z-50 shadow-m3-popover animate-m3-scale-in"
        >
          <div className="flex items-center justify-between border-b border-relic-border pb-2">
            <span className="text-xs font-semibold text-relic-text">Herramientas del chat</span>
            {loaded && (
              <span className="text-xs font-medium text-relic-ok tabular-nums">
                {activeItems.length} habilitadas
              </span>
            )}
          </div>

          {activeItems.length === 0 ? (
            <p className="text-xs text-relic-muted py-2">
              No hay conectores activos en este momento.
            </p>
          ) : (
            <div className="max-h-56 overflow-y-auto space-y-1 pr-0.5">
              {activeItems.slice(0, 12).map((item) => {
                const Icon = iconForConnector(item.name);
                return (
                  <div
                    key={item.name}
                    className="flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-control bg-relic-surface-2 border border-relic-border"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-7 h-7 rounded-control bg-relic-ok-subtle border border-transparent flex items-center justify-center shrink-0 text-relic-ok">
                        <Icon className="w-3.5 h-3.5" />
                      </div>
                      <span className="text-xs font-medium text-relic-text truncate">
                        {FRIENDLY_NAMES[item.name] || item.name.replace(/[_-]+/g, ' ')}
                      </span>
                    </div>
                    <CheckCircle2 className="w-3.5 h-3.5 text-relic-ok shrink-0" />
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
