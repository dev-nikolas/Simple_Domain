import React, { useState } from 'react';
import { Loader2, X } from 'lucide-react';
import { SkillItem, SkillPayload } from '../../services/skillsApi';

interface SkillFormModalProps {
  initial?: SkillItem | null;
  availableModels: string[];
  onClose: () => void;
  onSave: (payload: SkillPayload, existingId?: string) => Promise<void>;
}

const toSlug = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);

export const SkillFormModal: React.FC<SkillFormModalProps> = ({
  initial,
  availableModels,
  onClose,
  onSave,
}) => {
  const [name, setName] = useState(initial?.name ?? '');
  const [slug, setSlug] = useState(initial?.slug ?? '');
  const [slugTouched, setSlugTouched] = useState(Boolean(initial));
  const [description, setDescription] = useState(initial?.description ?? '');
  const [instructionsMd, setInstructionsMd] = useState(initial?.instructionsMd ?? '');
  const [allModels, setAllModels] = useState(
    !initial || initial.allowedModels.includes('*') || initial.allowedModels.length === 0
  );
  const [selectedModels, setSelectedModels] = useState<string[]>(
    initial && !initial.allowedModels.includes('*') ? initial.allowedModels : []
  );
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const handleNameChange = (val: string) => {
    setName(val);
    if (!slugTouched) setSlug(toSlug(val));
  };

  const toggleModel = (modelId: string) => {
    setSelectedModels((prev) =>
      prev.includes(modelId) ? prev.filter((m) => m !== modelId) : [...prev, modelId]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    const cleanSlug = toSlug(slug || cleanName);
    if (!cleanName || !cleanSlug) {
      setErr('Nombre y slug son obligatorios.');
      return;
    }
    const allowedModels = allModels || selectedModels.length === 0 ? ['*'] : selectedModels;
    setSaving(true);
    setErr(null);
    try {
      await onSave(
        {
          name: cleanName,
          slug: cleanSlug,
          description: description.trim(),
          instructionsMd: instructionsMd.trim(),
          allowedModels,
          enabled: initial ? initial.enabled : true,
        },
        initial?.id
      );
      onClose();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : 'No se pudo guardar la skill.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-xl bg-[#0b0d14] border border-[#232736] border-t-2 border-t-cyber-red rounded-xl shadow-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#1b1f2e] flex items-center justify-between">
          <h2 className="text-sm font-bold text-white">
            {initial ? `Editar Skill: ${initial.name}` : 'Nueva Skill Personalizada'}
          </h2>
          <button type="button" onClick={onClose} className="p-1 text-gray-400 hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 max-h-[80vh] overflow-y-auto text-xs">
          {err && (
            <div className="px-3 py-2 rounded-lg bg-red-950/40 border border-red-500/40 text-red-200">{err}</div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-gray-400">Nombre</span>
              <input
                type="text"
                value={name}
                onChange={(e) => handleNameChange(e.target.value)}
                placeholder="Ej. Analista Financiero"
                className="w-full px-3 py-2 rounded-lg bg-[#050508] border border-[#232736] focus:border-cyber-red text-white outline-none"
                required
              />
            </label>
            <label className="block space-y-1">
              <span className="text-gray-400">Slug</span>
              <input
                type="text"
                value={slug}
                onChange={(e) => { setSlugTouched(true); setSlug(e.target.value); }}
                placeholder="analista-financiero"
                className="w-full px-3 py-2 rounded-lg bg-[#050508] border border-[#232736] focus:border-cyber-red text-gray-200 font-mono outline-none"
                required
              />
            </label>
          </div>

          <label className="block space-y-1">
            <span className="text-gray-400">Descripción breve</span>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Cuándo y para qué debe activarse esta skill"
              className="w-full px-3 py-2 rounded-lg bg-[#050508] border border-[#232736] focus:border-cyber-red text-gray-200 outline-none"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-gray-400">Instrucciones (Markdown)</span>
            <textarea
              rows={5}
              value={instructionsMd}
              onChange={(e) => setInstructionsMd(e.target.value)}
              placeholder="# Instrucciones&#10;Define el rol, reglas y formato de respuesta..."
              className="w-full px-3 py-2 rounded-lg bg-[#050508] border border-[#232736] focus:border-cyber-red text-gray-200 font-mono outline-none resize-y"
            />
          </label>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-gray-400">Modelos permitidos</span>
              <label className="inline-flex items-center gap-2 cursor-pointer text-gray-300">
                <input
                  type="checkbox"
                  checked={allModels}
                  onChange={(e) => setAllModels(e.target.checked)}
                  className="accent-cyber-red"
                />
                <span>Todos los modelos disponibles (*)</span>
              </label>
            </div>
            {!allModels && (
              <div className="flex flex-wrap gap-1.5 p-2.5 rounded-lg bg-[#050508] border border-[#1d2130]">
                {availableModels.length === 0 ? (
                  <span className="text-gray-500">No hay modelos habilitados disponibles.</span>
                ) : (
                  availableModels.map((modelId) => {
                    const active = selectedModels.includes(modelId);
                    return (
                      <button
                        key={modelId}
                        type="button"
                        onClick={() => toggleModel(modelId)}
                        className={`px-2.5 py-1 rounded-md border font-mono text-[11px] cursor-pointer transition-colors ${
                          active
                            ? 'bg-cyber-red/20 border-cyber-red text-white'
                            : 'bg-[#0b0d14] border-[#232736] text-gray-400 hover:text-white'
                        }`}
                      >
                        {modelId}
                      </button>
                    );
                  })
                )}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-[#1b1f2e]">
            <button type="button" onClick={onClose} className="px-3.5 py-2 rounded-lg bg-[#121521] border border-[#232736] text-gray-300 hover:text-white cursor-pointer">
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-cyber-red hover:bg-cyber-red-bright text-white font-semibold cursor-pointer disabled:opacity-50"
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{initial ? 'Guardar cambios' : 'Crear Skill'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
