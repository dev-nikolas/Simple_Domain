/**
 * Simple Domain — Estado/acciones del editor de configuración por modelo (lista instalada).
 */

import { useEffect, useState } from 'react';
import { ModelSettings } from '../types/models';
import { fetchCartridges, fetchModelSettings, updateModelSettings } from '../services/modelsApi';

const emptyDraft = (slug: string): ModelSettings => ({
  slug,
  systemPrompt: '',
  enableRelicAgent: false,
  temperature: 0.3,
  maxTokens: 512,
  autoWarmup: false,
  useCustomSettings: true,
  cartridges: [],
  allowedPaths: [],
});

export function useModelSettingsEditor() {
  const [openSlug, setOpenSlug] = useState<string | null>(null);
  const [menuSlug, setMenuSlug] = useState<string | null>(null);
  const [draftSettings, setDraftSettings] = useState<ModelSettings | null>(null);
  const [availableCartridges, setAvailableCartridges] = useState<
    Array<{ id: string; name: string; chunkCount: number }>
  >([]);
  const [savingSettings, setSavingSettings] = useState(false);

  useEffect(() => {
    if (!menuSlug) return;
    const close = () => setMenuSlug(null);
    window.addEventListener('click', close);
    return () => window.removeEventListener('click', close);
  }, [menuSlug]);

  const openCustomEditor = async (slug: string) => {
    setMenuSlug(null);
    if (openSlug === slug) {
      setOpenSlug(null);
      setDraftSettings(null);
      return;
    }
    setOpenSlug(slug);
    fetchCartridges().then(setAvailableCartridges).catch(() => setAvailableCartridges([]));
    try {
      const s = await fetchModelSettings(slug);
      setDraftSettings({ ...s, useCustomSettings: true });
    } catch {
      setDraftSettings(emptyDraft(slug));
    }
  };

  const resetToGlobal = async (slug: string) => {
    setMenuSlug(null);
    try {
      await updateModelSettings(slug, { useCustomSettings: false });
      if (openSlug === slug) {
        setOpenSlug(null);
        setDraftSettings(null);
      }
    } catch {
      // Ignora si falla red
    }
  };

  const handleAutoSavePaths = async (nextPaths: string[]) => {
    if (!draftSettings) return;
    setDraftSettings({ ...draftSettings, allowedPaths: nextPaths, useCustomSettings: true });
    try {
      const saved = await updateModelSettings(draftSettings.slug, { allowedPaths: nextPaths, useCustomSettings: true });
      setDraftSettings(saved);
    } catch {
      // Mantiene estado local si falla red
    }
  };

  const handleSaveSettings = async () => {
    if (!draftSettings) return;
    setSavingSettings(true);
    try {
      const saved = await updateModelSettings(draftSettings.slug, { ...draftSettings, useCustomSettings: true });
      setDraftSettings(saved);
      setOpenSlug(null);
    } finally {
      setSavingSettings(false);
    }
  };

  return {
    openSlug,
    menuSlug,
    setMenuSlug,
    draftSettings,
    setDraftSettings,
    availableCartridges,
    savingSettings,
    openCustomEditor,
    resetToGlobal,
    handleAutoSavePaths,
    handleSaveSettings,
  };
}
