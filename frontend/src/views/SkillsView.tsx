/**
 * Simple Domain — Gestión de Skills (/admin/skills y /user/skills)
 * Muestra skills por defecto (user_skill_overrides) y skills personalizadas del usuario.
 */

import React, { useCallback, useEffect, useState } from 'react';
import { BookOpen, Plus, RefreshCw, Search, Shield } from 'lucide-react';
import { controlPlaneService } from '../services/controlPlaneService';
import { SkillItem, SkillPayload, skillsApi } from '../services/skillsApi';
import { SkillCard } from './sections/SkillCard';
import { SkillFormModal } from './sections/SkillFormModal';

export const SkillsView: React.FC = () => {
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

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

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
  const filtered = skills.filter(
    (s) => !q || s.name.toLowerCase().includes(q) || s.slug.toLowerCase().includes(q) || s.description.toLowerCase().includes(q)
  );
  const defaultSkills = filtered.filter((s) => s.isDefault);
  const customSkills = filtered.filter((s) => !s.isDefault);
  const activeCount = skills.filter((s) => s.enabled).length;

  return (
    <div className="flex-1 overflow-y-auto bg-canvas text-gray-200 px-4 sm:px-8 py-7 font-sans">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-white/10 pb-5">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <h1 className="text-xl sm:text-2xl font-semibold text-white tracking-tight">Skills</h1>
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-medium">
                <span className="font-mono">{activeCount}</span> activas
              </span>
            </div>
            <p className="text-sm text-gray-400">
              Activa skills por defecto, crea tus propias instrucciones personalizadas y elige en qué modelos aplican.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={loadAll}
              disabled={isLoading}
              className="px-4 py-2 rounded-full bg-surface-elevated hover:bg-surface-hover border border-white/10 text-gray-200 hover:text-white text-xs font-medium transition-all duration-200 cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              <span>Actualizar</span>
            </button>
            <button
              type="button"
              onClick={() => setModalSkill(null)}
              className="px-4 py-2 rounded-full bg-accent-muted hover:bg-accent text-white text-xs font-medium transition-all duration-200 cursor-pointer flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Nueva Skill</span>
            </button>
          </div>
        </div>

        <div className="relative sm:max-w-xs">
          <Search className="w-3.5 h-3.5 text-gray-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar skill..."
            className="w-full pl-9 pr-4 py-2 rounded-full bg-surface border border-white/10 focus:border-accent-muted text-xs text-gray-200 placeholder-gray-500 outline-none transition-colors"
          />
        </div>

        {error && (
          <div className="px-4 py-3 rounded-2xl bg-red-950/40 border border-red-500/30 text-xs text-red-200">{error}</div>
        )}

        {isLoading ? (
          <div className="p-8 rounded-2xl bg-surface border border-white/10 text-center text-xs text-gray-400">
            Cargando skills…
          </div>
        ) : (
          <div className="space-y-6">
            <section className="space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-gray-300">
                <BookOpen className="w-4 h-4 text-accent-soft" />
                <span>
                  Mis Skills <span className="font-mono text-gray-400">({customSkills.length})</span>
                </span>
              </div>
              {customSkills.length === 0 ? (
                <div className="p-6 rounded-2xl bg-surface border border-dashed border-white/15 text-center text-xs text-gray-400">
                  Aún no has creado skills personalizadas. Usa «Nueva Skill» para crear una.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {customSkills.map((s) => (
                    <SkillCard
                      key={s.id}
                      skill={s}
                      availableModels={availableModels}
                      busy={busyId === s.id}
                      onToggleEnabled={handleToggleEnabled}
                      onUpdateModels={handleUpdateModels}
                      onEdit={(sk) => setModalSkill(sk)}
                      onDelete={handleDelete}
                    />
                  ))}
                </div>
              )}
            </section>

            <section className="space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-gray-300">
                <Shield className="w-4 h-4 text-accent-soft" />
                <span>
                  Skills por Defecto <span className="font-mono text-gray-400">({defaultSkills.length})</span>
                </span>
              </div>
              {defaultSkills.length === 0 ? (
                <div className="p-6 rounded-2xl bg-surface border border-dashed border-white/15 text-center text-xs text-gray-400">
                  No hay skills por defecto disponibles.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {defaultSkills.map((s) => (
                    <SkillCard
                      key={s.id}
                      skill={s}
                      availableModels={availableModels}
                      busy={busyId === s.id}
                      onToggleEnabled={handleToggleEnabled}
                      onUpdateModels={handleUpdateModels}
                    />
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </div>

      {modalSkill !== undefined && (
        <SkillFormModal
          initial={modalSkill}
          availableModels={availableModels}
          onClose={() => setModalSkill(undefined)}
          onSave={handleSaveModal}
        />
      )}
    </div>
  );
};
