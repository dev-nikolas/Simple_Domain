/**
 * Simple Domain — Gestión de Skills (/admin/skills y /user/skills)
 * Muestra skills por defecto (user_skill_overrides) y skills personalizadas del usuario.
 */

import React from 'react';
import { BookOpen, Plus, RefreshCw, Search, Shield } from 'lucide-react';
import { SkillItem } from '../services/skillsApi';
import { SkillCard } from './sections/SkillCard';
import { SkillFormModal } from './sections/SkillFormModal';
import { useSkillsView } from './sections/useSkillsView';

const SkillGrid: React.FC<{
  items: SkillItem[];
  emptyText: string;
  availableModels: string[];
  busyId: string | null;
  onToggleEnabled: (s: SkillItem) => void;
  onUpdateModels: (s: SkillItem, m: string[]) => void;
  onEdit?: (s: SkillItem) => void;
  onDelete?: (s: SkillItem) => void;
}> = ({ items, emptyText, availableModels, busyId, onToggleEnabled, onUpdateModels, onEdit, onDelete }) => (
  items.length === 0 ? (
    <div className="p-6 rounded-2xl bg-surface border border-dashed border-white/15 text-center text-xs text-gray-400">{emptyText}</div>
  ) : (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
      {items.map((s) => (
        <SkillCard key={s.id} skill={s} availableModels={availableModels} busy={busyId === s.id} onToggleEnabled={onToggleEnabled} onUpdateModels={onUpdateModels} onEdit={onEdit} onDelete={onDelete} />
      ))}
    </div>
  )
);

export const SkillsView: React.FC = () => {
  const vm = useSkillsView();

  return (
    <div className="flex-1 overflow-y-auto bg-canvas text-gray-200 px-4 sm:px-8 py-7 font-sans">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-white/10 pb-5">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <h1 className="text-xl sm:text-2xl font-semibold text-white tracking-tight">Skills</h1>
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-medium"><span className="font-mono">{vm.activeCount}</span> activas</span>
            </div>
            <p className="text-sm text-gray-400">Activa skills por defecto, crea tus propias instrucciones personalizadas y elige en qué modelos aplican.</p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button type="button" onClick={vm.loadAll} disabled={vm.isLoading} className="px-4 py-2 rounded-full bg-surface-elevated hover:bg-surface-hover border border-white/10 text-gray-200 hover:text-white text-xs font-medium transition-all duration-200 cursor-pointer flex items-center gap-1.5 disabled:opacity-50">
              <RefreshCw className={`w-3.5 h-3.5 ${vm.isLoading ? 'animate-spin' : ''}`} />
              <span>Actualizar</span>
            </button>
            <button type="button" onClick={() => vm.setModalSkill(null)} className="px-4 py-2 rounded-full bg-accent-muted hover:bg-accent text-white text-xs font-medium transition-all duration-200 cursor-pointer flex items-center gap-1.5">
              <Plus className="w-3.5 h-3.5" />
              <span>Nueva Skill</span>
            </button>
          </div>
        </div>

        <div className="relative sm:max-w-xs">
          <Search className="w-3.5 h-3.5 text-gray-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input type="text" value={vm.search} onChange={(e) => vm.setSearch(e.target.value)} placeholder="Buscar skill..." className="w-full pl-9 pr-4 py-2 rounded-full bg-surface border border-white/10 focus:border-accent-muted text-xs text-gray-200 placeholder-gray-500 outline-none transition-colors" />
        </div>

        {vm.error && (
          <div role="alert" className="px-4 py-3 rounded-2xl bg-accent-muted/15 border border-accent/40 text-xs text-danger-soft flex flex-wrap items-center justify-between gap-3">
            <span>{vm.error}</span>
            <button
              type="button"
              onClick={vm.loadAll}
              disabled={vm.isLoading}
              className="px-3 py-1.5 rounded-full bg-surface-elevated hover:bg-surface-hover border border-white/10 text-gray-200 font-medium transition-all duration-200 cursor-pointer disabled:opacity-50"
            >
              {vm.isLoading ? 'Reintentando...' : 'Reintentar'}
            </button>
          </div>
        )}

        {vm.isLoading ? (
          <div className="p-8 rounded-2xl bg-surface border border-white/10 text-center text-xs text-gray-400">Cargando skills…</div>
        ) : (
          <div className="space-y-6">
            <section className="space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-gray-300">
                <BookOpen className="w-4 h-4 text-accent-soft" />
                <span>Mis Skills <span className="font-mono text-gray-400">({vm.customSkills.length})</span></span>
              </div>
              <SkillGrid items={vm.customSkills} emptyText="Aún no has creado skills personalizadas. Usa «Nueva Skill» para crear una." availableModels={vm.availableModels} busyId={vm.busyId} onToggleEnabled={vm.handleToggleEnabled} onUpdateModels={vm.handleUpdateModels} onEdit={(sk) => vm.setModalSkill(sk)} onDelete={vm.handleDelete} />
            </section>

            <section className="space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-gray-300">
                <Shield className="w-4 h-4 text-accent-soft" />
                <span>Skills por Defecto <span className="font-mono text-gray-400">({vm.defaultSkills.length})</span></span>
              </div>
              <SkillGrid items={vm.defaultSkills} emptyText="No hay skills por defecto disponibles." availableModels={vm.availableModels} busyId={vm.busyId} onToggleEnabled={vm.handleToggleEnabled} onUpdateModels={vm.handleUpdateModels} />
            </section>
          </div>
        )}
      </div>

      {vm.modalSkill !== undefined && (
        <SkillFormModal initial={vm.modalSkill} availableModels={vm.availableModels} onClose={() => vm.setModalSkill(undefined)} onSave={vm.handleSaveModal} />
      )}
    </div>
  );
};
