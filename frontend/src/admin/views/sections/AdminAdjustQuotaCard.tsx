import React, { useEffect, useState } from 'react';
import { AlertCircle, Save, X } from 'lucide-react';
import { AdjustUserQuotaPayload, ControlPlaneUser } from '../../../services/controlPlaneService';
import { Button, Input } from '../../../components/ui';

export interface AdminAdjustQuotaCardProps {
  user: ControlPlaneUser;
  onAdjustQuota: (user: ControlPlaneUser, payload: AdjustUserQuotaPayload) => Promise<boolean>;
  onClose: () => void;
}

const makeIdempotencyKey = (): string =>
  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `quota_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;

export const AdminAdjustQuotaCard: React.FC<AdminAdjustQuotaCardProps> = ({
  user,
  onAdjustQuota,
  onClose,
}) => {
  const [tokenLimit, setTokenLimit] = useState('');
  const [unlimited, setUnlimited] = useState(user.tokenLimit == null);
  const [reason, setReason] = useState('');
  const [resetUsed, setResetUsed] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState(makeIdempotencyKey);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setTokenLimit(user.tokenLimit != null ? String(user.tokenLimit) : '');
    setUnlimited(user.tokenLimit == null);
    setReason('');
    setResetUsed(false);
    setError(null);
    setIdempotencyKey(makeIdempotencyKey());
  }, [user.id, user.tokenLimit]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const parsed = unlimited ? null : Number(tokenLimit);
    if (!unlimited && (!Number.isFinite(parsed) || (parsed as number) < 0)) {
      setError('Introduce un límite de tokens válido (0 o mayor) o marca Ilimitado.');
      return;
    }
    setIsSaving(true);
    const ok = await onAdjustQuota(user, {
      ...(unlimited ? { clearTokenLimit: true } : { tokenLimit: parsed }),
      resetUsed,
      reason: reason.trim() || undefined,
      idempotencyKey,
    });
    setIsSaving(false);
    if (ok) onClose();
  };

  return (
    <form
      onSubmit={(e) => void handleSubmit(e)}
      className="p-4 border-b border-relic-border bg-relic-surface-2 grid grid-cols-1 md:grid-cols-6 gap-3 items-end"
    >
      <div className="space-y-1">
        <span className="block text-xs font-medium text-relic-muted">Usuario</span>
        <div
          className="min-h-[36px] flex items-center px-3 py-2 rounded-control bg-relic-surface-1 text-xs font-mono text-relic-text truncate"
          title={user.email}
        >
          {user.email}
        </div>
      </div>
      <Input
        label="Límite de tokens"
        type="number"
        min={0}
        disabled={unlimited}
        value={tokenLimit}
        onChange={(e) => setTokenLimit(e.target.value)}
        placeholder="Ilimitado"
        className="font-mono"
      />
      <div className="space-y-1">
        <span className="block text-xs font-medium text-relic-muted">Modo</span>
        <label className="flex items-center gap-2 min-h-[36px] px-3 py-2 rounded-control bg-relic-surface-1 border border-relic-border text-sm text-relic-text cursor-pointer">
          <input
            type="checkbox"
            checked={unlimited}
            onChange={(e) => setUnlimited(e.target.checked)}
            className="accent-relic-accent"
          />
          <span>Ilimitado</span>
        </label>
      </div>
      <Input
        label="Motivo"
        type="text"
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        placeholder="Opcional"
      />
      <div className="space-y-1">
        <span className="block text-xs font-medium text-relic-muted">Consumo</span>
        <label className="flex items-center gap-2 min-h-[36px] px-3 py-2 rounded-control bg-relic-surface-1 border border-relic-border text-sm text-relic-text cursor-pointer">
          <input
            type="checkbox"
            checked={resetUsed}
            onChange={(e) => setResetUsed(e.target.checked)}
            className="accent-relic-accent"
          />
          <span>Reiniciar uso</span>
        </label>
      </div>
      <div className="flex items-center gap-2">
        <Button type="submit" variant="primary" size="sm" loading={isSaving} className="flex-1">
          {!isSaving && <Save className="w-4 h-4" aria-hidden="true" />}
          <span>Aplicar</span>
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          iconOnly
          onClick={onClose}
          aria-label="Cerrar ajuste de cuota"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </Button>
      </div>
      {error && (
        <div role="alert" className="md:col-span-6 flex items-center gap-2 text-xs text-relic-danger">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}
    </form>
  );
};
