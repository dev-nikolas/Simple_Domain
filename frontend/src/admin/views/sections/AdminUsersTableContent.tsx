import React from 'react';
import { CheckCircle2, Coins, KeyRound, Trash2, XCircle } from 'lucide-react';
import { ControlPlaneUser, UserRole } from '../../../services/controlPlaneService';

interface AdminUsersTableContentProps {
  users: ControlPlaneUser[];
  currentUserId: string;
  onOpenQuota: (user: ControlPlaneUser) => void;
  onOpenEdit: (user: ControlPlaneUser) => void;
  onRoleChange: (user: ControlPlaneUser, role: UserRole) => void;
  onToggleActive: (user: ControlPlaneUser) => void;
  onDeleteUser: (user: ControlPlaneUser) => void;
}

export const AdminUsersTableContent: React.FC<AdminUsersTableContentProps> = ({
  users,
  currentUserId,
  onOpenQuota,
  onOpenEdit,
  onRoleChange,
  onToggleActive,
  onDeleteUser,
}) => (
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
        {users.length === 0 ? (
          <tr>
            <td colSpan={7} className="px-5 py-10 text-center text-gray-400">
              <div className="space-y-1">
                <p className="text-sm font-medium text-gray-200">No hay usuarios registrados</p>
                <p className="text-xs text-gray-500">Crea una cuenta nueva para comenzar a administrar accesos.</p>
              </div>
            </td>
          </tr>
        ) : (
          users.map((u) => (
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
                onClick={() => onOpenQuota(u)}
                className="px-3 py-1 rounded-full text-[11px] font-medium bg-surface-elevated hover:bg-surface-hover border border-white/10 text-gray-200 inline-flex items-center gap-1 transition-all duration-200 cursor-pointer"
              >
                <Coins className="w-3 h-3 text-accent-soft" />
                <span>Ajustar tokens</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenEdit(u)}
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
        )))}
      </tbody>
    </table>
  </div>
);
