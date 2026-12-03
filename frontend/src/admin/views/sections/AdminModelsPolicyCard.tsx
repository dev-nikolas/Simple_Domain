import React, { useState } from 'react';
import { Plus, Save, Trash2 } from 'lucide-react';
import { ControlPlaneUser, ModelsPolicy } from '../../../services/controlPlaneService';
import { InstalledRelicModel } from '../../../types/models';

const toggleInList = (list: string[], id: string): string[] =>
  list.includes(id) ? list.filter((x) => x !== id) : [...list, id];

const PolicyModelColumn: React.FC<{
  label: string;
  installedModels: InstalledRelicModel[];
  installedIds: Set<string>;
  selectedIds: string[];
  accentBg: string;
  accentCheckbox: string;
  placeholder: string;
  onToggle: (id: string) => void;
  onAddCustom: (id: string) => void;
}> = ({
  label,
  installedModels,
  installedIds,
  selectedIds,
  accentBg,
  accentCheckbox,
  placeholder,
  onToggle,
  onAddCustom,
}) => {
  const [customVal, setCustomVal] = useState('');
  const handleAdd = () => {
    const val = customVal.trim();
    if (!val || selectedIds.includes(val)) return;
    onAddCustom(val);
    setCustomVal('');
  };

  return (
    <div className="space-y-3">
      <label className="block text-xs text-gray-400 uppercase">{label}</label>
      {installedModels.length > 0 && (
        <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
          {installedModels.map((m) => {
            const checked = selectedIds.includes(m.id);
            return (
              <label
                key={m.id}
                className={`flex items-center justify-between gap-2 px-3 py-2 rounded border text-xs cursor-pointer transition-colors ${
                  checked ? accentBg : 'bg-[#050508] border-[#232736] text-gray-300 hover:border-gray-500'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <input type="checkbox" checked={checked} onChange={() => onToggle(m.id)} className={accentCheckbox} />
                  <span className="truncate font-medium">{m.displayName}</span>
                </span>
                <span className="text-[10px] font-mono text-gray-500 truncate max-w-[140px]">{m.id}</span>
              </label>
            );
          })}
        </div>
      )}
      <div className="flex gap-2">
        <input
          type="text"
          value={customVal}
          onChange={(e) => setCustomVal(e.target.value)}
          placeholder={placeholder}
          className="flex-1 bg-[#050508] border border-[#232736] rounded px-3 py-1.5 text-xs text-white outline-none"
        />
        <button
          type="button"
          onClick={handleAdd}
          className="px-3 py-1.5 rounded border border-[#232736] hover:border-gray-500 text-xs text-gray-200 flex items-center gap-1"
        >
          <Plus className="w-3.5 h-3.5" /> Añadir
        </button>
      </div>
      <div className="space-y-1.5">
        {selectedIds
          .filter((m) => !installedIds.has(m))
          .map((m) => (
            <div key={m} className="flex items-center justify-between px-3 py-1.5 rounded bg-[#050508] border border-[#232736] text-xs">
              <span className="truncate">{m}</span>
              <button type="button" onClick={() => onToggle(m)} className="text-gray-500 hover:text-red-400">
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
      </div>
    </div>
  );
};

export const AdminModelsPolicySection: React.FC<{
  policy: ModelsPolicy;
  installedModels?: InstalledRelicModel[];
  users?: ControlPlaneUser[];
  isSavingPolicy: boolean;
  onChangePolicy: React.Dispatch<React.SetStateAction<ModelsPolicy>>;
  onSavePolicy: () => void;
}> = ({ policy, installedModels = [], users = [], isSavingPolicy, onChangePolicy, onSavePolicy }) => {
  const [selectedUserId, setSelectedUserId] = useState<string>('');
  const [newUserRecommendedModel, setNewUserRecommendedModel] = useState('');

  const installedIds = new Set(installedModels.map((m) => m.id));
  const effectiveUserId = selectedUserId || users[0]?.id || '';
  const userRecommendedList = effectiveUserId ? policy.recommendedByUser?.[effectiveUserId] ?? [] : [];

  const toggleEnabledModel = (id: string) =>
    onChangePolicy((prev) => ({ ...prev, enabledModels: toggleInList(prev.enabledModels, id) }));

  const toggleGlobalRecommended = (id: string) =>
    onChangePolicy((prev) => ({ ...prev, globalRecommended: toggleInList(prev.globalRecommended, id) }));

  const toggleUserRecommended = (userId: string, id: string) => {
    if (!userId) return;
    onChangePolicy((prev) => {
      const next = toggleInList(prev.recommendedByUser?.[userId] ?? [], id);
      const nextMap = { ...(prev.recommendedByUser ?? {}) };
      if (next.length === 0) delete nextMap[userId];
      else nextMap[userId] = next;
      return { ...prev, recommendedByUser: nextMap };
    });
  };

  const addUserRecommendedModel = () => {
    const val = newUserRecommendedModel.trim();
    if (!effectiveUserId || !val || userRecommendedList.includes(val)) return;
    toggleUserRecommended(effectiveUserId, val);
    setNewUserRecommendedModel('');
  };

  return (
    <div className="rounded-lg bg-[#0B0D14] border border-[#232736] p-5 space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="font-tech font-bold text-sm text-white uppercase tracking-wider">
          Política de Modelos Habilitados y Recomendados
        </h2>
        <button
          onClick={onSavePolicy}
          disabled={isSavingPolicy}
          className="px-4 py-1.5 rounded bg-cyber-red hover:bg-red-600 disabled:opacity-50 text-white text-xs font-tech uppercase tracking-wider flex items-center gap-1.5"
        >
          <Save className="w-3.5 h-3.5" />
          <span>{isSavingPolicy ? 'Guardando...' : 'Guardar Política'}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <PolicyModelColumn
          label="Modelos Habilitados (enabledModels)"
          installedModels={installedModels}
          installedIds={installedIds}
          selectedIds={policy.enabledModels}
          accentBg="bg-cyan-950/30 border-cyan-500/40 text-white"
          accentCheckbox="accent-cyan-400"
          placeholder="ID personalizado (ej: qwen2.5-1.5b-instruct)"
          onToggle={toggleEnabledModel}
          onAddCustom={(val) => onChangePolicy((prev) => ({ ...prev, enabledModels: [...prev.enabledModels, val] }))}
        />
        <PolicyModelColumn
          label="Recomendados Globales (globalRecommended)"
          installedModels={installedModels}
          installedIds={installedIds}
          selectedIds={policy.globalRecommended}
          accentBg="bg-emerald-950/30 border-emerald-500/40 text-white"
          accentCheckbox="accent-emerald-400"
          placeholder="ID personalizado (ej: Qwen/Qwen2.5-1.5B-Instruct)"
          onToggle={toggleGlobalRecommended}
          onAddCustom={(val) => onChangePolicy((prev) => ({ ...prev, globalRecommended: [...prev.globalRecommended, val] }))}
        />
      </div>

      <div className="pt-4 border-t border-[#232736] space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <label className="block text-xs text-gray-400 uppercase">Recomendados por Usuario (recommendedByUser)</label>
          <select
            value={effectiveUserId}
            onChange={(e) => setSelectedUserId(e.target.value)}
            disabled={users.length === 0}
            className="bg-[#050508] border border-[#232736] rounded px-3 py-1.5 text-xs text-gray-200 outline-none"
          >
            {users.length === 0 ? (
              <option value="">Sin usuarios disponibles</option>
            ) : (
              users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} ({u.email})
                </option>
              ))
            )}
          </select>
        </div>

        {effectiveUserId && (
          <div className="space-y-3">
            {installedModels.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {installedModels.map((m) => {
                  const checked = userRecommendedList.includes(m.id);
                  return (
                    <label
                      key={m.id}
                      className={`flex items-center justify-between gap-2 px-3 py-2 rounded border text-xs cursor-pointer transition-colors ${
                        checked
                          ? 'bg-amber-950/30 border-amber-500/40 text-white'
                          : 'bg-[#050508] border-[#232736] text-gray-300 hover:border-gray-500'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleUserRecommended(effectiveUserId, m.id)}
                          className="accent-amber-400"
                        />
                        <span className="truncate font-medium">{m.displayName}</span>
                      </span>
                      <span className="text-[10px] font-mono text-gray-500 truncate max-w-[120px]">{m.id}</span>
                    </label>
                  );
                })}
              </div>
            )}
            <div className="flex gap-2">
              <input
                type="text"
                value={newUserRecommendedModel}
                onChange={(e) => setNewUserRecommendedModel(e.target.value)}
                placeholder="Añadir modelo recomendado para este usuario..."
                className="flex-1 bg-[#050508] border border-[#232736] rounded px-3 py-1.5 text-xs text-white outline-none"
              />
              <button
                type="button"
                onClick={addUserRecommendedModel}
                className="px-3 py-1.5 rounded border border-[#232736] hover:border-gray-500 text-xs text-gray-200 flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> Añadir
              </button>
            </div>
            {userRecommendedList.filter((m) => !installedIds.has(m)).length > 0 && (
              <div className="space-y-1.5">
                {userRecommendedList
                  .filter((m) => !installedIds.has(m))
                  .map((m) => (
                    <div key={m} className="flex items-center justify-between px-3 py-1.5 rounded bg-[#050508] border border-[#232736] text-xs">
                      <span className="truncate">{m}</span>
                      <button
                        type="button"
                        onClick={() => toggleUserRecommended(effectiveUserId, m)}
                        className="text-gray-500 hover:text-red-400"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
