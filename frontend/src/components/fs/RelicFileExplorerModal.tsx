/**
 * Simple Domain — Modal Explorador de Archivos RELIC
 * Reemplaza el selector nativo (zenity) para navegar rutas permitidas y crear carpetas.
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowUp, FolderOpen, FolderPlus, RefreshCw, X } from 'lucide-react';
import { browseFs, createFsFolder, FsBrowseResponse } from '../../services/fsApi';
import { BreadcrumbsNav, FileExplorerEntries } from './RelicFileExplorerParts';
import { buildBreadcrumbs, normalizeRoot } from './relicFileExplorerUtils';
import { useFocusTrap } from '../../hooks/useFocusTrap';

function validateFolderName(raw: string): string | null {
  const cleaned = raw.trim();
  if (!cleaned) return 'Ingresa un nombre para la carpeta.';
  if (cleaned.length > 120) return 'El nombre es demasiado largo (máx. 120 caracteres).';
  if (cleaned === '.' || cleaned === '..' || cleaned.includes('..') || /[\\/:*?"<>|]/.test(cleaned)) {
    return 'El nombre contiene caracteres no permitidos (/, \\, .., :, *, ?, ", <, >, |).';
  }
  return null;
}

export interface RelicFileExplorerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectPath?: (selectedPath: string) => void;
  initialPath?: string;
  title?: string;
}

export const RelicFileExplorerModal: React.FC<RelicFileExplorerModalProps> = ({
  isOpen, onClose, onSelectPath, initialPath, title = 'Explorador de Archivos RELIC',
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
    try { setData(await browseFs(targetPath)); }
    catch (err) { setError(err instanceof Error ? err.message : 'No se pudo listar el directorio.'); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    window.dispatchEvent(new CustomEvent('relic:modal-open'));
    return () => { window.dispatchEvent(new CustomEvent('relic:modal-close')); };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    setShowNewFolder(false);
    setNewFolderName('');
    void loadPath(initialPath);
  }, [isOpen, initialPath, loadPath]);

  const dialogRef = useFocusTrap<HTMLDivElement>({ active: isOpen, onEscape: onClose });

  const roots = useMemo(() => (data?.roots ?? []).map(normalizeRoot), [data?.roots]);
  const currentPath = data?.currentPath ?? '';
  const breadcrumbs = useMemo(() => buildBreadcrumbs(currentPath), [currentPath]);
  const activeRootPath = useMemo(() => {
    const matches = roots.filter((r) => currentPath === r.path || currentPath.startsWith(`${r.path.replace(/\/+$/, '')}/`));
    return matches.sort((a, b) => b.path.length - a.path.length)[0]?.path ?? '';
  }, [roots, currentPath]);

  const handleCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    const validationErr = validateFolderName(newFolderName);
    if (validationErr) {
      setError(validationErr);
      return;
    }
    const cleaned = newFolderName.trim();
    if (!currentPath) return;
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
    <div ref={dialogRef} tabIndex={-1} data-testid="file-explorer-modal" role="dialog" aria-modal="true" aria-label={title} className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 font-sans outline-none">
      <div className="w-full max-w-2xl bg-relic-surface-1 border border-relic-border rounded-card shadow-2xl overflow-hidden flex flex-col max-h-[85dvh] min-w-0">
        <header className="bg-relic-bg border-b border-relic-border px-4 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <FolderOpen className="w-4 h-4 text-relic-accent shrink-0" />
            <h2 className="font-sans text-sm sm:text-base font-semibold text-relic-text truncate">{title}</h2>
          </div>
          <button type="button" data-testid="file-explorer-close" onClick={onClose} aria-label="Cerrar explorador" title="Cerrar explorador" className="p-1 min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-control text-relic-muted hover:text-relic-text hover:bg-relic-surface-hover cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relic-accent">
            <X className="w-4 h-4" />
          </button>
        </header>

        {roots.length > 1 && (
          <div className="bg-canvas-deep border-b border-line-muted px-4 py-2 flex flex-wrap items-center gap-1.5">
            {roots.map((r) => (
              <button key={r.path} type="button" onClick={() => void loadPath(r.path)} aria-label={`Ir a raíz ${r.label}`} className={`px-2.5 py-1 rounded text-xs border cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relic-accent focus-visible:ring-offset-2 focus-visible:ring-offset-canvas ${r.path === activeRootPath ? 'bg-relic-accent-subtle border-relic-accent text-white font-bold' : 'bg-canvas border-line-muted text-gray-300 hover:text-white hover:border-line-muted'}`}>{r.label}</button>
            ))}
          </div>
        )}

        <div className="p-3 sm:p-4 space-y-3 flex-1 overflow-hidden flex flex-col">
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" disabled={loading || !data?.parentPath} onClick={() => data?.parentPath && void loadPath(data.parentPath)} aria-label="Subir un nivel" className="px-2.5 min-h-[44px] py-1.5 rounded-lg bg-canvas-deep hover:bg-surface-alt border border-line-muted text-xs text-gray-200 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relic-accent focus-visible:ring-offset-2 focus-visible:ring-offset-canvas">
              <ArrowUp className="w-3.5 h-3.5 text-relic-accent" />
              <span>Subir un nivel</span>
            </button>
            <button type="button" disabled={loading || !currentPath} onClick={() => setShowNewFolder((prev) => !prev)} aria-label="Nueva carpeta" aria-expanded={showNewFolder} className="px-2.5 min-h-[44px] py-1.5 rounded-lg bg-canvas-deep hover:bg-surface-alt border border-line-muted text-xs text-gray-200 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relic-accent focus-visible:ring-offset-2 focus-visible:ring-offset-canvas">
              <FolderPlus className="w-3.5 h-3.5 text-relic-accent" />
              <span>Nueva carpeta</span>
            </button>
            <button type="button" disabled={loading} onClick={() => void loadPath(currentPath || initialPath)} aria-label="Actualizar" title="Actualizar" className="ml-auto min-h-[44px] min-w-[44px] inline-flex items-center justify-center p-1.5 rounded-lg bg-canvas-deep hover:bg-surface-alt border border-line-muted text-gray-300 cursor-pointer disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relic-accent focus-visible:ring-offset-2 focus-visible:ring-offset-canvas">
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-relic-accent' : ''}`} />
            </button>
          </div>

          <BreadcrumbsNav breadcrumbs={breadcrumbs} onNavigate={(p) => void loadPath(p)} />

          {showNewFolder && (
            <form onSubmit={handleCreateFolder} className="flex flex-wrap items-center gap-2 bg-canvas-deep border border-line-muted rounded-lg p-2">
              <input type="text" value={newFolderName} onChange={(e) => setNewFolderName(e.target.value)} placeholder="Nombre de la nueva carpeta..." autoFocus aria-label="Nombre de la nueva carpeta" className="flex-1 min-w-[160px] min-h-[44px] bg-canvas border border-line-muted focus:border-relic-accent rounded px-2.5 py-1 text-[16px] md:text-xs text-gray-100 outline-none focus-visible:ring-2 focus-visible:ring-relic-accent" />
              <button type="submit" disabled={creating || !newFolderName.trim()} className="min-h-[44px] px-3 py-1 rounded bg-relic-accent hover:bg-relic-accent-hover text-relic-accent-fg text-xs font-bold cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relic-accent focus-visible:ring-offset-2 focus-visible:ring-offset-canvas">{creating ? 'Creando…' : 'Crear'}</button>
              <button type="button" onClick={() => { setShowNewFolder(false); setNewFolderName(''); }} className="min-h-[44px] px-2.5 py-1 rounded bg-canvas border border-line-muted text-xs text-gray-300 hover:text-white cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relic-accent focus-visible:ring-offset-2 focus-visible:ring-offset-canvas">Cancelar</button>
            </form>
          )}

          {error && <div role="alert" className="text-xs text-red-300 bg-red-950/40 border border-red-500/40 rounded-lg px-3 py-2">{error}</div>}

          <FileExplorerEntries loading={loading} hasData={Boolean(data)} entries={data?.entries ?? []} onOpenDir={(p) => void loadPath(p)} />
        </div>

        <footer className="bg-canvas-deep border-t border-line-muted px-4 py-3 flex items-center justify-between gap-3 min-w-0">
          <span className="text-xs text-gray-400 truncate min-w-0">{currentPath || '—'}</span>
          <div className="flex items-center gap-2 shrink-0">
            <button type="button" onClick={onClose} className="min-h-[44px] px-3 py-1.5 rounded-lg bg-canvas hover:bg-surface-alt border border-line-muted text-xs text-gray-300 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relic-accent focus-visible:ring-offset-2 focus-visible:ring-offset-canvas">{onSelectPath ? 'Cancelar' : 'Cerrar'}</button>
            {onSelectPath && <button type="button" disabled={!currentPath || loading} onClick={() => { onSelectPath(currentPath); onClose(); }} className="min-h-[44px] px-3 py-1.5 rounded-lg bg-relic-accent hover:bg-relic-accent-hover text-relic-accent-fg text-xs font-bold cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relic-accent focus-visible:ring-offset-2 focus-visible:ring-offset-canvas">Seleccionar esta carpeta</button>}
          </div>
        </footer>
      </div>
    </div>
  );
};

export default RelicFileExplorerModal;
