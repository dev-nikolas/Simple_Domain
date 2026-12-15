import React, { useState } from 'react';
import { Plus } from 'lucide-react';
import { UserRole } from '../../../services/controlPlaneService';
import { Button, Input, Select } from '../../../components/ui';

export interface AdminCreateUserCardProps {
  onCreateUser: (payload: {
    name: string;
    email: string;
    password: string;
    role: UserRole;
    cloudAccess: boolean;
    tokenLimit: number | null;
  }) => Promise<boolean>;
  onCreated: () => void;
}

export const AdminCreateUserCard: React.FC<AdminCreateUserCardProps> = ({ onCreateUser, onCreated }) => {
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState<UserRole>('user');
  const [newCloudAccess, setNewCloudAccess] = useState(false);
  const [newTokenLimit, setNewTokenLimit] = useState('');
  const [isCreating, setIsCreating] = useState(false);

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedLimit = newTokenLimit.trim() === '' ? null : Number(newTokenLimit);
    if (parsedLimit !== null && (!Number.isFinite(parsedLimit) || parsedLimit < 0)) return;
    setIsCreating(true);
    const ok = await onCreateUser({
      name: newName.trim(),
      email: newEmail.trim(),
      password: newPassword,
      role: newRole,
      cloudAccess: newCloudAccess,
      tokenLimit: parsedLimit,
    });
    setIsCreating(false);
    if (ok) {
      setNewName('');
      setNewEmail('');
      setNewPassword('');
      setNewRole('user');
      setNewCloudAccess(false);
      setNewTokenLimit('');
      onCreated();
    }
  };

  return (
    <form
      onSubmit={(e) => void handleCreateSubmit(e)}
      className="p-4 border-b border-relic-border bg-relic-surface-2 grid grid-cols-1 md:grid-cols-7 gap-3 items-end"
    >
      <Input
        label="Nombre"
        type="text"
        required
        value={newName}
        onChange={(e) => setNewName(e.target.value)}
        placeholder="Nombre completo"
      />
      <Input
        label="Correo"
        type="email"
        required
        value={newEmail}
        onChange={(e) => setNewEmail(e.target.value)}
        placeholder="usuario@dominio.com"
      />
      <Input
        label="Contraseña (mín. 6)"
        type="password"
        required
        minLength={6}
        value={newPassword}
        onChange={(e) => setNewPassword(e.target.value)}
        placeholder="••••••"
      />
      <Select
        label="Rol"
        value={newRole}
        onChange={(e) => setNewRole(e.target.value as UserRole)}
        options={[
          { value: 'user', label: 'Usuario' },
          { value: 'analyst', label: 'Analista' },
          { value: 'admin', label: 'Admin' },
        ]}
      />
      <div className="space-y-1">
        <span className="block text-xs font-medium text-relic-muted">Acceso Cloud</span>
        <label className="flex items-center gap-2 min-h-[36px] px-3 py-2 rounded-control bg-relic-surface-1 border border-relic-border text-sm text-relic-text cursor-pointer">
          <input
            type="checkbox"
            checked={newCloudAccess}
            onChange={(e) => setNewCloudAccess(e.target.checked)}
            className="accent-relic-accent"
          />
          <span>Permitir</span>
        </label>
      </div>
      <Input
        label="Límite tokens"
        type="number"
        min={0}
        value={newTokenLimit}
        onChange={(e) => setNewTokenLimit(e.target.value)}
        placeholder="Ilimitado"
        className="font-mono"
      />
      <Button type="submit" variant="primary" size="sm" loading={isCreating}>
        {!isCreating && <Plus className="w-4 h-4" aria-hidden="true" />}
        <span>Crear</span>
      </Button>
    </form>
  );
};
