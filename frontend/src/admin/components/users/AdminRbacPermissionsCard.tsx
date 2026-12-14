import React, { useEffect, useState } from 'react';
import { Lock, Save, ShieldCheck } from 'lucide-react';
import type { ControlPlaneUser } from '../../../services/controlPlaneService';
import { getUserRbacPermissions, updateUserRbacPermissions } from '../../../services/rbacAndAuditApi';
import type { RbacRole, ToolPermissions } from '../../../types/rbacAndAudit';

interface AdminRbacPermissionsCardProps {
  users: ControlPlaneUser[];
  onUpdated?: () => void;
}

export const AdminRbacPermissionsCard: React.FC<AdminRbacPermissionsCardProps> = ({ users, onUpdated }) => {
  const [selectedUserId, setSelectedUserId] = useState('');
  const [role, setRole] = useState<RbacRole>('user');
  const [allowedModelsText, setAllowedModelsText] = useState('*');
  const [perms, setPerms] = useState<ToolPermissions>({ read: true, write: false, shell: false, network: false });
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedUserId && users.length > 0) {
      setSelectedUserId(users[0].id);
    }
  }, [users, selectedUserId]);

  useEffect(() => {
    if (!selectedUserId) return;
    setError(null);
    setMsg(null);
    getUserRbacPermissions(selectedUserId)
      .then((p) => {
        setRole(p.role);
        setAllowedModelsText((p.allowedModels || ['*']).join(', '));
        setPerms(p.toolPermissions);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Error cargando política RBAC'));
  }, [selectedUserId]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUserId) return;
    setSaving(true);
    setError(null);
    setMsg(null);
    try {
      const models = allowedModelsText.split(',').map((s) => s.trim()).filter(Boolean);
      await updateUserRbacPermissions(selectedUserId, {
        role,
        allowedModels: models.length > 0 ? models : ['*'],
        toolPermissions: perms,
      });
      setMsg('Política RBAC actualizada.');
      onUpdated?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error guardando RBAC');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="rounded-2xl bg-surface border border-white/10 p-5 space-y-4">
      <div className="flex items-center gap-2 border-b border-white/10 pb-3">
        <Lock className="w-4 h-4 text-accent-soft" />
        <div>
          <h2 className="text-sm font-semibold text-white">Matriz de Permisos RBAC Granular</h2>
          <p className="text-[11px] text-gray-400">Modelos permitidos y categorías de herramientas agénticas por usuario.</p>
        </div>
      </div>

      <form onSubmit={handleSave} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <select
            value={selectedUserId}
            onChange={(e) => setSelectedUserId(e.target.value)}
            className="rounded-xl bg-canvas border border-white/10 px-3.5 py-2 text-xs text-gray-100"
          >
            {users.map((u) => (
              <option key={u.id} value={u.id}>{u.email} ({u.role})</option>
            ))}
          </select>
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as RbacRole)}
            className="rounded-xl bg-canvas border border-white/10 px-3.5 py-2 text-xs text-gray-100"
          >
            <option value="user">user</option>
            <option value="operator">operator</option>
            <option value="admin">admin</option>
          </select>
          <input
            type="text"
            value={allowedModelsText}
            onChange={(e) => setAllowedModelsText(e.target.value)}
            placeholder="Modelos permitidos (* o separados por coma)"
            className="rounded-xl bg-canvas border border-white/10 px-3.5 py-2 text-xs font-mono text-gray-100"
          />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
          {(['read', 'write', 'shell', 'network'] as const).map((cat) => (
            <label key={cat} className="flex items-center gap-2 rounded-xl bg-canvas border border-white/10 px-3 py-2 cursor-pointer">
              <input
                type="checkbox"
                checked={perms[cat]}
                onChange={(e) => setPerms((prev) => ({ ...prev, [cat]: e.target.checked }))}
                className="accent-accent-muted"
              />
              <span className="font-mono text-gray-200">{cat}</span>
            </label>
          ))}
        </div>

        {error && <div className="text-xs text-red-300">{error}</div>}
        {msg && (
          <div className="text-xs text-emerald-300 flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>{msg}</span>
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving || !selectedUserId}
            className="px-4 py-2 rounded-full bg-accent-muted hover:bg-accent disabled:opacity-50 text-white text-xs font-medium flex items-center gap-1.5 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? 'Guardando…' : 'Guardar permisos RBAC'}</span>
          </button>
        </div>
      </form>
    </section>
  );
};
