import React, { useState } from 'react';
import { Plus } from 'lucide-react';
import { UserRole } from '../../../services/controlPlaneService';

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
      className="p-4 border-b border-white/10 bg-[#171a22] grid grid-cols-1 md:grid-cols-7 gap-3 items-end"
    >
      <div>
        <label className="block text-[11px] font-medium text-gray-300 mb-1">Nombre</label>
        <input
          type="text"
          required
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder="Nombre completo"
          className="w-full bg-[#0d0e11] border border-white/10 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-[#b83244] transition-colors"
        />
      </div>
      <div>
        <label className="block text-[11px] font-medium text-gray-300 mb-1">Correo</label>
        <input
          type="email"
          required
          value={newEmail}
          onChange={(e) => setNewEmail(e.target.value)}
          placeholder="usuario@dominio.com"
          className="w-full bg-[#0d0e11] border border-white/10 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-[#b83244] transition-colors"
        />
      </div>
      <div>
        <label className="block text-[11px] font-medium text-gray-300 mb-1">Contraseña (mín. 6)</label>
        <input
          type="password"
          required
          minLength={6}
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          placeholder="••••••"
          className="w-full bg-[#0d0e11] border border-white/10 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-[#b83244] transition-colors"
        />
      </div>
      <div>
        <label className="block text-[11px] font-medium text-gray-300 mb-1">Rol</label>
        <select
          value={newRole}
          onChange={(e) => setNewRole(e.target.value as UserRole)}
          className="w-full bg-[#0d0e11] border border-white/10 rounded-xl px-3 py-2 text-xs text-gray-200 outline-none focus:border-[#b83244] transition-colors"
        >
          <option value="user">user</option>
          <option value="analyst">analyst</option>
          <option value="admin">admin</option>
        </select>
      </div>
      <div>
        <label className="block text-[11px] font-medium text-gray-300 mb-1">Acceso Cloud</label>
        <label className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[#0d0e11] border border-white/10 text-xs text-gray-200 cursor-pointer">
          <input
            type="checkbox"
            checked={newCloudAccess}
            onChange={(e) => setNewCloudAccess(e.target.checked)}
            className="accent-[#b83244]"
          />
          <span>Permitir</span>
        </label>
      </div>
      <div>
        <label className="block text-[11px] font-medium text-gray-300 mb-1">Límite tokens</label>
        <input
          type="number"
          min={0}
          value={newTokenLimit}
          onChange={(e) => setNewTokenLimit(e.target.value)}
          placeholder="Ilimitado"
          className="w-full bg-[#0d0e11] border border-white/10 rounded-xl px-3 py-2 text-xs font-mono text-white outline-none focus:border-[#b83244] transition-colors"
        />
      </div>
      <button
        type="submit"
        disabled={isCreating}
        className="px-4 py-2 rounded-full bg-[#9e2a3b] hover:bg-[#b83244] text-white text-xs font-medium flex items-center justify-center gap-1.5 disabled:opacity-50 transition-all duration-200 cursor-pointer"
      >
        <Plus className="w-3.5 h-3.5" />
        <span>{isCreating ? 'Creando...' : 'Crear'}</span>
      </button>
    </form>
  );
};
