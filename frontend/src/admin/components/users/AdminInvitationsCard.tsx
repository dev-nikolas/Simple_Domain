import React, { useEffect, useState } from 'react';
import { AlertCircle, Check, Copy, MailPlus, Trash2 } from 'lucide-react';
import { createInvitation, listInvitations, revokeInvitation } from '../../../services/rbacAndAuditApi';
import type { RbacRole, UserInvitationItem } from '../../../types/rbacAndAudit';
import { Badge, Button, Card, Input, Select } from '../../../components/ui';
import { confirmDialog } from '../../../components/ui/confirmDialog';

export const AdminInvitationsCard: React.FC = () => {
  const [items, setItems] = useState<UserInvitationItem[]>([]);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<RbacRole>('operator');
  const [cloudAccess, setCloudAccess] = useState(false);
  const [inviteTokenOnce, setInviteTokenOnce] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    try {
      setItems(await listInvitations());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error cargando invitaciones');
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await createInvitation({ email: email.trim(), role, cloudAccess });
      setInviteTokenOnce(res.inviteToken);
      setEmail('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error creando invitación');
    }
  };

  const handleRevoke = async (id: string) => {
    const confirmed = await confirmDialog({
      title: 'Revocar invitación',
      message: '¿Revocar esta invitación?',
      confirmLabel: 'Revocar',
      tone: 'danger',
    });
    if (!confirmed) return;
    await revokeInvitation(id);
    await load();
  };

  const handleCopy = async () => {
    if (!inviteTokenOnce) return;
    const link = `${window.location.origin}/login?invite=${encodeURIComponent(inviteTokenOnce)}`;
    await navigator.clipboard.writeText(link);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <Card surface={1} padding="md" className="space-y-6">
      <div className="flex items-start gap-3 border-b border-relic-border pb-4">
        <MailPlus className="w-4 h-4 text-relic-muted mt-1 shrink-0" aria-hidden="true" />
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-relic-text">
            Invitaciones de un solo uso
          </h2>
          <p className="text-sm text-relic-muted">
            Permite activar cuentas sin abrir el registro público.
          </p>
        </div>
      </div>

      <form onSubmit={(e) => void handleCreate(e)} className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
        <div className="sm:col-span-2">
          <Input
            label="Correo electrónico"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="correo@empresa.com"
          />
        </div>
        <Select
          label="Rol"
          value={role}
          onChange={(e) => setRole(e.target.value as RbacRole)}
          options={[
            { value: 'user', label: 'Usuario (solo lectura)' },
            { value: 'operator', label: 'Operador (lectura y escritura)' },
            { value: 'admin', label: 'Administrador' },
          ]}
        />
        <div className="flex items-center justify-between gap-2">
          <label className="inline-flex items-center gap-2 min-h-[36px] text-sm text-relic-text cursor-pointer">
            <input
              type="checkbox"
              checked={cloudAccess}
              onChange={(e) => setCloudAccess(e.target.checked)}
              className="accent-relic-accent"
            />
            <span>Cloud</span>
          </label>
          <Button type="submit" variant="primary" size="sm">
            Invitar
          </Button>
        </div>
      </form>

      {inviteTokenOnce && (
        <div className="rounded-card bg-relic-ok-subtle p-4 space-y-2">
          <div className="text-xs font-medium text-relic-ok">
            Enlace de invitación (solo se muestra una vez):
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <code className="flex-1 bg-relic-bg px-3 py-2 rounded-control text-xs text-relic-text font-mono break-all">
              {`${window.location.origin}/login?invite=${inviteTokenOnce}`}
            </code>
            <Button variant="secondary" size="sm" onClick={() => void handleCopy()}>
              {copied ? (
                <Check className="w-4 h-4 text-relic-ok" aria-hidden="true" />
              ) : (
                <Copy className="w-4 h-4 text-relic-muted" aria-hidden="true" />
              )}
              <span>{copied ? 'Copiado' : 'Copiar'}</span>
            </Button>
          </div>
        </div>
      )}

      {error && (
        <div role="alert" className="flex items-center gap-2 text-xs text-relic-danger">
          <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {items.length > 0 && (
        <div className="space-y-2 pt-4 border-t border-relic-border">
          {items.map((inv) => (
            <div
              key={inv.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-control bg-relic-surface-2 px-4 py-3 text-sm"
            >
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <span className="text-relic-text font-medium font-mono text-xs">{inv.email}</span>
                <Badge tone="neutral">{inv.role}</Badge>
                {inv.usedAt && <Badge tone="ok">Usada</Badge>}
                {inv.revokedAt && <Badge tone="danger">Revocada</Badge>}
                {!inv.usedAt && !inv.revokedAt && (
                  <span className="text-xs text-relic-muted">
                    Expira: {new Date(inv.expiresAt).toLocaleDateString()}
                  </span>
                )}
              </div>
              {!inv.usedAt && !inv.revokedAt && (
                <Button variant="danger" size="sm" onClick={() => void handleRevoke(inv.id)}>
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Revocar</span>
                </Button>
              )}
            </div>
          ))}
        </div>
      )}
    </Card>
  );
};
