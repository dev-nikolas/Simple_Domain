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
      className="p-4 border-b border-[#232736] bg-[#10131d] grid grid-cols-1 md:grid-cols-5 gap-3 items-end"
    >
      <div>
        <label className="block text-[10px] uppercase text-cyan-300 mb-1">Ajustar cuota a</label>
        <div
          className="px-2.5 py-1.5 rounded bg-[#050508] border border-[#232736] text-xs text-gray-200 truncate"
          title={user.email}
        >
          {user.email}
        </div>
      </div>
      <div>
        <label className="block text-[10px] uppercase text-cyan-300 mb-1">Delta Tokens (+/-)</label>
        <input
          type="number"
          required
          value={deltaTokens}
          onChange={(e) => setDeltaTokens(e.target.value)}
          placeholder="50000 o -10000"
          className="w-full bg-[#050508] border border-[#232736] rounded px-2.5 py-1.5 text-xs text-white outline-none focus:border-cyan-400/60"
        />
      </div>
      <div className="md:col-span-2">
        <label className="block text-[10px] uppercase text-cyan-300 mb-1">Motivo</label>
        <div className="flex items-center gap-2">
          <input
            type="text"
            required
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Motivo del ajuste (ej. bono, corrección)"
            className="flex-1 bg-[#050508] border border-[#232736] rounded px-2.5 py-1.5 text-xs text-white outline-none focus:border-cyan-400/60"
          />
          <label className="inline-flex items-center gap-1.5 text-[11px] text-gray-300 shrink-0 cursor-pointer">
            <input
              type="checkbox"
              checked={resetUsed}
              onChange={(e) => setResetUsed(e.target.checked)}
              className="accent-cyan-500"
            />
            <span>Reset uso</span>
          </label>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <button
          type="submit"
          disabled={isSaving}
          className="flex-1 px-3 py-1.5 rounded bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-50"
        >
          <Save className="w-3.5 h-3.5" />
          <span>{isSaving ? 'Aplicando...' : 'Aplicar'}</span>
        </button>
        <button
          type="button"
          onClick={onClose}
          className="px-2.5 py-1.5 rounded border border-[#232736] text-gray-400 hover:text-white text-xs"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </form>
  );
};
