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
    cloudAccess: boolean;
    tokenLimit: number | null;
  }) => Promise<boolean>;
  onUpdateUser: (
    user: ControlPlaneUser,
    patch: {
      name?: string;
      email?: string;
      cloudAccess?: boolean;
      tokenLimit?: number | null;
      password?: string;
    }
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
  const [editCloudAccess, setEditCloudAccess] = useState(false);
  const [editTokenLimit, setEditTokenLimit] = useState('');
  const [editPassword, setEditPassword] = useState('');
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [quotaUser, setQuotaUser] = useState<ControlPlaneUser | null>(null);

  const openEdit = (user: ControlPlaneUser) => {
    setQuotaUser(null);
    setEditingUser(user);
    setEditName(user.name);
    setEditEmail(user.email);
    setEditCloudAccess(Boolean(user.cloudAccess));
    setEditTokenLimit(user.tokenLimit != null ? String(user.tokenLimit) : '');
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
    const parsedLimit = editTokenLimit.trim() === '' ? null : Number(editTokenLimit);
    if (parsedLimit !== null && (!Number.isFinite(parsedLimit) || parsedLimit < 0)) {
      setEditPassword('');
      return;
    }
    const patch: {
      name?: string;
      email?: string;
      cloudAccess?: boolean;
      tokenLimit?: number | null;
      password?: string;
    } = {
      name: editName.trim(),
      email: editEmail.trim(),
      cloudAccess: editCloudAccess,
      tokenLimit: parsedLimit,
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
    <div className="rounded-2xl bg-surface border border-white/10 overflow-hidden transition-all duration-200">
      <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
        <h2 className="font-semibold text-sm text-white tracking-tight">
          Cuentas Registradas <span className="font-mono text-gray-400">({users.length})</span>
        </h2>
        <button
          type="button"
          onClick={() => setShowCreateForm((v) => !v)}
          className={`px-4 py-2 rounded-full text-xs font-medium flex items-center gap-1.5 transition-all duration-200 cursor-pointer ${
            showCreateForm
              ? 'bg-surface-elevated hover:bg-surface-hover border border-white/10 text-gray-200'
              : 'bg-accent-muted hover:bg-accent text-white'
          }`}
        >
          {showCreateForm ? <X className="w-3.5 h-3.5" /> : <UserPlus className="w-3.5 h-3.5" />}
          <span>{showCreateForm ? 'Cancelar' : 'Nuevo Usuario'}</span>
        </button>
      </div>

      {showCreateForm && (
        <AdminCreateUserCard onCreateUser={onCreateUser} onCreated={() => setShowCreateForm(false)} />
      )}

      {editingUser && (
        <form onSubmit={(e) => void handleEditSubmit(e)} className="p-4 border-b border-white/10 bg-surface-raised grid grid-cols-1 md:grid-cols-6 gap-3 items-end">
          <div>
            <label className="block text-[11px] font-medium text-gray-300 mb-1">Editar Nombre</label>
            <input
              type="text"
              required
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              className="w-full bg-canvas border border-white/10 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-accent transition-colors"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-gray-300 mb-1">Editar Correo</label>
            <input
              type="email"
              required
              value={editEmail}
              onChange={(e) => setEditEmail(e.target.value)}
              className="w-full bg-canvas border border-white/10 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-accent transition-colors"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-gray-300 mb-1">Acceso Cloud</label>
            <label className="flex items-center gap-2 px-3 py-2 rounded-xl bg-canvas border border-white/10 text-xs text-gray-200 cursor-pointer">
              <input
                type="checkbox"
                checked={editCloudAccess}
                onChange={(e) => setEditCloudAccess(e.target.checked)}
                className="accent-accent"
              />
              <span>Permitir proveedores cloud</span>
            </label>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-gray-300 mb-1">Límite de tokens (vacío = ilimitado)</label>
            <input
              type="number"
              min={0}
              value={editTokenLimit}
              onChange={(e) => setEditTokenLimit(e.target.value)}
              placeholder="Ilimitado"
              className="w-full bg-canvas border border-white/10 rounded-xl px-3 py-2 text-xs font-mono text-white outline-none focus:border-accent transition-colors"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-gray-300 mb-1">Nueva Contraseña (opcional)</label>
            <input
              type="password"
              minLength={6}
              value={editPassword}
              onChange={(e) => setEditPassword(e.target.value)}
              placeholder="Dejar vacío para no cambiar"
              className="w-full bg-canvas border border-white/10 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-accent transition-colors"
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="submit"
              disabled={isSavingEdit}
              className="flex-1 px-4 py-2 rounded-full bg-accent-muted hover:bg-accent text-white text-xs font-medium flex items-center justify-center gap-1.5 disabled:opacity-50 transition-all duration-200 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{isSavingEdit ? 'Guardando...' : 'Guardar'}</span>
            </button>
            <button
              type="button"
              onClick={() => setEditingUser(null)}
              className="p-2 rounded-full bg-surface-elevated hover:bg-surface-hover border border-white/10 text-gray-300 hover:text-white text-xs transition-all duration-200 cursor-pointer"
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
          <thead className="bg-canvas text-gray-400 uppercase text-[10px] tracking-wider border-b border-white/10">
            <tr>
              <th className="px-5 py-3 font-medium">Nombre</th>
              <th className="px-5 py-3 font-medium">Correo</th>
              <th className="px-5 py-3 font-medium">Rol</th>
              <th className="px-5 py-3 font-medium">Acceso Cloud</th>
              <th className="px-5 py-3 font-medium">Límite tokens</th>
              <th className="px-5 py-3 font-medium">Estado</th>
              <th className="px-5 py-3 font-medium text-right">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {users.map((u) => (
              <tr key={u.id} className="hover:bg-surface-raised transition-colors">
                <td className="px-5 py-3.5 text-white font-medium">{u.name}</td>
                <td className="px-5 py-3.5 text-gray-400 font-mono">{u.email}</td>
                <td className="px-5 py-3.5">
                  <select
                    value={u.role}
                    onChange={(e) => onRoleChange(u, e.target.value as UserRole)}
                    disabled={u.id === currentUserId}
                    className="bg-canvas border border-white/10 rounded-xl px-2.5 py-1 text-xs text-gray-200 outline-none focus:border-accent disabled:opacity-50"
                  >
                    <option value="user">user</option>
                    <option value="analyst">analyst</option>
                    <option value="admin">admin</option>
                  </select>
                </td>
                <td className="px-5 py-3.5">
                  {u.cloudAccess || u.role === 'admin' ? (
                    <span className="inline-flex items-center gap-1 text-[11px] px-2.5 py-0.5 rounded-full bg-info/10 border border-info/30 text-info font-medium">
                      {u.role === 'admin' ? 'Admin' : 'Permitido'}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[11px] px-2.5 py-0.5 rounded-full bg-white/5 border border-white/10 text-gray-400 font-medium">
                      Sin acceso
                    </span>
                  )}
                </td>
                <td className="px-5 py-3.5 text-gray-300 font-mono text-[11px]">
                  {u.tokenLimit != null ? u.tokenLimit.toLocaleString() : 'Ilimitado'}
                </td>
                <td className="px-5 py-3.5">
                  {u.activeAccount ? (
                    <span className="inline-flex items-center gap-1 text-[11px] px-2.5 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 font-medium">
                      <CheckCircle2 className="w-3 h-3" /> Activa
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[11px] px-2.5 py-0.5 rounded-full bg-accent-muted/15 border border-accent/40 text-danger-soft font-medium">
                      <XCircle className="w-3 h-3" /> Inactiva
                    </span>
                  )}
                </td>
                <td className="px-5 py-3.5 text-right space-x-1.5 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => openQuota(u)}
                    className="px-3 py-1 rounded-full text-[11px] font-medium bg-surface-elevated hover:bg-surface-hover border border-white/10 text-gray-200 inline-flex items-center gap-1 transition-all duration-200 cursor-pointer"
                  >
                    <Coins className="w-3 h-3 text-accent-soft" />
                    <span>Ajustar tokens</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openEdit(u)}
                    className="px-3 py-1 rounded-full text-[11px] font-medium bg-surface-elevated hover:bg-surface-hover border border-white/10 text-gray-200 inline-flex items-center gap-1 transition-all duration-200 cursor-pointer"
                  >
                    <KeyRound className="w-3 h-3 text-amber-400" />
                    <span>Editar / Clave</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleActive(u)}
                    disabled={u.id === currentUserId}
                    className={`px-3 py-1 rounded-full text-[11px] font-medium border transition-all duration-200 cursor-pointer disabled:opacity-40 ${
                      u.activeAccount
                        ? 'bg-surface-elevated hover:bg-accent-muted/20 border-white/10 hover:border-accent/40 text-gray-200 hover:text-danger-soft'
                        : 'bg-emerald-500/10 hover:bg-emerald-500/20 border-emerald-500/30 text-emerald-300'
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
                    className="px-3 py-1 rounded-full text-[11px] font-medium bg-accent-muted/15 hover:bg-accent-muted/30 border border-accent/40 text-danger-soft inline-flex items-center gap-1 transition-all duration-200 cursor-pointer disabled:opacity-40"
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
