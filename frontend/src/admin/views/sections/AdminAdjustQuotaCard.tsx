import React, { useEffect, useState } from 'react';
import { Save, X } from 'lucide-react';
import { AdjustUserQuotaPayload, ControlPlaneUser } from '../../../services/controlPlaneService';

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
      className="p-4 border-b border-white/10 bg-surface-raised grid grid-cols-1 md:grid-cols-6 gap-3 items-end"
    >
      <div>
        <label className="block text-[11px] font-medium text-gray-300 mb-1">Usuario</label>
        <div
          className="px-3 py-2 rounded-xl bg-canvas border border-white/10 text-xs font-mono text-gray-200 truncate"
          title={user.email}
        >
          {user.email}
        </div>
      </div>
      <div>
        <label className="block text-[11px] font-medium text-gray-300 mb-1">Límite de tokens</label>
        <input
          type="number"
          min={0}
          disabled={unlimited}
          value={tokenLimit}
          onChange={(e) => setTokenLimit(e.target.value)}
          placeholder="Ilimitado"
          className="w-full bg-canvas border border-white/10 rounded-xl px-3 py-2 text-xs font-mono text-white outline-none focus:border-accent transition-colors disabled:opacity-50"
        />
      </div>
      <div>
        <label className="block text-[11px] font-medium text-gray-300 mb-1">Modo</label>
        <label className="flex items-center gap-2 px-3 py-2 rounded-xl bg-canvas border border-white/10 text-xs text-gray-200 cursor-pointer">
          <input
            type="checkbox"
            checked={unlimited}
            onChange={(e) => setUnlimited(e.target.checked)}
            className="accent-accent"
          />
          <span>Ilimitado</span>
        </label>
      </div>
      <div>
        <label className="block text-[11px] font-medium text-gray-300 mb-1">Motivo</label>
        <input
          type="text"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Opcional"
          className="w-full bg-canvas border border-white/10 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-accent transition-colors"
        />
      </div>
      <div>
        <label className="block text-[11px] font-medium text-gray-300 mb-1">Consumo</label>
        <label className="flex items-center gap-2 px-3 py-2 rounded-xl bg-canvas border border-white/10 text-xs text-gray-200 cursor-pointer">
          <input
            type="checkbox"
            checked={resetUsed}
            onChange={(e) => setResetUsed(e.target.checked)}
            className="accent-accent"
          />
          <span>Reiniciar uso</span>
        </label>
      </div>
      <div className="flex items-center gap-2">
        <button
          type="submit"
          disabled={isSaving}
          className="flex-1 px-4 py-2 rounded-full bg-accent-muted hover:bg-accent text-white text-xs font-medium flex items-center justify-center gap-1.5 disabled:opacity-50 transition-all duration-200 cursor-pointer"
        >
          <Save className="w-3.5 h-3.5" />
          <span>{isSaving ? 'Aplicando...' : 'Aplicar'}</span>
        </button>
        <button
          type="button"
          onClick={onClose}
          className="p-2 rounded-full bg-surface-elevated hover:bg-surface-hover border border-white/10 text-gray-300 hover:text-white text-xs transition-all duration-200 cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
      {error && (
        <div className="md:col-span-6 text-xs text-danger-soft">{error}</div>
      )}
    </form>
  );
};
