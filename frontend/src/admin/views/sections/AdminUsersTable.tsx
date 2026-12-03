import React, { useState } from 'react';
import { CheckCircle2, Coins, KeyRound, Save, Trash2, UserPlus, X, XCircle } from 'lucide-react';
import { AdjustUserQuotaPayload, ControlPlaneUser, UserRole } from '../../../services/controlPlaneService';
import { AdminCreateUserCard } from './AdminCreateUserCard';
import { AdminAdjustQuotaCard } from './AdminAdjustQuotaCard';

export const AdminUsersTableSection: React.FC<{
  users: ControlPlaneUser[];
  currentUserId: string;
  onCreateUser: (payload: {
    name: string;
    email: string;
    password: string;
    role: UserRole;
    plan: string;
  }) => Promise<boolean>;
  onUpdateUser: (
    user: ControlPlaneUser,
    patch: { name?: string; email?: string; plan?: string; password?: string }
  ) => Promise<boolean>;
  onAdjustQuota: (user: ControlPlaneUser, payload: AdjustUserQuotaPayload) => Promise<boolean>;
  onRoleChange: (user: ControlPlaneUser, role: UserRole) => void;
  onToggleActive: (user: ControlPlaneUser) => void;
  onDeleteUser: (user: ControlPlaneUser) => void;
}> = ({ users, currentUserId, onCreateUser, onUpdateUser, onAdjustQuota, onRoleChange, onToggleActive, onDeleteUser }) => {
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [editingUser, setEditingUser] = useState<ControlPlaneUser | null>(null);
  const [editName, setEditName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editPlan, setEditPlan] = useState('free');
  const [editPassword, setEditPassword] = useState('');
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [quotaUser, setQuotaUser] = useState<ControlPlaneUser | null>(null);

  const openEdit = (user: ControlPlaneUser) => {
    setQuotaUser(null);
    setEditingUser(user);
    setEditName(user.name);
    setEditEmail(user.email);
    setEditPlan(user.plan || 'free');
    setEditPassword('');
  };

  const openQuota = (user: ControlPlaneUser) => {
    setEditingUser(null);
    setQuotaUser(user);
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    setIsSavingEdit(true);
    const patch: { name?: string; email?: string; plan?: string; password?: string } = {
      name: editName.trim(),
      email: editEmail.trim(),
      plan: editPlan,
    };
    if (editPassword.trim().length > 0) {
      patch.password = editPassword;
    }
    const ok = await onUpdateUser(editingUser, patch);
    setIsSavingEdit(false);
    if (ok) {
      setEditingUser(null);
      setEditPassword('');
    }
  };

  return (
    <div className="rounded-lg bg-[#0B0D14] border border-[#232736] overflow-hidden">
      <div className="px-5 py-3.5 border-b border-[#232736] flex items-center justify-between">
        <h2 className="font-tech font-bold text-sm text-white uppercase tracking-wider">
          Cuentas Registradas ({users.length})
        </h2>
        <button
          type="button"
          onClick={() => setShowCreateForm((v) => !v)}
          className="px-3 py-1.5 rounded border border-emerald-500/40 bg-emerald-950/30 hover:bg-emerald-950/60 text-emerald-300 text-xs flex items-center gap-1.5 transition-colors"
        >
          {showCreateForm ? <X className="w-3.5 h-3.5" /> : <UserPlus className="w-3.5 h-3.5" />}
          <span>{showCreateForm ? 'Cancelar' : 'Nuevo Usuario'}</span>
        </button>
      </div>

      {showCreateForm && (
        <AdminCreateUserCard onCreateUser={onCreateUser} onCreated={() => setShowCreateForm(false)} />
      )}

      {editingUser && (
        <form onSubmit={(e) => void handleEditSubmit(e)} className="p-4 border-b border-[#232736] bg-[#10131d] grid grid-cols-1 md:grid-cols-5 gap-3 items-end">
          <div>
            <label className="block text-[10px] uppercase text-amber-300 mb-1">Editar Nombre</label>
            <input
              type="text"
              required
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              className="w-full bg-[#050508] border border-[#232736] rounded px-2.5 py-1.5 text-xs text-white outline-none focus:border-amber-400/60"
            />
          </div>
          <div>
            <label className="block text-[10px] uppercase text-amber-300 mb-1">Editar Correo</label>
            <input
              type="email"
              required
              value={editEmail}
              onChange={(e) => setEditEmail(e.target.value)}
              className="w-full bg-[#050508] border border-[#232736] rounded px-2.5 py-1.5 text-xs text-white outline-none focus:border-amber-400/60"
            />
          </div>
          <div>
            <label className="block text-[10px] uppercase text-amber-300 mb-1">Plan</label>
            <select
              value={editPlan}
              onChange={(e) => setEditPlan(e.target.value)}
              className="w-full bg-[#050508] border border-[#232736] rounded px-2.5 py-1.5 text-xs text-gray-200 outline-none"
            >
              <option value="free">free</option>
              <option value="pro">pro</option>
              <option value="enterprise">enterprise</option>
              <option value="none">none</option>
            </select>
          </div>
          <div>
            <label className="block text-[10px] uppercase text-amber-300 mb-1">Nueva Contraseña (opcional)</label>
            <input
              type="password"
              minLength={6}
              value={editPassword}
              onChange={(e) => setEditPassword(e.target.value)}
              placeholder="Dejar vacío para no cambiar"
              className="w-full bg-[#050508] border border-[#232736] rounded px-2.5 py-1.5 text-xs text-white outline-none focus:border-amber-400/60"
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="submit"
              disabled={isSavingEdit}
              className="flex-1 px-3 py-1.5 rounded bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{isSavingEdit ? 'Guardando...' : 'Guardar'}</span>
            </button>
            <button
              type="button"
              onClick={() => setEditingUser(null)}
              className="px-2.5 py-1.5 rounded border border-[#232736] text-gray-400 hover:text-white text-xs"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </form>
      )}

      {quotaUser && (
        <AdminAdjustQuotaCard
          user={quotaUser}
          onAdjustQuota={onAdjustQuota}
          onClose={() => setQuotaUser(null)}
        />
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-[#050508] text-gray-400 uppercase text-[10px] border-b border-[#232736]">
            <tr>
              <th className="px-4 py-3">Nombre</th>
              <th className="px-4 py-3">Correo</th>
              <th className="px-4 py-3">Rol</th>
              <th className="px-4 py-3">Plan</th>
              <th className="px-4 py-3">Estado</th>
              <th className="px-4 py-3 text-right">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#232736]">
            {users.map((u) => (
              <tr key={u.id} className="hover:bg-white/[0.02]">
                <td className="px-4 py-3 text-white font-medium">{u.name}</td>
                <td className="px-4 py-3 text-gray-400">{u.email}</td>
                <td className="px-4 py-3">
                  <select
                    value={u.role}
                    onChange={(e) => onRoleChange(u, e.target.value as UserRole)}
                    disabled={u.id === currentUserId}
                    className="bg-[#050508] border border-[#232736] rounded px-2 py-1 text-xs text-gray-200 outline-none"
                  >
                    <option value="user">user</option>
                    <option value="analyst">analyst</option>
                    <option value="admin">admin</option>
                  </select>
                </td>
                <td className="px-4 py-3 text-gray-300 uppercase text-[11px]">{u.plan || 'free'}</td>
                <td className="px-4 py-3">
                  {u.activeAccount ? (
                    <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded bg-emerald-950/60 border border-emerald-500/30 text-emerald-300">
                      <CheckCircle2 className="w-3 h-3" /> Activa
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded bg-red-950/60 border border-red-500/30 text-red-300">
                      <XCircle className="w-3 h-3" /> Inactiva
                    </span>
                  )}
                </td>
                <td className="px-4 py-3 text-right space-x-2">
                  <button
                    type="button"
                    onClick={() => openQuota(u)}
                    className="px-2.5 py-1 rounded text-[11px] border border-cyan-500/40 text-cyan-300 hover:bg-cyan-950/40 inline-flex items-center gap-1 transition-colors"
                  >
                    <Coins className="w-3 h-3" />
                    <span>Ajustar tokens</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openEdit(u)}
                    className="px-2.5 py-1 rounded text-[11px] border border-amber-500/40 text-amber-300 hover:bg-amber-950/40 inline-flex items-center gap-1 transition-colors"
                  >
                    <KeyRound className="w-3 h-3" />
                    <span>Editar / Clave</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleActive(u)}
                    disabled={u.id === currentUserId}
                    className={`px-3 py-1 rounded text-[11px] border transition-colors disabled:opacity-40 ${
                      u.activeAccount
                        ? 'border-red-500/40 text-red-300 hover:bg-red-950/50'
                        : 'border-emerald-500/40 text-emerald-300 hover:bg-emerald-950/50'
                    }`}
                  >
                    {u.activeAccount ? 'Desactivar' : 'Activar'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm(`¿Eliminar al usuario ${u.email}? Esta acción no se puede deshacer.`)) {
                        onDeleteUser(u);
                      }
                    }}
                    disabled={u.id === currentUserId}
                    className="px-2.5 py-1 rounded text-[11px] border border-red-600/50 text-red-400 hover:bg-red-950/60 inline-flex items-center gap-1 transition-colors disabled:opacity-40"
                    title="Eliminar usuario"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Eliminar</span>
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
