import React from 'react';
import { Save, X } from 'lucide-react';

interface AdminUserEditFormProps {
  editName: string;
  editEmail: string;
  editCloudAccess: boolean;
  editTokenLimit: string;
  editPassword: string;
  isSavingEdit: boolean;
  onNameChange: (value: string) => void;
  onEmailChange: (value: string) => void;
  onCloudAccessChange: (value: boolean) => void;
  onTokenLimitChange: (value: string) => void;
  onPasswordChange: (value: string) => void;
  onSubmit: (e: React.FormEvent) => void;
  onCancel: () => void;
}

export const AdminUserEditForm: React.FC<AdminUserEditFormProps> = ({
  editName,
  editEmail,
  editCloudAccess,
  editTokenLimit,
  editPassword,
  isSavingEdit,
  onNameChange,
  onEmailChange,
  onCloudAccessChange,
  onTokenLimitChange,
  onPasswordChange,
  onSubmit,
  onCancel,
}) => (
  <form
    onSubmit={onSubmit}
    className="p-4 border-b border-white/10 bg-surface-raised grid grid-cols-1 md:grid-cols-6 gap-3 items-end"
  >
    <div>
      <label className="block text-[11px] font-medium text-gray-300 mb-1">Editar Nombre</label>
      <input
        type="text"
        required
        value={editName}
        onChange={(e) => onNameChange(e.target.value)}
        className="w-full bg-canvas border border-white/10 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-accent transition-colors"
      />
    </div>
    <div>
      <label className="block text-[11px] font-medium text-gray-300 mb-1">Editar Correo</label>
      <input
        type="email"
        required
        value={editEmail}
        onChange={(e) => onEmailChange(e.target.value)}
        className="w-full bg-canvas border border-white/10 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-accent transition-colors"
      />
    </div>
    <div>
      <label className="block text-[11px] font-medium text-gray-300 mb-1">Acceso Cloud</label>
      <label className="flex items-center gap-2 px-3 py-2 rounded-xl bg-canvas border border-white/10 text-xs text-gray-200 cursor-pointer">
        <input
          type="checkbox"
          checked={editCloudAccess}
          onChange={(e) => onCloudAccessChange(e.target.checked)}
          className="accent-accent"
        />
        <span>Permitir proveedores cloud</span>
      </label>
    </div>
    <div>
      <label className="block text-[11px] font-medium text-gray-300 mb-1">Límite de tokens (vacío = ilimitado)</label>
      <input
        type="number"
        min={0}
        value={editTokenLimit}
        onChange={(e) => onTokenLimitChange(e.target.value)}
        placeholder="Ilimitado"
        className="w-full bg-canvas border border-white/10 rounded-xl px-3 py-2 text-xs font-mono text-white outline-none focus:border-accent transition-colors"
      />
    </div>
    <div>
      <label className="block text-[11px] font-medium text-gray-300 mb-1">Nueva Contraseña (opcional)</label>
      <input
        type="password"
        minLength={6}
        value={editPassword}
        onChange={(e) => onPasswordChange(e.target.value)}
        placeholder="Dejar vacío para no cambiar"
        className="w-full bg-canvas border border-white/10 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-accent transition-colors"
      />
    </div>
    <div className="flex items-center gap-2">
      <button
        type="submit"
        disabled={isSavingEdit}
        className="flex-1 px-4 py-2 rounded-full bg-accent-muted hover:bg-accent text-white text-xs font-medium flex items-center justify-center gap-1.5 disabled:opacity-50 transition-all duration-200 cursor-pointer"
      >
        <Save className="w-3.5 h-3.5" />
        <span>{isSavingEdit ? 'Guardando...' : 'Guardar'}</span>
      </button>
      <button
        type="button"
        onClick={onCancel}
        className="p-2 rounded-full bg-surface-elevated hover:bg-surface-hover border border-white/10 text-gray-300 hover:text-white text-xs transition-all duration-200 cursor-pointer"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  </form>
);
