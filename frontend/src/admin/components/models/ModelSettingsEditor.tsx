/**
 * Simple Domain — Editor Colapsable de Configuración por Modelo .relic
 */

import React from 'react';
import { Save } from 'lucide-react';
import { ModelSettings } from '../../../types/models';

interface ModelSettingsEditorProps {
  draftSettings: ModelSettings;
  setDraftSettings: React.Dispatch<React.SetStateAction<ModelSettings | null>>;
  availableCartridges: Array<{ id: string; name: string; chunkCount: number }>;
  savingSettings: boolean;
  onSave: () => void;
}

export const ModelSettingsEditor: React.FC<ModelSettingsEditorProps> = ({
  draftSettings,
  setDraftSettings,
  availableCartridges,
  savingSettings,
  onSave,
}) => (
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
