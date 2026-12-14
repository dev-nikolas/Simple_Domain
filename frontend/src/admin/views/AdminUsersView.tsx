import React from 'react';
import { Shield, ArrowLeft, RefreshCw } from 'lucide-react';
import { ControlPlaneUser } from '../../services/controlPlaneService';
import { AdminUsersTableSection } from './sections/AdminUsersSections';
import { AdminInvitationsCard } from '../components/users/AdminInvitationsCard';
import { AdminRbacPermissionsCard } from '../components/users/AdminRbacPermissionsCard';
import { useAdminUsersView } from './sections/useAdminUsersView';

interface AdminUsersViewProps {
  currentUser: ControlPlaneUser;
  onBackToChat: () => void;
}

export const AdminUsersView: React.FC<AdminUsersViewProps> = ({
  currentUser,
  onBackToChat,
}) => {
  const {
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
  } = useAdminUsersView();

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
          <div role="alert" className="p-3.5 rounded-2xl bg-accent-muted/15 border border-accent/40 text-xs text-danger-soft flex flex-wrap items-center justify-between gap-3">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => void loadData()}
              disabled={isLoading}
              className="px-3 py-1.5 rounded-full bg-surface-elevated hover:bg-surface-hover border border-white/10 text-gray-200 font-medium transition-all duration-200 cursor-pointer disabled:opacity-50"
            >
              {isLoading ? 'Reintentando...' : 'Reintentar'}
            </button>
          </div>
        )}
        {statusMsg && (
          <div role="status" className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300">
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

        <AdminRbacPermissionsCard users={users} onUpdated={() => void loadData()} />

        <AdminInvitationsCard />
      </div>
    </div>
  );
};

export default AdminUsersView;
