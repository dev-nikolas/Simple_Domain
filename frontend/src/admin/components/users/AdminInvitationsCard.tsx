import React, { useEffect, useState } from 'react';
import { Check, Copy, MailPlus, Trash2 } from 'lucide-react';
import { createInvitation, listInvitations, revokeInvitation } from '../../../services/rbacAndAuditApi';
import type { RbacRole, UserInvitationItem } from '../../../types/rbacAndAudit';

const INPUT_CLS =
  'w-full rounded-xl bg-canvas border border-white/10 focus:border-accent-muted outline-none px-3.5 py-2 text-xs text-gray-100';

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
    if (!window.confirm('¿Revocar esta invitación?')) return;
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
    <section className="rounded-2xl bg-surface border border-white/10 p-5 space-y-4">
      <div className="flex items-center gap-2 border-b border-white/10 pb-3">
        <MailPlus className="w-4 h-4 text-accent-soft" />
        <div>
          <h2 className="text-sm font-semibold text-white">Invitaciones Empresariales (un solo uso)</h2>
          <p className="text-[11px] text-gray-400">Permite activar cuentas sin abrir el registro público en modo privado.</p>
        </div>
      </div>

      <form onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 items-center">
        <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="correo@empresa.com" className={`${INPUT_CLS} sm:col-span-2`} />
        <select value={role} onChange={(e) => setRole(e.target.value as RbacRole)} className={INPUT_CLS}>
          <option value="user">user (solo lectura)</option>
          <option value="operator">operator (lectura + escritura)</option>
          <option value="admin">admin</option>
        </select>
        <div className="flex items-center justify-between gap-2">
          <label className="inline-flex items-center gap-1.5 text-xs text-gray-300 cursor-pointer">
            <input type="checkbox" checked={cloudAccess} onChange={(e) => setCloudAccess(e.target.checked)} className="accent-accent-muted" />
            <span>Cloud</span>
          </label>
          <button type="submit" className="px-4 py-2 rounded-full bg-accent-muted hover:bg-accent text-white text-xs font-medium cursor-pointer">
            Invitar
          </button>
        </div>
      </form>

      {inviteTokenOnce && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/30 p-3 space-y-2 text-xs">
          <div className="text-emerald-300 font-medium">Enlace de invitación (solo se muestra una vez):</div>
          <div className="flex items-center gap-2">
            <code className="flex-1 bg-canvas px-3 py-1.5 rounded-lg text-white font-mono break-all">
              {`${window.location.origin}/login?invite=${inviteTokenOnce}`}
            </code>
            <button type="button" onClick={() => void handleCopy()} className="px-3 py-1.5 rounded-lg bg-surface-elevated border border-white/10 text-gray-200 flex items-center gap-1 cursor-pointer">
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copiado' : 'Copiar'}</span>
            </button>
          </div>
        </div>
      )}

      {error && <div className="text-xs text-red-300">{error}</div>}

      {items.length > 0 && (
        <div className="space-y-2 pt-2 border-t border-white/10">
          {items.map((inv) => (
            <div key={inv.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-canvas border border-white/10 px-3.5 py-2 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-white font-medium">{inv.email}</span>
                <span className="px-2 py-0.5 rounded-full bg-white/5 font-mono text-[10px] text-gray-300">{inv.role}</span>
                {inv.usedAt && <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 text-[10px]">Usada</span>}
                {inv.revokedAt && <span className="px-2 py-0.5 rounded-full bg-red-500/15 text-red-300 text-[10px]">Revocada</span>}
                {!inv.usedAt && !inv.revokedAt && (
                  <span className="text-[11px] text-gray-400">Expira: {new Date(inv.expiresAt).toLocaleDateString()}</span>
                )}
              </div>
              {!inv.usedAt && !inv.revokedAt && (
                <button type="button" onClick={() => void handleRevoke(inv.id)} className="px-2.5 py-1 rounded-full bg-surface-elevated text-red-300 text-[11px] flex items-center gap-1 cursor-pointer">
                  <Trash2 className="w-3 h-3" />
                  <span>Revocar</span>
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
