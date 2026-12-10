import React, { useState } from 'react';
import { UserPlus, X } from 'lucide-react';
import { AdjustUserQuotaPayload, ControlPlaneUser, UserRole } from '../../../services/controlPlaneService';
import { AdminCreateUserCard } from './AdminCreateUserCard';
import { AdminAdjustQuotaCard } from './AdminAdjustQuotaCard';
import { AdminUserEditForm } from './AdminUserEditForm';
import { AdminUsersTableContent } from './AdminUsersTableContent';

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
        users={users}
        currentUserId={currentUserId}
        onOpenQuota={openQuota}
        onOpenEdit={openEdit}
        onRoleChange={onRoleChange}
        onToggleActive={onToggleActive}
        onDeleteUser={onDeleteUser}
      />
    </div>
  );
};
