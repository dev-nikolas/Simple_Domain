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
  const [deltaTokens, setDeltaTokens] = useState('50000');
  const [reason, setReason] = useState('');
  const [resetUsed, setResetUsed] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState(makeIdempotencyKey);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    setDeltaTokens('50000');
    setReason('');
    setResetUsed(false);
    setIdempotencyKey(makeIdempotencyKey());
  }, [user.id]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedDelta = Number(deltaTokens);
    if (Number.isNaN(parsedDelta) || (parsedDelta === 0 && !resetUsed)) return;
    setIsSaving(true);
    const ok = await onAdjustQuota(user, {
      deltaTokens: parsedDelta,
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
      className="p-4 border-b border-white/10 bg-[#171a22] grid grid-cols-1 md:grid-cols-5 gap-3 items-end"
    >
      <div>
        <label className="block text-[11px] font-medium text-gray-300 mb-1">Ajustar cuota a</label>
        <div
          className="px-3 py-2 rounded-xl bg-[#0d0e11] border border-white/10 text-xs font-mono text-gray-200 truncate"
          title={user.email}
        >
          {user.email}
        </div>
      </div>
      <div>
        <label className="block text-[11px] font-medium text-gray-300 mb-1">Delta Tokens (+/-)</label>
        <input
          type="number"
          required
          value={deltaTokens}
          onChange={(e) => setDeltaTokens(e.target.value)}
          placeholder="50000 o -10000"
          className="w-full bg-[#0d0e11] border border-white/10 rounded-xl px-3 py-2 text-xs font-mono text-white outline-none focus:border-[#b83244] transition-colors"
        />
      </div>
      <div className="md:col-span-2">
        <label className="block text-[11px] font-medium text-gray-300 mb-1">Motivo</label>
        <div className="flex items-center gap-2.5">
          <input
            type="text"
            required
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Motivo del ajuste (ej. bono, corrección)"
            className="flex-1 bg-[#0d0e11] border border-white/10 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-[#b83244] transition-colors"
          />
          <label className="inline-flex items-center gap-1.5 text-xs text-gray-300 shrink-0 cursor-pointer">
            <input
              type="checkbox"
              checked={resetUsed}
              onChange={(e) => setResetUsed(e.target.checked)}
              className="accent-[#b83244]"
            />
            <span>Reset uso</span>
          </label>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <button
          type="submit"
          disabled={isSaving}
          className="flex-1 px-4 py-2 rounded-full bg-[#9e2a3b] hover:bg-[#b83244] text-white text-xs font-medium flex items-center justify-center gap-1.5 disabled:opacity-50 transition-all duration-200 cursor-pointer"
        >
          <Save className="w-3.5 h-3.5" />
          <span>{isSaving ? 'Aplicando...' : 'Aplicar'}</span>
        </button>
        <button
          type="button"
          onClick={onClose}
          className="p-2 rounded-full bg-[#1a1d24] hover:bg-[#222630] border border-white/10 text-gray-300 hover:text-white text-xs transition-all duration-200 cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </form>
  );
};
