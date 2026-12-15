/**
 * Simple Domain — Configuración General para Todos los Modelos Instalados
 * Aplica carpetas de trabajo, rol base y parámetros por defecto a todos los modelos.
 */

import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, FolderOpen, SlidersHorizontal } from 'lucide-react';
import { ModelSettings } from '../../../types/models';
import { fetchCartridges, fetchModelSettings, updateModelSettings } from '../../../services/modelsApi';
import { ModelSettingsEditor } from './ModelSettingsEditor';

interface GlobalModelsSettingsCardProps {
  autoOpen?: boolean;
}

const EMPTY_GLOBAL: ModelSettings = {
  slug: 'global',
  systemPrompt: '',
  enableRelicAgent: false,
  temperature: 0.3,
  maxTokens: 512,
  autoWarmup: false,
  cartridges: [],
  allowedPaths: [],
};

export const GlobalModelsSettingsCard: React.FC<GlobalModelsSettingsCardProps> = ({ autoOpen = false }) => {
  const [open, setOpen] = useState<boolean>(autoOpen);
  const [highlight, setHighlight] = useState<boolean>(autoOpen);
  const [settings, setSettings] = useState<ModelSettings>(EMPTY_GLOBAL);
  const [cartridges, setCartridges] = useState<Array<{ id: string; name: string; chunkCount: number }>>([]);
  const [saving, setSaving] = useState<boolean>(false);
  const cardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetchModelSettings('global').then(setSettings).catch(() => undefined);
    fetchCartridges().then(setCartridges).catch(() => setCartridges([]));
  }, []);

  useEffect(() => {
    if (!autoOpen) return;
    setOpen(true);
    setHighlight(true);
    cardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    const timer = setTimeout(() => setHighlight(false), 3000);
    return () => clearTimeout(timer);
  }, [autoOpen]);

  const handleAutoSavePaths = async (nextPaths: string[]) => {
    const next = { ...settings, allowedPaths: nextPaths };
    setSettings(next);
    try {
      const saved = await updateModelSettings('global', { allowedPaths: nextPaths });
      setSettings(saved);
    } catch {
      // Conserva estado local si falla red
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const saved = await updateModelSettings('global', settings);
      setSettings(saved);
      setOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const pathsCount = settings.allowedPaths?.length || 0;

  return (
    <div
      ref={cardRef}
      className={`rounded-2xl border transition-all duration-200 bg-surface ${
        highlight
          ? 'border-relic-border ring-2 ring-accent/30'
          : 'border-white/10 hover:border-white/20'
      }`}
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-left cursor-pointer hover:bg-surface-raised rounded-2xl transition-colors"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="p-2.5 rounded-xl bg-relic-surface-2 border border-relic-border shrink-0">
            <SlidersHorizontal className="w-4 h-4 text-relic-muted" />
          </div>
          <div className="min-w-0 font-sans">
            <div className="text-sm font-semibold text-white">Configuración general (todos los modelos)</div>
            <p className="text-xs text-gray-400">
              Carpetas de trabajo, rol base y parámetros compartidos por defecto.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {pathsCount > 0 ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs font-sans font-medium">
              <FolderOpen className="w-3.5 h-3.5" />
              {pathsCount} {pathsCount === 1 ? 'carpeta configurada' : 'carpetas configuradas'}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs font-sans font-medium">
              <FolderOpen className="w-3.5 h-3.5" />
              Sin carpeta configurada
            </span>
          )}
          <ChevronDown className={`w-4 h-4 text-gray-400 transition-transform ${open ? 'rotate-180' : ''}`} />
        </div>
      </button>

      {open && (
        <div className="px-4 pb-4">
          <ModelSettingsEditor
            draftSettings={settings}
            setDraftSettings={(next) =>
              setSettings((prev) => (typeof next === 'function' ? next(prev) ?? prev : next ?? prev))
            }
            availableCartridges={cartridges}
            savingSettings={saving}
            onSave={handleSave}
            onAutoSavePaths={handleAutoSavePaths}
          />
        </div>
      )}
    </div>
  );
};

export default GlobalModelsSettingsCard;
