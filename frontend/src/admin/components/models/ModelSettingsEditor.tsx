/**
 * Simple Domain — Editor Colapsable de Configuración por Modelo .relic
 */

import React from 'react';
import { Save } from 'lucide-react';
import { ModelSettings } from '../../../types/models';
import { ModelSettingsPathsSection } from './ModelSettingsPathsSection';
import { ModelSettingsCartridgesSection } from './ModelSettingsCartridgesSection';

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
  const allowedPaths = draftSettings.allowedPaths || [];

  const handleCommitPaths = async (nextPaths: string[]) => {
    if (onAutoSavePaths) {
      await onAutoSavePaths(nextPaths);
    } else {
      setDraftSettings({ ...draftSettings, allowedPaths: nextPaths });
    }
  };

  return (
    <div className="mt-2.5 p-4 rounded-2xl bg-surface-raised border border-white/10 space-y-3.5 text-xs font-sans">
      <div className="space-y-1.5">
        <label className="block text-xs font-medium text-gray-300">
          Rol / System Prompt (vacío = asistente técnico neutral)
        </label>
        <textarea
          rows={2}
          value={draftSettings.systemPrompt}
          onChange={(e) => setDraftSettings({ ...draftSettings, systemPrompt: e.target.value })}
          placeholder="Ej: Eres un asistente técnico claro y directo..."
          className="w-full bg-canvas border border-white/10 rounded-xl p-2.5 text-xs text-gray-200 focus:outline-none focus:border-relic-accent transition-colors"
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
            onChange={(e) => setDraftSettings({ ...draftSettings, temperature: Number(e.target.value) })}
            className="w-16 bg-canvas border border-white/10 focus:border-relic-accent rounded-xl px-2 py-1.5 font-mono text-gray-200 outline-none"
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
            onChange={(e) => setDraftSettings({ ...draftSettings, maxTokens: Number(e.target.value) })}
            className="w-20 bg-canvas border border-white/10 focus:border-relic-accent rounded-xl px-2 py-1.5 font-mono text-gray-200 outline-none"
          />
        </label>
        <label className="inline-flex items-center gap-1.5 text-gray-300 cursor-pointer">
          <input
            type="checkbox"
            checked={draftSettings.enableRelicAgent}
            onChange={(e) => setDraftSettings({ ...draftSettings, enableRelicAgent: e.target.checked })}
            className="accent-accent"
          />
          <span>Activar identidad de agente RELIC</span>
        </label>
        <button
          type="button"
          disabled={savingSettings}
          onClick={onSave}
          className="ml-auto inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-relic-accent hover:bg-relic-accent-hover text-relic-accent-fg font-medium transition-all duration-200 cursor-pointer"
        >
          <Save className="w-3.5 h-3.5" />
          <span>{savingSettings ? 'Guardando...' : 'Guardar'}</span>
        </button>
      </div>
      <ModelSettingsPathsSection
        allowedPaths={allowedPaths}
        onCommitPaths={handleCommitPaths}
        autoSaveEnabled={Boolean(onAutoSavePaths)}
      />
      <ModelSettingsCartridgesSection
        draftSettings={draftSettings}
        setDraftSettings={setDraftSettings}
        availableCartridges={availableCartridges}
      />
    </div>
  );
};
