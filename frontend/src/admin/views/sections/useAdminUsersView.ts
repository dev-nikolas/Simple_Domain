import { useCallback, useEffect, useState } from 'react';
import {
  AdjustUserQuotaPayload,
  ControlPlaneUser,
  UserRole,
  controlPlaneService,
} from '../../../services/controlPlaneService';

export function useAdminUsersView() {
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

  return {
    users,
    isLoading,
    error,
    statusMsg,
    loadData,
    handleToggleActive,
    handleRoleChange,
    handleCreateUser,
    handleUpdateUser,
    handleDeleteUser,
    handleAdjustQuota,
  };
}
