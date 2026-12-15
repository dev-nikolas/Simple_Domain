import React, { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import type { ControlPlaneUser } from '../../../services/controlPlaneService';
import { Button, Dialog, Input } from '../../../components/ui';

interface AdminUserDeleteModalProps {
  user: ControlPlaneUser | null;
  onClose: () => void;
  onConfirm: (user: ControlPlaneUser) => void;
}

export const AdminUserDeleteModal: React.FC<AdminUserDeleteModalProps> = ({
  user,
  onClose,
  onConfirm,
}) => {
  const [typed, setTyped] = useState('');

  useEffect(() => {
    setTyped('');
  }, [user?.id]);

  if (!user) return null;

  const targetMatch = typed.trim().toLowerCase();
  const isConfirmed =
    targetMatch.length > 0 &&
    (targetMatch === user.name.trim().toLowerCase() ||
      targetMatch === user.email.trim().toLowerCase());

  return (
    <Dialog
      open={Boolean(user)}
      onClose={onClose}
      title="Eliminar usuario"
      description="Esta acción es permanente y no se puede deshacer."
      size="sm"
      footer={
        <>
          <Button variant="secondary" size="sm" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            variant="dangerSolid"
            size="sm"
            disabled={!isConfirmed}
            onClick={() => {
              onConfirm(user);
              onClose();
            }}
          >
            <Trash2 className="w-4 h-4" aria-hidden="true" />
            <span>Eliminar definitivamente</span>
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="rounded-control bg-relic-surface-2 p-3 space-y-1">
          <div className="text-sm font-medium text-relic-text">{user.name}</div>
          <div className="text-xs font-mono text-relic-muted">{user.email}</div>
        </div>

        <Input
          label={`Escribe "${user.name}" o "${user.email}" para confirmar`}
          type="text"
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          placeholder={user.email}
          autoFocus
        />
      </div>
    </Dialog>
  );
};
