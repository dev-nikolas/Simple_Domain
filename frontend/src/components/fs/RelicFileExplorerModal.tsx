/**
 * Simple Domain — Modal Explorador de Archivos RELIC
 * Reemplaza el selector nativo (zenity) para navegar rutas permitidas y crear carpetas.
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowUp, ChevronRight, File, Folder, FolderOpen, FolderPlus, RefreshCw, X } from 'lucide-react';
import { browseFs, createFsFolder, FsBrowseResponse, FsRoot } from '../../services/fsApi';

export interface RelicFileExplorerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectPath?: (selectedPath: string) => void;
  initialPath?: string;
  title?: string;
}

function normalizeRoot(root: FsRoot): { label: string; path: string } {
  if (typeof root === 'string') return { label: root, path: root };
  return { label: root.label || root.name || root.path, path: root.path };
}

function buildBreadcrumbs(currentPath: string): Array<{ label: string; path: string }> {
  if (!currentPath) return [];
  const isPosix = currentPath.startsWith('/');
  const parts = currentPath.split(/[\\/]+/).filter(Boolean);
  const crumbs: Array<{ label: string; path: string }> = isPosix ? [{ label: '/', path: '/' }] : [];
  parts.forEach((part, idx) => {
    const joined = isPosix ? `/${parts.slice(0, idx + 1).join('/')}` : parts.slice(0, idx + 1).join('/');
    crumbs.push({ label: part, path: joined });
  });
  return crumbs;
}

export const RelicFileExplorerModal: React.FC<RelicFileExplorerModalProps> = ({
  isOpen,
  onClose,
  onSelectPath,
  initialPath,
  title = 'Explorador de Archivos RELIC',
}) => {
  const [data, setData] = useState<FsBrowseResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showNewFolder, setShowNewFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [creating, setCreating] = useState(false);

  const loadPath = useCallback(async (targetPath?: string) => {
    setLoading(true);
    setError(null);
    try {
      setData(await browseFs(targetPath));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo listar el directorio.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    window.dispatchEvent(new CustomEvent('relic:modal-open'));
    return () => {
      window.dispatchEvent(new CustomEvent('relic:modal-close'));
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    setShowNewFolder(false);
    setNewFolderName('');
    void loadPath(initialPath);
  }, [isOpen, initialPath, loadPath]);

  const roots = useMemo(() => (data?.roots ?? []).map(normalizeRoot), [data?.roots]);
  const currentPath = data?.currentPath ?? '';
  const breadcrumbs = useMemo(() => buildBreadcrumbs(currentPath), [currentPath]);

  const activeRootPath = useMemo(() => {
    const matches = roots.filter(
      (r) => currentPath === r.path || currentPath.startsWith(`${r.path.replace(/\/+$/, '')}/`),
    );
    return matches.sort((a, b) => b.path.length - a.path.length)[0]?.path ?? '';
  }, [roots, currentPath]);

  const handleCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newFolderName.trim();
    if (!cleaned || !currentPath) return;
    setCreating(true);
    setError(null);
    try {
      await createFsFolder(currentPath, cleaned);
      setNewFolderName('');
      setShowNewFolder(false);
      await loadPath(currentPath);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo crear la carpeta.');
    } finally {
      setCreating(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div role="dialog" aria-modal="true" aria-label={title} className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 font-mono">
      <div className="w-full max-w-2xl bg-canvas border border-line-muted rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[85dvh] min-w-0">
        <header className="bg-canvas-deep border-b border-line-muted px-4 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <FolderOpen className="w-4 h-4 text-cyber-red shrink-0" />
            <h2 className="font-tech text-sm sm:text-base font-bold uppercase tracking-wider text-white truncate">{title}</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Cerrar explorador" className="p-1 min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded text-gray-400 hover:text-white hover:bg-white/5 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </header>

        {roots.length > 1 && (
          <div className="bg-canvas-deep border-b border-line-muted px-4 py-2 flex flex-wrap items-center gap-1.5">
            {roots.map((r) => (
              <button key={r.path} type="button" onClick={() => void loadPath(r.path)} className={`px-2.5 py-1 rounded text-[11px] border cursor-pointer transition-colors ${r.path === activeRootPath ? 'bg-cyber-red/20 border-cyber-red text-white font-bold' : 'bg-canvas border-line-muted text-gray-300 hover:text-white hover:border-line-muted'}`}>
                {r.label}
              </button>
            ))}
          </div>
        )}

        <div className="p-3 sm:p-4 space-y-3 flex-1 overflow-hidden flex flex-col">
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" disabled={loading || !data?.parentPath} onClick={() => data?.parentPath && void loadPath(data.parentPath)} className="px-2.5 min-h-[44px] py-1.5 rounded-lg bg-canvas-deep hover:bg-surface-alt border border-line-muted text-xs text-gray-200 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed">
              <ArrowUp className="w-3.5 h-3.5 text-cyber-red" />
              <span>Subir un nivel</span>
            </button>
            <button type="button" disabled={loading || !currentPath} onClick={() => setShowNewFolder((prev) => !prev)} className="px-2.5 min-h-[44px] py-1.5 rounded-lg bg-canvas-deep hover:bg-surface-alt border border-line-muted text-xs text-gray-200 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40">
              <FolderPlus className="w-3.5 h-3.5 text-cyber-red" />
              <span>Nueva carpeta</span>
            </button>
            <button type="button" disabled={loading} onClick={() => void loadPath(currentPath || initialPath)} aria-label="Actualizar" className="ml-auto min-h-[44px] min-w-[44px] inline-flex items-center justify-center p-1.5 rounded-lg bg-canvas-deep hover:bg-surface-alt border border-line-muted text-gray-300 cursor-pointer disabled:opacity-40">
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-cyber-red' : ''}`} />
            </button>
          </div>

          <nav aria-label="Ruta actual" className="flex flex-wrap items-center gap-1 text-xs bg-canvas-deep border border-line-muted rounded-lg px-3 py-2">
            {breadcrumbs.length === 0 ? (
              <span className="text-gray-500">Cargando ruta…</span>
            ) : (
              breadcrumbs.map((crumb, idx) => (
                <React.Fragment key={crumb.path}>
                  {idx > 0 && crumb.label !== '/' && <ChevronRight className="w-3 h-3 text-gray-500 shrink-0" />}
                  <button
                    type="button"
                    onClick={() => void loadPath(crumb.path)}
                    className={`hover:underline cursor-pointer ${idx === breadcrumbs.length - 1 ? 'text-cyber-red font-bold' : 'text-gray-300 hover:text-white'}`}
                  >
                    {crumb.label}
                  </button>
                </React.Fragment>
              ))
            )}
          </nav>

          {showNewFolder && (
            <form onSubmit={handleCreateFolder} className="flex flex-wrap items-center gap-2 bg-canvas-deep border border-line-muted rounded-lg p-2">
              <input
                type="text"
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder="Nombre de la nueva carpeta..."
                autoFocus
                className="flex-1 min-w-[160px] min-h-[44px] bg-canvas border border-line-muted focus:border-cyber-red rounded px-2.5 py-1 text-[16px] md:text-xs text-gray-100 outline-none"
              />
              <button type="submit" disabled={creating || !newFolderName.trim()} className="min-h-[44px] px-3 py-1 rounded bg-cyber-red hover:bg-cyber-red-bright text-white text-xs font-bold cursor-pointer disabled:opacity-50">
                {creating ? 'Creando…' : 'Crear'}
              </button>
              <button type="button" onClick={() => { setShowNewFolder(false); setNewFolderName(''); }} className="min-h-[44px] px-2.5 py-1 rounded bg-canvas border border-line-muted text-xs text-gray-300 hover:text-white cursor-pointer">
                Cancelar
              </button>
            </form>
          )}

          {error && <div role="alert" className="text-xs text-red-300 bg-red-950/40 border border-red-500/40 rounded-lg px-3 py-2">{error}</div>}

          <div className="bg-canvas-deep border border-line-muted rounded-lg divide-y divide-line-muted overflow-y-auto flex-1 min-h-[220px]">
            {loading && !data ? (
              <div className="p-6 text-center text-xs text-gray-400">Cargando directorio…</div>
            ) : !data || data.entries.length === 0 ? (
              <div className="p-6 text-center text-xs text-gray-500">Carpeta vacía.</div>
            ) : (
              data.entries.map((entry) =>
                entry.isDirectory ? (
                  <button key={entry.path} type="button" onClick={() => void loadPath(entry.path)} className="w-full min-h-[44px] px-3 py-2 flex items-center gap-2 text-left text-xs text-gray-200 hover:text-white hover:bg-white/5 cursor-pointer">
                    <Folder className="w-4 h-4 text-cyber-red shrink-0" />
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
        </div>

        <footer className="bg-canvas-deep border-t border-line-muted px-4 py-3 flex items-center justify-between gap-3 min-w-0">
          <span className="text-[11px] text-gray-400 truncate min-w-0">{currentPath || '—'}</span>
          <div className="flex items-center gap-2 shrink-0">
            <button type="button" onClick={onClose} className="min-h-[44px] px-3 py-1.5 rounded-lg bg-canvas hover:bg-surface-alt border border-line-muted text-xs text-gray-300 cursor-pointer">
              {onSelectPath ? 'Cancelar' : 'Cerrar'}
            </button>
            {onSelectPath && (
              <button
                type="button"
                disabled={!currentPath || loading}
                onClick={() => { onSelectPath(currentPath); onClose(); }}
                className="min-h-[44px] px-3 py-1.5 rounded-lg bg-cyber-red hover:bg-cyber-red-bright text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                Seleccionar esta carpeta
              </button>
            )}
          </div>
        </footer>
      </div>
    </div>
  );
};

export default RelicFileExplorerModal;
