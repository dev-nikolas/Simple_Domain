/**
 * Simple Domain — Sección de carpetas permitidas para el editor de modelos.
 */

import React, { useState } from 'react';
import { FolderOpen, FolderPlus, Trash2 } from 'lucide-react';
import { RelicFileExplorerModal } from '../../../components/fs/RelicFileExplorerModal';

interface ModelSettingsPathsSectionProps {
  allowedPaths: string[];
  onCommitPaths: (nextPaths: string[]) => Promise<void> | void;
  autoSaveEnabled?: boolean;
}

export const ModelSettingsPathsSection: React.FC<ModelSettingsPathsSectionProps> = ({
  allowedPaths,
  onCommitPaths,
  autoSaveEnabled = false,
}) => {
  const [newFolderPath, setNewFolderPath] = useState('');
  const [isExplorerOpen, setIsExplorerOpen] = useState(false);
  const [pathsSavedBadge, setPathsSavedBadge] = useState(false);

  const commit = async (nextPaths: string[]) => {
    await onCommitPaths(nextPaths);
    if (autoSaveEnabled) {
      setPathsSavedBadge(true);
      setTimeout(() => setPathsSavedBadge(false), 2000);
    }
  };

  const handleAddFolder = (folderToAdd?: string) => {
    const cleaned = (folderToAdd ?? newFolderPath).trim();
    if (!cleaned) return;
    if (!allowedPaths.includes(cleaned)) {
      void commit([...allowedPaths, cleaned]);
    }
    if (!folderToAdd) setNewFolderPath('');
  };

  return (
    <>
      <div className="pt-3 border-t border-white/10 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="block text-xs text-gray-200 font-semibold">Carpetas donde actúa el modelo</span>
          <span className="text-xs text-emerald-400">
            {pathsSavedBadge ? 'Guardado automáticamente ✓' : 'Se guarda al instante · puedes agregar varias'}
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setIsExplorerOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-relic-accent hover:bg-relic-accent-hover text-relic-accent-fg text-xs font-medium transition-all duration-200 cursor-pointer"
          >
            <FolderOpen className="w-3.5 h-3.5" />
            <span>Seleccionar carpeta…</span>
          </button>
          <input
            type="text"
            value={newFolderPath}
            onChange={(e) => setNewFolderPath(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAddFolder();
              }
            }}
            placeholder="O escribe una ruta de ejemplo: C:\Proyectos\mi-carpeta"
            className="flex-1 min-w-[200px] bg-canvas border border-white/10 rounded-xl px-3 py-1.5 text-xs font-mono text-gray-200 focus:outline-none focus:border-relic-accent transition-colors"
          />
          <button
            type="button"
            onClick={() => handleAddFolder()}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-surface-elevated hover:bg-surface-hover border border-white/10 text-gray-200 text-xs font-medium transition-all duration-200 cursor-pointer"
          >
            <FolderPlus className="w-3.5 h-3.5 text-relic-muted" />
            <span>Agregar</span>
          </button>
        </div>
        {allowedPaths.length > 0 && (
          <ul className="space-y-1.5">
            {allowedPaths.map((folder) => (
              <li
                key={folder}
                className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-canvas border border-white/10 font-mono text-gray-300"
              >
                <span className="truncate">{folder}</span>
                <button
                  type="button"
                  onClick={() => void commit(allowedPaths.filter((p) => p !== folder))}
                  className="text-gray-500 hover:text-danger-soft cursor-pointer shrink-0 transition-colors"
                  title="Quitar carpeta"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <RelicFileExplorerModal
        isOpen={isExplorerOpen}
        onClose={() => setIsExplorerOpen(false)}
        onSelectPath={(selectedPath) => handleAddFolder(selectedPath)}
        title="Seleccionar carpeta para el modelo"
      />
    </>
  );
};
