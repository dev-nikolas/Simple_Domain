import { useState } from 'react';
import { SkillItem, SkillPayload } from '../../services/skillsApi';

export interface SkillFormModalProps {
  initial?: SkillItem | null;
  availableModels: string[];
  onClose: () => void;
  onSave: (payload: SkillPayload, existingId?: string) => Promise<void>;
}

const toSlug = (text: string) =>
  text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 64);

export function useSkillForm({ initial, onClose, onSave }: Pick<SkillFormModalProps, 'initial' | 'onClose' | 'onSave'>) {
  const [name, setName] = useState(initial?.name ?? '');
  const [slug, setSlug] = useState(initial?.slug ?? '');
  const [slugTouched, setSlugTouched] = useState(Boolean(initial));
  const [description, setDescription] = useState(initial?.description ?? '');
  const [instructionsMd, setInstructionsMd] = useState(initial?.instructionsMd ?? '');
  const [allModels, setAllModels] = useState(!initial || initial.allowedModels.includes('*') || initial.allowedModels.length === 0);
  const [selectedModels, setSelectedModels] = useState<string[]>(initial && !initial.allowedModels.includes('*') ? initial.allowedModels : []);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const handleNameChange = (val: string) => {
    setName(val);
    if (!slugTouched) setSlug(toSlug(val));
  };

  const toggleModel = (modelId: string) => {
    setSelectedModels((prev) => (prev.includes(modelId) ? prev.filter((m) => m !== modelId) : [...prev, modelId]));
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
      await onSave({ name: cleanName, slug: cleanSlug, description: description.trim(), instructionsMd: instructionsMd.trim(), allowedModels, enabled: initial ? initial.enabled : true }, initial?.id);
      onClose();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : 'No se pudo guardar la skill.');
    } finally {
      setSaving(false);
    }
  };

  return {
    name, slug, description, instructionsMd, allModels, selectedModels, saving, err,
    setSlug, setSlugTouched, setDescription, setInstructionsMd, setAllModels,
    handleNameChange, toggleModel, handleSubmit,
  };
}
