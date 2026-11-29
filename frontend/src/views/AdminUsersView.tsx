import React, { useEffect, useState, useCallback } from 'react';
import {
  Shield,
  ArrowLeft,
  RefreshCw,
  CheckCircle2,
  XCircle,
  Save,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  ControlPlaneUser,
  ModelsPolicy,
  UserRole,
  controlPlaneService,
} from '../services/controlPlaneService';

interface AdminUsersViewProps {
  currentUser: ControlPlaneUser;
  onBackToChat: () => void;
}

export const AdminUsersView: React.FC<AdminUsersViewProps> = ({
  currentUser,
  onBackToChat,
}) => {
  const [users, setUsers] = useState<ControlPlaneUser[]>([]);
  const [policy, setPolicy] = useState<ModelsPolicy>({
    enabledModels: [],
    globalRecommended: [],
    recommendedByUser: {},
  });
  const [newEnabledModel, setNewEnabledModel] = useState('');
  const [newRecommendedModel, setNewRecommendedModel] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isSavingPolicy, setIsSavingPolicy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [usersData, policyData] = await Promise.all([
        controlPlaneService.getAdminUsers(),
        controlPlaneService.getModelsPolicy(),
      ]);
      setUsers(usersData);
      setPolicy(policyData);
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

  const handleSavePolicy = async () => {
    setIsSavingPolicy(true);
    setStatusMsg(null);
    setError(null);
    try {
      const saved = await controlPlaneService.updateModelsPolicy(policy);
      setPolicy(saved);
      setStatusMsg('Política de modelos guardada.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al guardar política');
    } finally {
      setIsSavingPolicy(false);
    }
  };

  const addEnabledModel = () => {
    const val = newEnabledModel.trim();
    if (!val || policy.enabledModels.includes(val)) return;
    setPolicy((prev) => ({
      ...prev,
      enabledModels: [...prev.enabledModels, val],
    }));
    setNewEnabledModel('');
  };

  const removeEnabledModel = (id: string) => {
    setPolicy((prev) => ({
      ...prev,
      enabledModels: prev.enabledModels.filter((m) => m !== id),
    }));
  };

  const addRecommendedModel = () => {
    const val = newRecommendedModel.trim();
    if (!val || policy.globalRecommended.includes(val)) return;
    setPolicy((prev) => ({
      ...prev,
      globalRecommended: [...prev.globalRecommended, val],
    }));
    setNewRecommendedModel('');
  };

  const removeRecommendedModel = (id: string) => {
    setPolicy((prev) => ({
      ...prev,
      globalRecommended: prev.globalRecommended.filter((m) => m !== id),
    }));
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
                <span>Administración de Usuarios y Modelos</span>
              </h1>
              <p className="text-xs text-gray-400">
                Sesión: {currentUser.email}
              </p>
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

        {/* Users Table */}
        <div className="rounded-lg bg-[#0B0D14] border border-[#232736] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#232736] flex items-center justify-between">
            <h2 className="font-tech font-bold text-sm text-white uppercase tracking-wider">
              Cuentas Registradas ({users.length})
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#050508] text-gray-400 uppercase text-[10px] border-b border-[#232736]">
                <tr>
                  <th className="px-4 py-3">Nombre</th>
                  <th className="px-4 py-3">Correo</th>
                  <th className="px-4 py-3">Rol</th>
                  <th className="px-4 py-3">Estado</th>
                  <th className="px-4 py-3 text-right">Acción</th>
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
                        onChange={(e) => void handleRoleChange(u, e.target.value as UserRole)}
                        disabled={u.id === currentUser.id}
                        className="bg-[#050508] border border-[#232736] rounded px-2 py-1 text-xs text-gray-200 outline-none"
                      >
                        <option value="user">user</option>
                        <option value="analyst">analyst</option>
                        <option value="admin">admin</option>
                      </select>
                    </td>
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
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => void handleToggleActive(u)}
                        disabled={u.id === currentUser.id}
                        className={`px-3 py-1 rounded text-[11px] border transition-colors disabled:opacity-40 ${
                          u.activeAccount
                            ? 'border-red-500/40 text-red-300 hover:bg-red-950/50'
                            : 'border-emerald-500/40 text-emerald-300 hover:bg-emerald-950/50'
                        }`}
                      >
                        {u.activeAccount ? 'Desactivar' : 'Activar'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Models Policy */}
        <div className="rounded-lg bg-[#0B0D14] border border-[#232736] p-5 space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="font-tech font-bold text-sm text-white uppercase tracking-wider">
              Política de Modelos Habilitados y Recomendados
            </h2>
            <button
              onClick={() => void handleSavePolicy()}
              disabled={isSavingPolicy}
              className="px-4 py-1.5 rounded bg-cyber-red hover:bg-red-600 disabled:opacity-50 text-white text-xs font-tech uppercase tracking-wider flex items-center gap-1.5"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{isSavingPolicy ? 'Guardando...' : 'Guardar Política'}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Enabled Models */}
            <div className="space-y-3">
              <label className="block text-xs text-gray-400 uppercase">
                Modelos Habilitados (enabledModels)
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newEnabledModel}
                  onChange={(e) => setNewEnabledModel(e.target.value)}
                  placeholder="ej: qwen2.5-1.5b-instruct"
                  className="flex-1 bg-[#050508] border border-[#232736] rounded px-3 py-1.5 text-xs text-white outline-none"
                />
                <button
                  type="button"
                  onClick={addEnabledModel}
                  className="px-3 py-1.5 rounded border border-[#232736] hover:border-gray-500 text-xs text-gray-200 flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> Añadir
                </button>
              </div>
              <div className="space-y-1.5">
                {policy.enabledModels.map((m) => (
                  <div
                    key={m}
                    className="flex items-center justify-between px-3 py-1.5 rounded bg-[#050508] border border-[#232736] text-xs"
                  >
                    <span className="truncate">{m}</span>
                    <button
                      type="button"
                      onClick={() => removeEnabledModel(m)}
                      className="text-gray-500 hover:text-red-400"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Global Recommended */}
            <div className="space-y-3">
              <label className="block text-xs text-gray-400 uppercase">
                Recomendados Globales (globalRecommended)
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newRecommendedModel}
                  onChange={(e) => setNewRecommendedModel(e.target.value)}
                  placeholder="ej: Qwen/Qwen2.5-1.5B-Instruct"
                  className="flex-1 bg-[#050508] border border-[#232736] rounded px-3 py-1.5 text-xs text-white outline-none"
                />
                <button
                  type="button"
                  onClick={addRecommendedModel}
                  className="px-3 py-1.5 rounded border border-[#232736] hover:border-gray-500 text-xs text-gray-200 flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> Añadir
                </button>
              </div>
              <div className="space-y-1.5">
                {policy.globalRecommended.map((m) => (
                  <div
                    key={m}
                    className="flex items-center justify-between px-3 py-1.5 rounded bg-[#050508] border border-[#232736] text-xs"
                  >
                    <span className="truncate">{m}</span>
                    <button
                      type="button"
                      onClick={() => removeRecommendedModel(m)}
                      className="text-gray-500 hover:text-red-400"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AdminUsersView;
