import React from 'react';
import { Save, X } from 'lucide-react';
import { Button, Input } from '../../../components/ui';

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
    className="p-4 border-b border-relic-border bg-relic-surface-2 grid grid-cols-1 md:grid-cols-6 gap-3 items-end"
  >
    <Input
      label="Nombre"
      type="text"
      required
      value={editName}
      onChange={(e) => onNameChange(e.target.value)}
    />
    <Input
      label="Correo"
      type="email"
      required
      value={editEmail}
      onChange={(e) => onEmailChange(e.target.value)}
    />
    <div className="space-y-1">
      <span className="block text-xs font-medium text-relic-muted">Acceso Cloud</span>
      <label className="flex items-center gap-2 min-h-[36px] px-3 py-2 rounded-control bg-relic-surface-1 border border-relic-border text-sm text-relic-text cursor-pointer">
        <input
          type="checkbox"
          checked={editCloudAccess}
          onChange={(e) => onCloudAccessChange(e.target.checked)}
          className="accent-relic-accent"
        />
        <span>Permitir</span>
      </label>
    </div>
    <Input
      label="Límite tokens"
      type="number"
      min={0}
      value={editTokenLimit}
      onChange={(e) => onTokenLimitChange(e.target.value)}
      placeholder="Ilimitado"
      className="font-mono"
    />
    <Input
      label="Nueva contraseña"
      type="password"
      minLength={6}
      value={editPassword}
      onChange={(e) => onPasswordChange(e.target.value)}
      placeholder="Opcional"
    />
    <div className="flex items-center gap-2">
      <Button type="submit" variant="primary" size="sm" loading={isSavingEdit} className="flex-1">
        {!isSavingEdit && <Save className="w-4 h-4" aria-hidden="true" />}
        <span>Guardar</span>
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        iconOnly
        onClick={onCancel}
        aria-label="Cancelar edición"
      >
        <X className="w-4 h-4" aria-hidden="true" />
      </Button>
    </div>
  </form>
);
