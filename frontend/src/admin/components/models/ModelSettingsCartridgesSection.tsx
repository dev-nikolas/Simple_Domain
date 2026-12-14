/**
 * Simple Domain — Sección de Cartuchos montados para el editor de modelos.
 */

import React from 'react';
import { ModelSettings } from '../../../types/models';

interface ModelSettingsCartridgesSectionProps {
  draftSettings: ModelSettings;
  setDraftSettings: React.Dispatch<React.SetStateAction<ModelSettings | null>>;
  availableCartridges: Array<{ id: string; name: string; chunkCount: number }>;
}

export const ModelSettingsCartridgesSection: React.FC<ModelSettingsCartridgesSectionProps> = ({
  draftSettings,
  setDraftSettings,
  availableCartridges,
}) => {
  if (availableCartridges.length === 0) return null;

  return (
    <div className="pt-3 border-t border-white/10 space-y-2">
      <span className="block text-xs text-gray-400">
        Cartuchos de Tema montados (presupuesto global Top-K):
      </span>
      <div className="flex flex-wrap gap-3">
        {availableCartridges.map((c) => {
          const mounted = (draftSettings.cartridges || []).includes(c.id);
          return (
            <label key={c.id} className="inline-flex items-center gap-1.5 text-gray-200 cursor-pointer">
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
                className="accent-accent"
              />
              <span>
                {c.name} (<span className="font-mono">{c.chunkCount}</span> fragmentos)
              </span>
            </label>
          );
        })}
      </div>
    </div>
  );
};
