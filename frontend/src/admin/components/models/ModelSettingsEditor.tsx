/**
 * Simple Domain — Editor Colapsable de Configuración por Modelo .relic
 */

import React, { useState } from 'react';
import { FolderOpen, FolderPlus, Save, Trash2 } from 'lucide-react';
import { ModelSettings } from '../../../types/models';
import { RelicFileExplorerModal } from '../../../components/fs/RelicFileExplorerModal';

interface ModelSettingsEditorProps {
  draftSettings: ModelSettings;
  setDraftSettings: React.Dispatch<React.SetStateAction<ModelSettings | null>>;
  availableCartridges: Array<{ id: string; name: string; chunkCount: number }>;
  savingSettings: boolean;
  onSave: () => void;
  onAutoSavePaths?: (nextPaths: string[]) => Promise<void>;
}

export const ModelSettingsEditor: React.FC<ModelSettingsEditorProps> = ({
  draftSettings,
  setDraftSettings,
  availableCartridges,
  savingSettings,
  onSave,
  onAutoSavePaths,
}) => {
  const [newFolderPath, setNewFolderPath] = useState('');
  const [isExplorerOpen, setIsExplorerOpen] = useState(false);
  const [pathsSavedBadge, setPathsSavedBadge] = useState(false);
  const allowedPaths = draftSettings.allowedPaths || [];

  const commitPaths = async (nextPaths: string[]) => {
    if (onAutoSavePaths) {
      await onAutoSavePaths(nextPaths);
      setPathsSavedBadge(true);
      setTimeout(() => setPathsSavedBadge(false), 2000);
    } else {
      setDraftSettings({ ...draftSettings, allowedPaths: nextPaths });
    }
  };

  const handleAddFolder = (folderToAdd?: string) => {
    const cleaned = (folderToAdd ?? newFolderPath).trim();
    if (!cleaned) return;
    if (!allowedPaths.includes(cleaned)) {
      void commitPaths([...allowedPaths, cleaned]);
    }
    if (!folderToAdd) setNewFolderPath('');
  };

  const handleRemoveFolder = (target: string) => {
    void commitPaths(allowedPaths.filter((p) => p !== target));
  };

  return (
  <>
  <div className="mt-2.5 p-4 rounded-2xl bg-[#171a22] border border-white/10 space-y-3.5 text-xs font-sans">
    <div className="space-y-1.5">
      <label className="block text-xs font-medium text-gray-300">
        Rol / System Prompt (vacío = asistente técnico neutral)
      </label>
      <textarea
        rows={2}
        value={draftSettings.systemPrompt}
        onChange={(e) => setDraftSettings({ ...draftSettings, systemPrompt: e.target.value })}
        placeholder="Ej: Eres un asistente técnico claro y directo..."
        className="w-full bg-[#0d0e11] border border-white/10 rounded-xl p-2.5 text-xs text-gray-200 focus:outline-none focus:border-[#b83244] transition-colors"
      />
    </div>
    <div className="flex flex-wrap items-center gap-4">
      <label className="inline-flex items-center gap-2 text-gray-300">
        <span>Temp:</span>
        <input
          type="number"
          step="0.1"
          min="0"
          max="2"
          value={draftSettings.temperature}
          onChange={(e) =>
            setDraftSettings({ ...draftSettings, temperature: Number(e.target.value) })
          }
          className="w-16 bg-[#0d0e11] border border-white/10 focus:border-[#b83244] rounded-xl px-2 py-1.5 font-mono text-gray-200 outline-none"
        />
      </label>
      <label className="inline-flex items-center gap-2 text-gray-300">
        <span>Max Tokens:</span>
        <input
          type="number"
          step="64"
          min="64"
          max="4096"
          value={draftSettings.maxTokens}
          onChange={(e) =>
            setDraftSettings({ ...draftSettings, maxTokens: Number(e.target.value) })
          }
          className="w-20 bg-[#0d0e11] border border-white/10 focus:border-[#b83244] rounded-xl px-2 py-1.5 font-mono text-gray-200 outline-none"
        />
      </label>
      <label className="inline-flex items-center gap-1.5 text-gray-300 cursor-pointer">
        <input
          type="checkbox"
          checked={draftSettings.enableRelicAgent}
          onChange={(e) =>
            setDraftSettings({ ...draftSettings, enableRelicAgent: e.target.checked })
          }
          className="accent-[#b83244]"
        />
        <span>Activar identidad de agente RELIC</span>
      </label>
      <button
        type="button"
        disabled={savingSettings}
        onClick={onSave}
        className="ml-auto inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[#9e2a3b] hover:bg-[#b83244] text-white font-medium transition-all duration-200 cursor-pointer"
      >
        <Save className="w-3.5 h-3.5" />
        <span>{savingSettings ? 'Guardando...' : 'Guardar'}</span>
      </button>
    </div>
    <div className="pt-3 border-t border-white/10 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="block text-xs text-gray-200 font-semibold">
          Carpetas donde actúa el modelo
        </span>
        <span className="text-[11px] text-emerald-400">
          {pathsSavedBadge ? 'Guardado automáticamente ✓' : 'Se guarda al instante · puedes agregar varias'}
        </span>
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setIsExplorerOpen(true)}
          className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[#9e2a3b] hover:bg-[#b83244] text-white text-xs font-medium transition-all duration-200 cursor-pointer"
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
          className="flex-1 min-w-[200px] bg-[#0d0e11] border border-white/10 rounded-xl px-3 py-1.5 text-xs font-mono text-gray-200 focus:outline-none focus:border-[#b83244] transition-colors"
        />
        <button
          type="button"
          onClick={() => handleAddFolder()}
          className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[#1a1d24] hover:bg-[#222630] border border-white/10 text-gray-200 text-xs font-medium transition-all duration-200 cursor-pointer"
        >
          <FolderPlus className="w-3.5 h-3.5 text-[#e05264]" />
          <span>Agregar</span>
        </button>
      </div>
      {allowedPaths.length > 0 && (
        <ul className="space-y-1.5">
          {allowedPaths.map((folder) => (
            <li
              key={folder}
              className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-[#0d0e11] border border-white/10 font-mono text-gray-300"
            >
              <span className="truncate">{folder}</span>
              <button
                type="button"
                onClick={() => handleRemoveFolder(folder)}
                className="text-gray-500 hover:text-[#f28b99] cursor-pointer shrink-0 transition-colors"
                title="Quitar carpeta"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
    {availableCartridges.length > 0 && (
      <div className="pt-3 border-t border-white/10 space-y-2">
        <span className="block text-xs text-gray-400">
          Cartuchos de Tema montados (presupuesto global Top-K):
        </span>
        <div className="flex flex-wrap gap-3">
          {availableCartridges.map((c) => {
            const mounted = (draftSettings.cartridges || []).includes(c.id);
            return (
              <label
                key={c.id}
                className="inline-flex items-center gap-1.5 text-gray-200 cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={mounted}
                  onChange={(e) => {
                    const prev = draftSettings.cartridges || [];
                    const next = e.target.checked
                      ? Array.from(new Set([...prev, c.id]))
                      : prev.filter((id) => id !== c.id);
                    setDraftSettings({ ...draftSettings, cartridges: next });
                  }}
                  className="accent-[#b83244]"
                />
                <span>
                  {c.name} (<span className="font-mono">{c.chunkCount}</span> fragmentos)
                </span>
              </label>
            );
          })}
        </div>
      </div>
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
