import React, { useState } from 'react';
import { AlertCircle, ArrowLeft, CheckCircle2, RefreshCw } from 'lucide-react';
import { ControlPlaneUser } from '../../services/controlPlaneService';
import { Button, Card, Skeleton, Tabs } from '../../components/ui';
import { AdminUsersTableSection } from './sections/AdminUsersSections';
import { AdminInvitationsCard } from '../components/users/AdminInvitationsCard';
import { AdminRbacPermissionsCard } from '../components/users/AdminRbacPermissionsCard';
import { AdminUserDetailDrawer } from '../components/users/AdminUserDetailDrawer';
import { useAdminUsersView } from './sections/useAdminUsersView';

interface AdminUsersViewProps {
  currentUser: ControlPlaneUser;
  onBackToChat: () => void;
}

type UsersTab = 'users' | 'permissions' | 'invitations';

export const AdminUsersView: React.FC<AdminUsersViewProps> = ({
  currentUser,
  onBackToChat,
}) => {
  const [activeTab, setActiveTab] = useState<UsersTab>('users');
  const [drawerUser, setDrawerUser] = useState<ControlPlaneUser | null>(null);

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

  const tabItems: Array<{ id: UsersTab; label: string; count?: number }> = [
    { id: 'users', label: 'Usuarios', count: users.length },
    { id: 'permissions', label: 'Permisos' },
    { id: 'invitations', label: 'Invitaciones' },
  ];

  return (
    <main className="flex-1 flex flex-col min-w-0 h-full overflow-y-auto bg-relic-bg text-relic-text font-sans p-4 sm:p-6 pb-20 sm:pb-8">
      <div className="max-w-6xl w-full mx-auto space-y-6">
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-relic-border">
          <div className="flex items-start gap-3 min-w-0">
            <Button
              variant="ghost"
              size="sm"
              iconOnly
              onClick={onBackToChat}
              aria-label="Volver al chat"
              title="Volver al chat"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            </Button>
            <div className="min-w-0 space-y-1">
              <h1 className="text-2xl font-semibold text-relic-text tracking-tight">
                Usuarios
              </h1>
              <p className="text-sm text-relic-muted">
                Cuentas, cuotas de tokens, permisos RBAC e invitaciones.
              </p>
            </div>
          </div>

          <Button
            variant="secondary"
            size="sm"
            loading={isLoading}
            onClick={() => void loadData()}
            className="shrink-0"
          >
            {!isLoading && <RefreshCw className="w-4 h-4 text-relic-muted" aria-hidden="true" />}
            <span>Actualizar</span>
          </Button>
        </header>

        <Tabs
          ariaLabel="Secciones de gestión de usuarios"
          items={tabItems}
          value={activeTab}
          onChange={setActiveTab}
        />

        {error && (
          <div
            role="alert"
            className="p-4 rounded-card bg-relic-danger-subtle border border-relic-danger/40 text-sm text-relic-danger flex flex-wrap items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2 min-w-0">
              <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
            <Button
              variant="ghost"
              size="sm"
              loading={isLoading}
              onClick={() => void loadData()}
            >
              Reintentar
            </Button>
          </div>
        )}

        {statusMsg && (
          <div
            role="status"
            className="p-4 rounded-card bg-relic-ok-subtle text-sm text-relic-ok flex items-center gap-2"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{statusMsg}</span>
          </div>
        )}

        {activeTab === 'users' &&
          (isLoading && users.length === 0 ? (
            <Card surface={1} padding="md" className="space-y-3" aria-label="Cargando usuarios">
              <Skeleton className="h-9 w-64" />
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </Card>
          ) : (
            <AdminUsersTableSection
              users={users}
              currentUserId={currentUser.id}
              onOpenDetail={setDrawerUser}
              onCreateUser={handleCreateUser}
              onUpdateUser={handleUpdateUser}
              onAdjustQuota={handleAdjustQuota}
              onToggleActive={(u) => void handleToggleActive(u)}
              onDeleteUser={(u) => void handleDeleteUser(u)}
            />
          ))}

        {activeTab === 'permissions' && (
          <AdminRbacPermissionsCard users={users} onUpdated={() => void loadData()} />
        )}

        {activeTab === 'invitations' && <AdminInvitationsCard />}
      </div>

      <AdminUserDetailDrawer
        user={drawerUser}
        currentUserId={currentUser.id}
        onClose={() => setDrawerUser(null)}
        onRoleChange={(u, r) => void handleRoleChange(u, r)}
        onUpdateCloudAccess={(u, cloudAccess) => handleUpdateUser(u, { cloudAccess })}
        onUpdated={() => void loadData()}
      />
    </main>
  );
};

export default AdminUsersView;
