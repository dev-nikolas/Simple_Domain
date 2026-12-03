import React, { useState } from 'react';
import { Plus } from 'lucide-react';
import { UserRole } from '../../../services/controlPlaneService';

export interface AdminCreateUserCardProps {
  onCreateUser: (payload: {
    name: string;
    email: string;
    password: string;
    role: UserRole;
    plan: string;
  }) => Promise<boolean>;
  onCreated: () => void;
}

export const AdminCreateUserCard: React.FC<AdminCreateUserCardProps> = ({ onCreateUser, onCreated }) => {
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState<UserRole>('user');
  const [newPlan, setNewPlan] = useState('free');
  const [isCreating, setIsCreating] = useState(false);

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsCreating(true);
    const ok = await onCreateUser({
      name: newName.trim(),
      email: newEmail.trim(),
      password: newPassword,
      role: newRole,
      plan: newPlan,
    });
    setIsCreating(false);
    if (ok) {
      setNewName('');
      setNewEmail('');
      setNewPassword('');
      setNewRole('user');
      setNewPlan('free');
      onCreated();
    }
  };

  return (
    <form
      onSubmit={(e) => void handleCreateSubmit(e)}
      className="p-4 border-b border-[#232736] bg-[#080a10] grid grid-cols-1 md:grid-cols-6 gap-3 items-end"
    >
      <div>
        <label className="block text-[10px] uppercase text-gray-400 mb-1">Nombre</label>
        <input
          type="text"
          required
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder="Nombre completo"
          className="w-full bg-[#050508] border border-[#232736] rounded px-2.5 py-1.5 text-xs text-white outline-none focus:border-emerald-500/50"
        />
      </div>
      <div>
        <label className="block text-[10px] uppercase text-gray-400 mb-1">Correo</label>
        <input
          type="email"
          required
          value={newEmail}
          onChange={(e) => setNewEmail(e.target.value)}
          placeholder="usuario@dominio.com"
          className="w-full bg-[#050508] border border-[#232736] rounded px-2.5 py-1.5 text-xs text-white outline-none focus:border-emerald-500/50"
        />
      </div>
      <div>
        <label className="block text-[10px] uppercase text-gray-400 mb-1">Contraseña (mín. 6)</label>
        <input
          type="password"
          required
          minLength={6}
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          placeholder="••••••"
          className="w-full bg-[#050508] border border-[#232736] rounded px-2.5 py-1.5 text-xs text-white outline-none focus:border-emerald-500/50"
        />
      </div>
      <div>
        <label className="block text-[10px] uppercase text-gray-400 mb-1">Rol</label>
        <select
          value={newRole}
          onChange={(e) => setNewRole(e.target.value as UserRole)}
          className="w-full bg-[#050508] border border-[#232736] rounded px-2.5 py-1.5 text-xs text-gray-200 outline-none"
        >
          <option value="user">user</option>
          <option value="analyst">analyst</option>
          <option value="admin">admin</option>
        </select>
      </div>
      <div>
        <label className="block text-[10px] uppercase text-gray-400 mb-1">Plan</label>
        <select
          value={newPlan}
          onChange={(e) => setNewPlan(e.target.value)}
          className="w-full bg-[#050508] border border-[#232736] rounded px-2.5 py-1.5 text-xs text-gray-200 outline-none"
        >
          <option value="free">free</option>
          <option value="pro">pro</option>
          <option value="enterprise">enterprise</option>
          <option value="none">none</option>
        </select>
      </div>
      <button
        type="submit"
        disabled={isCreating}
        className="px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-50"
      >
        <Plus className="w-3.5 h-3.5" />
        <span>{isCreating ? 'Creando...' : 'Crear'}</span>
      </button>
    </form>
  );
};
