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
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 font-sans">
      <div className="w-full max-w-xl bg-surface border border-white/10 border-t-2 border-t-accent-muted rounded-2xl shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between">
          <h2 className="text-base font-semibold text-white">
            {initial ? `Editar Skill: ${initial.name}` : 'Nueva Skill Personalizada'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full text-gray-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto text-xs">
          {err && (
            <div className="px-3.5 py-2.5 rounded-xl bg-red-950/40 border border-red-500/30 text-red-200">{err}</div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <label className="block space-y-1.5">
              <span className="text-gray-400 font-medium">Nombre</span>
              <input
                type="text"
                value={name}
                onChange={(e) => handleNameChange(e.target.value)}
                placeholder="Ej. Analista Financiero"
                className="w-full px-3.5 py-2.5 rounded-xl bg-canvas border border-white/10 focus:border-accent-muted text-white outline-none transition-colors"
                required
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-gray-400 font-medium">Slug</span>
              <input
                type="text"
                value={slug}
                onChange={(e) => { setSlugTouched(true); setSlug(e.target.value); }}
                placeholder="analista-financiero"
                className="w-full px-3.5 py-2.5 rounded-xl bg-canvas border border-white/10 focus:border-accent-muted text-gray-200 font-mono outline-none transition-colors"
                required
              />
            </label>
          </div>

          <label className="block space-y-1.5">
            <span className="text-gray-400 font-medium">Descripción breve</span>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Cuándo y para qué debe activarse esta skill"
              className="w-full px-3.5 py-2.5 rounded-xl bg-canvas border border-white/10 focus:border-accent-muted text-gray-200 outline-none transition-colors"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-gray-400 font-medium">Instrucciones (Markdown)</span>
            <textarea
              rows={5}
              value={instructionsMd}
              onChange={(e) => setInstructionsMd(e.target.value)}
              placeholder="# Instrucciones&#10;Define el rol, reglas y formato de respuesta..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-canvas border border-white/10 focus:border-accent-muted text-gray-200 font-mono outline-none resize-y transition-colors"
            />
          </label>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-gray-400 font-medium">Modelos permitidos</span>
              <label className="inline-flex items-center gap-2 cursor-pointer text-gray-300">
                <input
                  type="checkbox"
                  checked={allModels}
                  onChange={(e) => setAllModels(e.target.checked)}
                  className="accent-accent-muted"
                />
                <span>Todos los modelos disponibles (*)</span>
              </label>
            </div>
            {!allModels && (
              <div className="flex flex-wrap gap-1.5 p-3 rounded-xl bg-canvas border border-white/10">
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
                        className={`px-3 py-1 rounded-full border font-mono text-[11px] cursor-pointer transition-all duration-200 ${
                          active
                            ? 'bg-accent-muted/25 border-accent-muted text-white'
                            : 'bg-surface border-white/10 text-gray-400 hover:text-white'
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

          <div className="flex justify-end gap-2.5 pt-3 border-t border-white/10">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-full bg-surface-elevated hover:bg-surface-hover border border-white/10 text-gray-300 hover:text-white font-medium transition-all duration-200 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-accent-muted hover:bg-accent text-white font-medium transition-all duration-200 cursor-pointer disabled:opacity-50"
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
