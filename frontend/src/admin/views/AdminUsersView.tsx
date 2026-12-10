import React, { useEffect, useState, useCallback } from 'react';
import { Shield, ArrowLeft, RefreshCw } from 'lucide-react';
import {
  AdjustUserQuotaPayload,
  ControlPlaneUser,
  UserRole,
  controlPlaneService,
} from '../../services/controlPlaneService';
import { AdminUsersTableSection } from './sections/AdminUsersSections';

interface AdminUsersViewProps {
  currentUser: ControlPlaneUser;
  onBackToChat: () => void;
}

export const AdminUsersView: React.FC<AdminUsersViewProps> = ({
  currentUser,
  onBackToChat,
}) => {
  const [users, setUsers] = useState<ControlPlaneUser[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const usersData = await controlPlaneService.getAdminUsers();
      setUsers(usersData);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al cargar datos de administración');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleToggleActive = async (user: ControlPlaneUser) => {
    try {
      const updated = await controlPlaneService.updateAdminUser(user.id, {
        activeAccount: !user.activeAccount,
      });
      setUsers((prev) => prev.map((u) => (u.id === user.id ? updated : u)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo actualizar el estado');
    }
  };

  const handleRoleChange = async (user: ControlPlaneUser, role: UserRole) => {
    try {
      const updated = await controlPlaneService.updateAdminUser(user.id, { role });
      setUsers((prev) => prev.map((u) => (u.id === user.id ? updated : u)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cambiar el rol');
    }
  };

  const handleCreateUser = async (payload: {
    name: string;
    email: string;
    password: string;
    role: UserRole;
    cloudAccess: boolean;
    tokenLimit: number | null;
  }): Promise<boolean> => {
    setError(null);
    setStatusMsg(null);
    try {
      const created = await controlPlaneService.createAdminUser(payload);
      setUsers((prev) => [...prev, created]);
      setStatusMsg(`Usuario ${created.email} creado correctamente.`);
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo crear el usuario');
      return false;
    }
  };

  const handleUpdateUser = async (
    user: ControlPlaneUser,
    patch: {
      name?: string;
      email?: string;
      cloudAccess?: boolean;
      tokenLimit?: number | null;
      password?: string;
    }
  ): Promise<boolean> => {
    setError(null);
    setStatusMsg(null);
    try {
      const updated = await controlPlaneService.updateAdminUser(user.id, patch);
      setUsers((prev) => prev.map((u) => (u.id === user.id ? updated : u)));
      setStatusMsg(
        patch.password
          ? `Usuario ${updated.email} y contraseña actualizados.`
          : `Usuario ${updated.email} actualizado.`
      );
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo actualizar el usuario');
      return false;
    }
  };

  const handleDeleteUser = async (user: ControlPlaneUser) => {
    setError(null);
    setStatusMsg(null);
    try {
      await controlPlaneService.deleteAdminUser(user.id);
      setUsers((prev) => prev.filter((u) => u.id !== user.id));
      setStatusMsg(`Usuario ${user.email} eliminado.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo eliminar el usuario');
    }
  };

  const handleAdjustQuota = async (
    user: ControlPlaneUser,
    payload: AdjustUserQuotaPayload
  ): Promise<boolean> => {
    setError(null);
    setStatusMsg(null);
    try {
      await controlPlaneService.adjustUserQuota(user.id, payload);
      const detail = payload.clearTokenLimit
        ? 'sin límite'
        : typeof payload.tokenLimit === 'number'
          ? `${payload.tokenLimit.toLocaleString()} tokens`
          : 'actualizado';
      setStatusMsg(`Límite de tokens actualizado para ${user.email} (${detail}).`);
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo ajustar la cuota de tokens');
      return false;
    }
  };

  return (
    <div className="flex-1 flex flex-col min-w-0 h-full overflow-y-auto bg-canvas text-gray-200 font-sans p-6 space-y-6">
      <div className="max-w-6xl w-full mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              onClick={onBackToChat}
              className="p-2 rounded-full bg-surface-elevated hover:bg-surface-hover border border-white/10 text-gray-300 hover:text-white transition-all duration-200 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <h1 className="font-semibold text-lg text-white tracking-tight flex items-center gap-2">
                <Shield className="w-5 h-5 text-accent-soft" />
                <span>Administración de Usuarios</span>
              </h1>
              <p className="text-xs text-gray-400">
                Sesión: <span className="font-mono text-gray-300">{currentUser.email}</span>
              </p>
            </div>
          </div>

          <button
            onClick={() => void loadData()}
            disabled={isLoading}
            className="px-4 py-2 rounded-full bg-surface-elevated hover:bg-surface-hover border border-white/10 text-xs text-gray-200 font-medium flex items-center gap-1.5 transition-all duration-200 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Recargar</span>
          </button>
        </div>

        {error && (
          <div className="p-3.5 rounded-2xl bg-accent-muted/15 border border-accent/40 text-xs text-danger-soft">
            {error}
          </div>
        )}
        {statusMsg && (
          <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300">
            {statusMsg}
          </div>
        )}

        <AdminUsersTableSection
          users={users}
          currentUserId={currentUser.id}
          onCreateUser={handleCreateUser}
          onUpdateUser={handleUpdateUser}
          onAdjustQuota={handleAdjustQuota}
          onRoleChange={(u, r) => void handleRoleChange(u, r)}
          onToggleActive={(u) => void handleToggleActive(u)}
          onDeleteUser={(u) => void handleDeleteUser(u)}
        />
      </div>
    </div>
  );
};

export default AdminUsersView;
