import React, { useEffect, useState, useCallback } from 'react';
import { Shield, ArrowLeft, RefreshCw } from 'lucide-react';
import {
  AdjustUserQuotaPayload,
  ControlPlaneUser,
  PlanId,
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
    plan: string;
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
    patch: { name?: string; email?: string; plan?: string; password?: string }
  ): Promise<boolean> => {
    setError(null);
    setStatusMsg(null);
    try {
      const { plan, ...rest } = patch;
      const updated = await controlPlaneService.updateAdminUser(
        user.id,
        plan !== undefined ? { ...rest, plan: plan as PlanId } : rest
      );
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
      const delta = payload.deltaTokens;
      const suffix = typeof delta === 'number' && delta !== 0 ? ` (${delta > 0 ? `+${delta}` : delta} tokens)` : '';
      setStatusMsg(`Cuota ajustada para ${user.email}${suffix}.`);
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo ajustar la cuota de tokens');
      return false;
    }
  };

  return (
    <div className="flex-1 flex flex-col min-w-0 h-full overflow-y-auto bg-[#050508] text-gray-200 font-mono p-6 space-y-6">
      <div className="max-w-6xl w-full mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              onClick={onBackToChat}
              className="p-2 rounded border border-[#232736] text-gray-400 hover:text-white hover:border-gray-500 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <h1 className="font-tech font-bold text-lg text-white uppercase tracking-wider flex items-center gap-2">
                <Shield className="w-5 h-5 text-cyber-red" />
                <span>Administración de Usuarios</span>
              </h1>
              <p className="text-xs text-gray-400">Sesión: {currentUser.email}</p>
            </div>
          </div>

          <button
            onClick={() => void loadData()}
            disabled={isLoading}
            className="px-3 py-1.5 rounded border border-[#232736] hover:border-gray-500 text-xs text-gray-300 flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Recargar</span>
          </button>
        </div>

        {error && (
          <div className="p-3 rounded bg-red-950/40 border border-red-500/40 text-xs text-red-300">
            {error}
          </div>
        )}
        {statusMsg && (
          <div className="p-3 rounded bg-emerald-950/40 border border-emerald-500/40 text-xs text-emerald-300">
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
