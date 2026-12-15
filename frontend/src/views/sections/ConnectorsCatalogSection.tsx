import React, { useState } from 'react';
import { Bot, ChevronDown, FileText, FolderGit2, Globe, Sparkles, Terminal, Wrench } from 'lucide-react';
import { ConnectorToolItem, ConnectorToolRow, labelFor } from './ConnectorToolRow';

export type { ConnectorToolItem } from './ConnectorToolRow';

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

  if (isLoading) return <div className="p-8 rounded-2xl bg-surface border border-white/10 text-center text-xs text-gray-400">Sincronizando conectores…</div>;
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
          <div key={pack.id} className="rounded-2xl bg-surface border border-white/10 hover:border-white/20 transition-all duration-200 overflow-hidden">
            <div onClick={() => setOpenPacks((p) => ({ ...p, [pack.id]: !open }))} className="px-5 py-4 flex items-center justify-between gap-3 cursor-pointer hover:bg-white/[0.02] transition-colors">
              <div className="flex items-center gap-3 min-w-0">
                <div className="p-2.5 rounded-xl bg-surface-elevated border border-white/10 shrink-0">
                  <Icon className="w-4 h-4 text-relic-muted" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="text-sm font-semibold text-white">{pack.title}</h2>
                    <span className="text-xs font-mono text-gray-400">{enabledCount}/{packTools.length}</span>
                  </div>
                  <p className="text-xs text-gray-400 truncate">{pack.subtitle}</p>
                </div>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                {!readOnly && (
                  <button type="button" disabled={busyPack === pack.id} onClick={async (e) => { e.stopPropagation(); setBusyPack(pack.id); try { await onTogglePack(packTools.map((t) => t.name), !allEnabled); } finally { setBusyPack(null); } }} className={`px-3 py-1 rounded-full text-xs font-medium border cursor-pointer transition-all duration-200 disabled:opacity-50 ${allEnabled ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/25' : 'bg-surface-elevated hover:bg-surface-hover border-white/10 text-gray-300 hover:text-white'}`}>
                    {allEnabled ? 'Desactivar paquete' : 'Activar todo'}
                  </button>
                )}
                <ChevronDown className={`w-4 h-4 text-gray-400 transition-transform ${open ? 'rotate-180' : ''}`} />
              </div>
            </div>
            {open && (
              <div className="border-t border-line-subtle p-4 grid grid-cols-1 md:grid-cols-2 gap-3 bg-canvas/40">
                {packTools.map((tool) => (
                  <ConnectorToolRow key={tool.name} tool={tool} readOnly={readOnly} onToggle={onToggle} onRunTest={onRunTest} />
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};
