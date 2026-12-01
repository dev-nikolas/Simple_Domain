/**
 * Simple Domain — Editor Colapsable de Configuración por Modelo .relic
 */

import React, { useState } from 'react';
import { FolderOpen, FolderPlus, Save, Trash2 } from 'lucide-react';
import { ModelSettings } from '../../../types/models';
import { buildApiUrl } from '../../../config/endpoints';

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
  const [pickingFolder, setPickingFolder] = useState(false);
  const [pickError, setPickError] = useState<string | null>(null);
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
    setPickError(null);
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

  const handlePickNativeFolder = async () => {
    setPickingFolder(true);
    setPickError(null);
    try {
      const res = await fetch(buildApiUrl('/v1/system/pick-folder'), { method: 'POST' });
      if (!res.ok) {
        setPickError(`Error ${res.status} al abrir selector (reinicia el gateway para activar /v1/system/pick-folder).`);
        return;
      }
      const data = await res.json();
      if (data?.path) {
        handleAddFolder(data.path);
      }
    } catch {
      setPickError('No se pudo conectar con el gateway para abrir el selector.');
    } finally {
      setPickingFolder(false);
    }
  };

  return (
  <div className="mt-2 p-3.5 rounded-xl bg-[#0e111b] border border-[#2b3148] space-y-3 text-xs font-mono">
    <div className="space-y-1">
      <label className="block text-[11px] text-gray-400">
        Rol / System Prompt (vacío = asistente técnico neutral)
      </label>
      <textarea
        rows={2}
        value={draftSettings.systemPrompt}
        onChange={(e) => setDraftSettings({ ...draftSettings, systemPrompt: e.target.value })}
        placeholder="Ej: Eres un asistente técnico claro y directo..."
        className="w-full bg-[#070910] border border-[#262c42] rounded-lg p-2 text-xs text-gray-200 focus:outline-none focus:border-cyber-red"
      />
    </div>
    <div className="flex flex-wrap items-center gap-4">
      <label className="inline-flex items-center gap-1.5 text-gray-300">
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
          className="w-16 bg-[#070910] border border-[#262c42] rounded px-1.5 py-1 text-gray-200"
        />
      </label>
      <label className="inline-flex items-center gap-1.5 text-gray-300">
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
          className="w-20 bg-[#070910] border border-[#262c42] rounded px-1.5 py-1 text-gray-200"
        />
      </label>
      <label className="inline-flex items-center gap-1.5 text-gray-300 cursor-pointer">
        <input
          type="checkbox"
          checked={draftSettings.enableRelicAgent}
          onChange={(e) =>
            setDraftSettings({ ...draftSettings, enableRelicAgent: e.target.checked })
          }
          className="accent-red-600"
        />
        <span>Activar identidad de agente RELIC</span>
      </label>
      <button
        type="button"
        disabled={savingSettings}
        onClick={onSave}
        className="ml-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyber-red hover:bg-cyber-red-bright text-white font-bold cursor-pointer"
      >
        <Save className="w-3.5 h-3.5" />
        <span>{savingSettings ? 'Guardando...' : 'Guardar'}</span>
      </button>
    </div>
    <div className="pt-2 border-t border-[#1e2336] space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="block text-[11px] text-gray-300 font-bold">
          Carpetas donde actúa el modelo
        </span>
        <span className="text-[10px] text-emerald-400">
          {pathsSavedBadge ? 'Guardado automáticamente ✓' : 'Se guarda al instante · puedes agregar varias'}
        </span>
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={pickingFolder}
          onClick={handlePickNativeFolder}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyber-red/20 hover:bg-cyber-red/30 border border-cyber-red/60 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
        >
          <FolderOpen className="w-3.5 h-3.5 text-cyber-red" />
          <span>{pickingFolder ? 'Abriendo selector...' : 'Seleccionar carpeta…'}</span>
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
          className="flex-1 min-w-[200px] bg-[#070910] border border-[#262c42] rounded-lg px-2.5 py-1.5 text-xs text-gray-200 focus:outline-none focus:border-cyber-red"
        />
        <button
          type="button"
          onClick={() => handleAddFolder()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#161a2b] hover:bg-[#1e243a] border border-[#2b3148] text-gray-200 text-xs cursor-pointer"
        >
          <FolderPlus className="w-3.5 h-3.5 text-cyber-red" />
          <span>Agregar</span>
        </button>
      </div>
      {pickError && (
        <p role="alert" className="text-[11px] text-red-400">
          {pickError}
        </p>
      )}
      {allowedPaths.length > 0 && (
        <ul className="space-y-1">
          {allowedPaths.map((folder) => (
            <li
              key={folder}
              className="flex items-center justify-between gap-2 px-2.5 py-1 rounded bg-[#070910] border border-[#1d2233] text-gray-300"
            >
              <span className="truncate">{folder}</span>
              <button
                type="button"
                onClick={() => handleRemoveFolder(folder)}
                className="text-gray-500 hover:text-red-400 cursor-pointer shrink-0"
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
      <div className="pt-2 border-t border-[#1e2336] space-y-1.5">
        <span className="block text-[11px] text-gray-400">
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
                  className="accent-red-600"
                />
                <span>
                  {c.name} ({c.chunkCount} fragmentos)
                </span>
              </label>
            );
          })}
        </div>
      </div>
    )}
  </div>
  );
};
