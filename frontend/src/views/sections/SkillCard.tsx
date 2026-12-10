import React, { useState } from 'react';
import { Cpu, Edit3, Shield, Trash2 } from 'lucide-react';
import { SkillItem } from '../../services/skillsApi';

interface SkillCardProps {
  skill: SkillItem;
  availableModels: string[];
  busy: boolean;
  onToggleEnabled: (skill: SkillItem) => void;
  onUpdateModels: (skill: SkillItem, allowedModels: string[]) => void;
  onEdit?: (skill: SkillItem) => void;
  onDelete?: (skill: SkillItem) => void;
}

export const SkillCard: React.FC<SkillCardProps> = ({
  skill,
  availableModels,
  busy,
  onToggleEnabled,
  onUpdateModels,
  onEdit,
  onDelete,
}) => {
  const [editingModels, setEditingModels] = useState(false);
  const isWildcard = skill.allowedModels.includes('*') || skill.allowedModels.length === 0;

  const toggleModel = (modelId: string) => {
    const current = isWildcard ? [] : skill.allowedModels;
    const next = current.includes(modelId)
      ? current.filter((m) => m !== modelId)
      : [...current, modelId];
    onUpdateModels(skill, next.length > 0 ? next : ['*']);
  };

  return (
    <div className="p-5 rounded-2xl bg-surface border border-white/10 hover:border-white/20 transition-all duration-200 space-y-3.5 font-sans">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="text-sm font-semibold text-white">{skill.name}</h3>
            <span className="text-[11px] font-mono text-gray-500">{skill.slug}</span>
            {skill.isDefault ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-medium bg-sky-500/15 text-sky-300 border border-sky-500/30">
                <Shield className="w-2.5 h-2.5" />
                Por defecto
              </span>
            ) : (
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-medium bg-purple-500/15 text-purple-300 border border-purple-500/30">
                Personalizada
              </span>
            )}
          </div>
          <p className="text-xs text-gray-400 leading-relaxed">
            {skill.description || 'Sin descripción.'}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {!skill.isDefault && onEdit && (
            <button
              type="button"
              onClick={() => onEdit(skill)}
              title="Editar skill"
              className="p-2 rounded-full bg-surface-elevated hover:bg-surface-hover border border-white/10 text-gray-300 hover:text-white transition-all duration-200 cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" />
            </button>
          )}
          {!skill.isDefault && onDelete && (
            <button
              type="button"
              onClick={() => onDelete(skill)}
              disabled={busy}
              title="Eliminar skill"
              className="p-2 rounded-full bg-surface-elevated hover:bg-accent-muted/20 border border-white/10 hover:border-accent-muted/50 text-gray-400 hover:text-red-300 transition-all duration-200 cursor-pointer disabled:opacity-50"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            role="switch"
            aria-checked={skill.enabled}
            disabled={busy}
            onClick={() => onToggleEnabled(skill)}
            className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors cursor-pointer disabled:opacity-50 ${
              skill.enabled ? 'bg-emerald-500' : 'bg-white/15'
            }`}
            title={skill.enabled ? 'Desactivar skill' : 'Activar skill'}
          >
            <span
              className={`inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform ${
                skill.enabled ? 'translate-x-4.5' : 'translate-x-1'
              }`}
            />
          </button>
        </div>
      </div>

      <div className="pt-3 border-t border-white/10 flex flex-col gap-2.5">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-1.5 text-xs text-gray-400">
            <Cpu className="w-3.5 h-3.5 text-accent-soft" />
            <span>Modelos:</span>
            <span className="font-mono text-[11px] text-gray-200">
              {isWildcard ? 'Todos los disponibles (*)' : skill.allowedModels.join(', ')}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setEditingModels((v) => !v)}
            className="text-xs font-medium text-accent-soft hover:text-white transition-colors cursor-pointer"
          >
            {editingModels ? 'Listo' : 'Elegir modelos'}
          </button>
        </div>

        {editingModels && (
          <div className="flex flex-wrap gap-1.5 p-3 rounded-xl bg-canvas border border-white/10">
            <button
              type="button"
              disabled={busy}
              onClick={() => onUpdateModels(skill, ['*'])}
              className={`px-3 py-1 rounded-full text-[11px] font-mono border transition-all duration-200 cursor-pointer ${
                isWildcard
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                  : 'bg-surface border-white/10 text-gray-400 hover:text-white'
              }`}
            >
              * (Todos)
            </button>
            {availableModels.map((modelId) => {
              const active = !isWildcard && skill.allowedModels.includes(modelId);
              return (
                <button
                  key={modelId}
                  type="button"
                  disabled={busy}
                  onClick={() => toggleModel(modelId)}
                  className={`px-3 py-1 rounded-full text-[11px] font-mono border transition-all duration-200 cursor-pointer ${
                    active
                      ? 'bg-accent-muted/25 border-accent-muted text-white'
                      : 'bg-surface border-white/10 text-gray-400 hover:text-white'
                  }`}
                >
                  {modelId}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
