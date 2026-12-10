import { useCallback, useEffect, useState } from 'react';
import { controlPlaneService } from '../../services/controlPlaneService';
import { SkillItem, SkillPayload, skillsApi } from '../../services/skillsApi';

export function useSkillsView() {
  const [skills, setSkills] = useState<SkillItem[]>([]);
  const [availableModels, setAvailableModels] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [modalSkill, setModalSkill] = useState<SkillItem | null | undefined>(undefined);

  const loadAll = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [skillsList, modelsRes] = await Promise.all([
        skillsApi.list(),
        controlPlaneService.getAvailableModels().catch(() => ({ enabledModels: [], recommended: [] })),
      ]);
      setSkills(skillsList);
      const merged = Array.from(new Set([...(modelsRes.enabledModels || []), ...(modelsRes.recommended || [])]));
      setAvailableModels(merged);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'No se pudieron cargar las skills desde /api/skills.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => { void loadAll(); }, [loadAll]);

  const handleToggleEnabled = async (skill: SkillItem) => {
    setBusyId(skill.id);
    try {
      const updated = await skillsApi.update(skill.id, { enabled: !skill.enabled });
      setSkills((prev) => prev.map((s) => (s.id === skill.id ? updated : s)));
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Error al actualizar estado de la skill.');
    } finally {
      setBusyId(null);
    }
  };

  const handleUpdateModels = async (skill: SkillItem, allowedModels: string[]) => {
    setBusyId(skill.id);
    try {
      const updated = await skillsApi.update(skill.id, { allowedModels });
      setSkills((prev) => prev.map((s) => (s.id === skill.id ? updated : s)));
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Error al actualizar modelos de la skill.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveModal = async (payload: SkillPayload, existingId?: string) => {
    if (existingId) {
      const updated = await skillsApi.update(existingId, payload);
      setSkills((prev) => prev.map((s) => (s.id === existingId ? updated : s)));
    } else {
      const created = await skillsApi.create(payload);
      setSkills((prev) => [created, ...prev]);
    }
  };

  const handleDelete = async (skill: SkillItem) => {
    setBusyId(skill.id);
    try {
      await skillsApi.remove(skill.id);
      setSkills((prev) => prev.filter((s) => s.id !== skill.id));
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Error al eliminar skill.');
    } finally {
      setBusyId(null);
    }
  };

  const q = search.trim().toLowerCase();
  const filtered = skills.filter((s) => !q || s.name.toLowerCase().includes(q) || s.slug.toLowerCase().includes(q) || s.description.toLowerCase().includes(q));
  const defaultSkills = filtered.filter((s) => s.isDefault);
  const customSkills = filtered.filter((s) => !s.isDefault);
  const activeCount = skills.filter((s) => s.enabled).length;

  return {
    skills, availableModels, isLoading, busyId, error, search, setSearch, modalSkill, setModalSkill,
    loadAll, handleToggleEnabled, handleUpdateModels, handleSaveModal, handleDelete,
    defaultSkills, customSkills, activeCount,
  };
}
