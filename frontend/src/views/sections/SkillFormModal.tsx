import React from 'react';
import { Loader2, X } from 'lucide-react';
import { SkillFormModalProps, useSkillForm } from './useSkillForm';

export const SkillFormModal: React.FC<SkillFormModalProps> = ({ initial, availableModels, onClose, onSave }) => {
  const vm = useSkillForm({ initial, onClose, onSave });

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 font-sans">
      <div className="w-full max-w-xl bg-surface border border-white/10 border-t-2 border-t-accent-muted rounded-2xl shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between">
          <h2 className="text-base font-semibold text-white">{initial ? `Editar Skill: ${initial.name}` : 'Nueva Skill Personalizada'}</h2>
          <button type="button" onClick={onClose} className="p-1.5 rounded-full text-gray-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={vm.handleSubmit} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto text-xs">
          {vm.err && <div className="px-3.5 py-2.5 rounded-xl bg-red-950/40 border border-red-500/30 text-red-200">{vm.err}</div>}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <label className="block space-y-1.5">
              <span className="text-gray-400 font-medium">Nombre</span>
              <input type="text" value={vm.name} onChange={(e) => vm.handleNameChange(e.target.value)} placeholder="Ej. Analista Financiero" className="w-full px-3.5 py-2.5 rounded-xl bg-canvas border border-white/10 focus:border-relic-accent text-white outline-none transition-colors" required />
            </label>
            <label className="block space-y-1.5">
              <span className="text-gray-400 font-medium">Slug</span>
              <input type="text" value={vm.slug} onChange={(e) => { vm.setSlugTouched(true); vm.setSlug(e.target.value); }} placeholder="analista-financiero" className="w-full px-3.5 py-2.5 rounded-xl bg-canvas border border-white/10 focus:border-relic-accent text-gray-200 font-mono outline-none transition-colors" required />
            </label>
          </div>

          <label className="block space-y-1.5">
            <span className="text-gray-400 font-medium">Descripción breve</span>
            <input type="text" value={vm.description} onChange={(e) => vm.setDescription(e.target.value)} placeholder="Cuándo y para qué debe activarse esta skill" className="w-full px-3.5 py-2.5 rounded-xl bg-canvas border border-white/10 focus:border-relic-accent text-gray-200 outline-none transition-colors" />
          </label>

          <label className="block space-y-1.5">
            <span className="text-gray-400 font-medium">Instrucciones (Markdown)</span>
            <textarea rows={5} value={vm.instructionsMd} onChange={(e) => vm.setInstructionsMd(e.target.value)} placeholder="# Instrucciones&#10;Define el rol, reglas y formato de respuesta..." className="w-full px-3.5 py-2.5 rounded-xl bg-canvas border border-white/10 focus:border-relic-accent text-gray-200 font-mono outline-none resize-y transition-colors" />
          </label>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-gray-400 font-medium">Modelos permitidos</span>
              <label className="inline-flex items-center gap-2 cursor-pointer text-gray-300">
                <input type="checkbox" checked={vm.allModels} onChange={(e) => vm.setAllModels(e.target.checked)} className="accent-accent-muted" />
                <span>Todos los modelos disponibles (*)</span>
              </label>
            </div>
            {!vm.allModels && (
              <div className="flex flex-wrap gap-1.5 p-3 rounded-xl bg-canvas border border-white/10">
                {availableModels.length === 0 ? <span className="text-gray-500">No hay modelos habilitados disponibles.</span> : availableModels.map((modelId) => {
                  const active = vm.selectedModels.includes(modelId);
                  return (
                    <button key={modelId} type="button" onClick={() => vm.toggleModel(modelId)} className={`px-3 py-1 rounded-full border font-mono text-xs cursor-pointer transition-all duration-200 ${active ? 'bg-relic-surface-2 border-relic-border text-white' : 'bg-surface border-white/10 text-gray-400 hover:text-white'}`}>
                      {modelId}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2.5 pt-3 border-t border-white/10">
            <button type="button" onClick={onClose} className="px-4 py-2 rounded-full bg-surface-elevated hover:bg-surface-hover border border-white/10 text-gray-300 hover:text-white font-medium transition-all duration-200 cursor-pointer">Cancelar</button>
            <button type="submit" disabled={vm.saving} className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-relic-accent hover:bg-relic-accent-hover text-relic-accent-fg font-medium transition-all duration-200 cursor-pointer disabled:opacity-50">
              {vm.saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{initial ? 'Guardar cambios' : 'Crear Skill'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
