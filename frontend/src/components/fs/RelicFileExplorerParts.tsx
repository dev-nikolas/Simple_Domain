import React from 'react';
import { ChevronRight, File, Folder } from 'lucide-react';
import { FsEntry } from '../../services/fsApi';

export const BreadcrumbsNav: React.FC<{
  breadcrumbs: Array<{ label: string; path: string }>;
  onNavigate: (path: string) => void;
}> = ({ breadcrumbs, onNavigate }) => (
  <nav aria-label="Ruta actual" className="flex flex-wrap items-center gap-1 text-xs bg-canvas-deep border border-line-muted rounded-lg px-3 py-2">
    {breadcrumbs.length === 0 ? (
      <span className="text-gray-500">Cargando ruta…</span>
    ) : (
      breadcrumbs.map((crumb, idx) => (
        <React.Fragment key={crumb.path}>
          {idx > 0 && crumb.label !== '/' && <ChevronRight className="w-3 h-3 text-gray-500 shrink-0" />}
          <button type="button" onClick={() => onNavigate(crumb.path)} aria-label={`Ir a ${crumb.label}`} className={`hover:underline cursor-pointer rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relic-accent focus-visible:ring-offset-2 focus-visible:ring-offset-canvas ${idx === breadcrumbs.length - 1 ? 'text-relic-accent font-bold' : 'text-gray-300 hover:text-white'}`}>
            {crumb.label}
          </button>
        </React.Fragment>
      ))
    )}
  </nav>
);

export const FileExplorerEntries: React.FC<{
  loading: boolean;
  hasData: boolean;
  entries: FsEntry[];
  onOpenDir: (path: string) => void;
}> = ({ loading, hasData, entries, onOpenDir }) => (
  <div className="bg-canvas-deep border border-line-muted rounded-lg divide-y divide-line-muted overflow-y-auto flex-1 min-h-[220px]">
    {loading && !hasData ? (
      <div className="p-6 text-center text-xs text-gray-400">Cargando directorio…</div>
    ) : !hasData || entries.length === 0 ? (
      <div className="p-6 text-center text-xs text-gray-500">Carpeta vacía.</div>
    ) : (
      entries.map((entry) =>
        entry.isDirectory ? (
          <button key={entry.path} type="button" onClick={() => onOpenDir(entry.path)} aria-label={`Abrir carpeta ${entry.name}`} className="w-full min-h-[44px] px-3 py-2 flex items-center gap-2 text-left text-xs text-gray-200 hover:text-white hover:bg-white/5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relic-accent focus-visible:ring-offset-2 focus-visible:ring-offset-canvas">
            <Folder className="w-4 h-4 text-relic-accent shrink-0" />
            <span className="truncate">{entry.name}</span>
          </button>
        ) : (
          <div key={entry.path} className="min-h-[44px] px-3 py-2 flex items-center gap-2 text-xs text-gray-400">
            <File className="w-4 h-4 text-gray-500 shrink-0" />
            <span className="truncate">{entry.name}</span>
          </div>
        ),
      )
    )}
  </div>
);
