import React, { useMemo, useState } from 'react';
import { Search, UserPlus, X } from 'lucide-react';
import { AdjustUserQuotaPayload, ControlPlaneUser, UserRole } from '../../../services/controlPlaneService';
import { Button, Card, Input } from '../../../components/ui';
import { AdminCreateUserCard } from './AdminCreateUserCard';
import { AdminAdjustQuotaCard } from './AdminAdjustQuotaCard';
import { AdminUserEditForm } from './AdminUserEditForm';
import { AdminUsersTableContent } from './AdminUsersTableContent';
import { AdminUserDeleteModal } from '../../components/users/AdminUserDeleteModal';

export const AdminUsersTableSection: React.FC<{
  users: ControlPlaneUser[];
  currentUserId: string;
  onOpenDetail: (user: ControlPlaneUser) => void;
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
    patch: { name?: string; email?: string; cloudAccess?: boolean; tokenLimit?: number | null; password?: string }
  ) => Promise<boolean>;
  onAdjustQuota: (user: ControlPlaneUser, payload: AdjustUserQuotaPayload) => Promise<boolean>;
  onToggleActive: (user: ControlPlaneUser) => void;
  onDeleteUser: (user: ControlPlaneUser) => void;
}> = ({
  users,
  currentUserId,
  onOpenDetail,
  onCreateUser,
  onUpdateUser,
  onAdjustQuota,
  onToggleActive,
  onDeleteUser,
}) => {
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [search, setSearch] = useState('');
  const [onlyInactive, setOnlyInactive] = useState(false);
  const [editingUser, setEditingUser] = useState<ControlPlaneUser | null>(null);
  const [editName, setEditName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editCloudAccess, setEditCloudAccess] = useState(false);
  const [editTokenLimit, setEditTokenLimit] = useState('');
  const [editPassword, setEditPassword] = useState('');
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [quotaUser, setQuotaUser] = useState<ControlPlaneUser | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ControlPlaneUser | null>(null);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (onlyInactive && u.activeAccount) return false;
      if (!q) return true;
      return u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q);
    });
  }, [users, search, onlyInactive]);

  const openEdit = (user: ControlPlaneUser) => {
    setQuotaUser(null);
    setEditingUser(user);
    setEditName(user.name);
    setEditEmail(user.email);
    setEditCloudAccess(Boolean(user.cloudAccess));
    setEditTokenLimit(user.tokenLimit != null ? String(user.tokenLimit) : '');
    setEditPassword('');
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    setIsSavingEdit(true);
    const parsedLimit = editTokenLimit.trim() === '' ? null : Number(editTokenLimit);
    if (parsedLimit !== null && (!Number.isFinite(parsedLimit) || parsedLimit < 0)) {
      setIsSavingEdit(false);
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
    if (editPassword.trim().length > 0) patch.password = editPassword;
    const ok = await onUpdateUser(editingUser, patch);
    setIsSavingEdit(false);
    if (ok) {
      setEditingUser(null);
      setEditPassword('');
    }
  };

  return (
    <>
      <Card surface={1} padding="none" className="overflow-visible">
        <div className="p-4 border-b border-relic-border flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[220px]">
            <div className="flex-1 max-w-xs">
              <Input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar usuario o correo…"
                aria-label="Buscar usuario o correo"
                leadingIcon={<Search className="w-4 h-4" />}
              />
            </div>
            <Button
              variant={onlyInactive ? 'secondary' : 'ghost'}
              size="sm"
              aria-pressed={onlyInactive}
              onClick={() => setOnlyInactive((v) => !v)}
            >
              Solo inactivos
            </Button>
          </div>

          <Button
            variant={showCreateForm ? 'secondary' : 'primary'}
            size="sm"
            onClick={() => setShowCreateForm((v) => !v)}
          >
            {showCreateForm ? (
              <X className="w-4 h-4" aria-hidden="true" />
            ) : (
              <UserPlus className="w-4 h-4" aria-hidden="true" />
            )}
            <span>{showCreateForm ? 'Cancelar' : 'Nuevo usuario'}</span>
          </Button>
        </div>

        {showCreateForm && (
          <AdminCreateUserCard
            onCreateUser={onCreateUser}
            onCreated={() => setShowCreateForm(false)}
          />
        )}

        {editingUser && (
          <AdminUserEditForm
            editName={editName}
            editEmail={editEmail}
            editCloudAccess={editCloudAccess}
            editTokenLimit={editTokenLimit}
            editPassword={editPassword}
            isSavingEdit={isSavingEdit}
            onNameChange={setEditName}
            onEmailChange={setEditEmail}
            onCloudAccessChange={setEditCloudAccess}
            onTokenLimitChange={setEditTokenLimit}
            onPasswordChange={setEditPassword}
            onSubmit={(e) => void handleEditSubmit(e)}
            onCancel={() => setEditingUser(null)}
          />
        )}

        {quotaUser && (
          <AdminAdjustQuotaCard
            user={quotaUser}
            onAdjustQuota={onAdjustQuota}
            onClose={() => setQuotaUser(null)}
          />
        )}

        <AdminUsersTableContent
          users={filteredUsers}
          currentUserId={currentUserId}
          onOpenDetail={onOpenDetail}
          onOpenQuota={(u) => {
            setEditingUser(null);
            setQuotaUser(u);
          }}
          onOpenEdit={openEdit}
          onToggleActive={onToggleActive}
          onRequestDelete={setDeleteTarget}
        />
      </Card>

      <AdminUserDeleteModal
        user={deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={onDeleteUser}
      />
    </>
  );
};
