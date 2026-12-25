import React, { useEffect, useState } from 'react';
import { Check, Copy, KeyRound, Plus, ShieldAlert, Trash2 } from 'lucide-react';
import { createGatewayKey, listGatewayKeys, revokeGatewayKey } from '../../services/gatewayKeysApi';
import type { GatewayApiKeyItem } from '../../types/connection';
import { CARD_CLS, INPUT_CLS } from './useUserConfig';
import { confirmDialog } from '../../components/ui/confirmDialog';

interface UserGatewayKeysSectionProps {
  isLocalMode: boolean;
  hasToken: boolean;
}

export const UserGatewayKeysSection: React.FC<UserGatewayKeysSectionProps> = ({
  isLocalMode,
  hasToken,
}) => {
  const [keys, setKeys] = useState<GatewayApiKeyItem[]>([]);
  const [newName, setNewName] = useState('');
  const [plainKeyOnce, setPlainKeyOnce] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadKeys = async () => {
    if (isLocalMode || !hasToken) return;
    setLoading(true);
    try {
      setKeys(await listGatewayKeys());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron cargar las llaves');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadKeys();
  }, [isLocalMode, hasToken]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const created = await createGatewayKey(newName.trim() || 'Mi cliente local');
      setPlainKeyOnce(created.plainKey);
      setNewName('');
      await loadKeys();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo crear la llave');
    }
  };

  const handleRevoke = async (id: string) => {
    const confirmed = await confirmDialog({
      title: 'Revocar clave',
      message: '¿Revocar esta clave personal de acceso al gateway?',
      confirmLabel: 'Revocar',
      tone: 'danger',
    });
    if (!confirmed) return;
    setError(null);
    try {
      await revokeGatewayKey(id);
      await loadKeys();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo revocar la llave');
    }
  };

  const handleCopy = async () => {
    if (!plainKeyOnce) return;
    await navigator.clipboard.writeText(plainKeyOnce);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <section className={`${CARD_CLS} space-y-4`}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3.5">
        <div className="flex items-center gap-2">
          <KeyRound className="w-4 h-4 text-relic-muted" />
          <div>
            <h2 className="text-sm font-semibold text-white">Claves personales de acceso al gateway</h2>
            <p className="text-xs text-gray-400">
              Exclusivas para autenticar tus clientes locales o Docker contra el Gateway. No son claves Cloud/BYOK.
            </p>
          </div>
        </div>
        {loading && <span className="text-xs text-gray-400">Cargando…</span>}
      </div>

      {isLocalMode || !hasToken ? (
        <p className="text-xs text-gray-400">
          Inicia sesión en la nube para generar y administrar llaves de acceso al Gateway.
        </p>
      ) : (
        <>
          <form onSubmit={handleCreate} className="flex flex-wrap gap-2">
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Ej. Docker Laptop o Script CI"
              className={`${INPUT_CLS} flex-1 min-w-[200px] px-3.5 py-2`}
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-full bg-relic-accent hover:bg-relic-accent-hover text-relic-accent-fg text-xs font-medium flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Crear llave</span>
            </button>
          </form>

          {plainKeyOnce && (
            <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/30 p-3.5 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-300">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>Guarda esta llave ahora: solo se muestra una vez.</span>
              </div>
              <div className="flex items-center gap-2">
                <code className="flex-1 text-xs font-mono text-white bg-canvas px-3 py-2 rounded-lg break-all">
                  {plainKeyOnce}
                </code>
                <button
                  type="button"
                  onClick={() => void handleCopy()}
                  className="px-3 py-2 rounded-lg bg-surface-elevated border border-white/10 text-xs text-gray-200 hover:text-white flex items-center gap-1 cursor-pointer"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? 'Copiada' : 'Copiar'}</span>
                </button>
              </div>
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-red-500/30 bg-red-950/30 p-3 text-xs text-red-200">
              {error}
            </div>
          )}

          <div className="space-y-2">
            {keys.length === 0 ? (
              <p className="text-xs text-gray-400">Aún no has creado llaves de acceso al Gateway.</p>
            ) : (
              keys.map((k) => (
                <div
                  key={k.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-canvas border border-white/10 px-3.5 py-2.5 text-xs"
                >
                  <div className="space-y-0.5">
                    <div className="font-medium text-white flex items-center gap-2">
                      <span>{k.name}</span>
                      <code className="text-xs font-mono text-gray-300">{k.keyPrefix}…</code>
                      {k.revokedAt && (
                        <span className="px-2 py-0.5 rounded-full bg-red-500/15 text-red-300 text-xs">
                          Revocada
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-gray-400">
                      Creada: {new Date(k.createdAt).toLocaleDateString()}
                      {k.lastUsedAt ? ` · Último uso: ${new Date(k.lastUsedAt).toLocaleDateString()}` : ''}
                    </div>
                  </div>
                  {!k.revokedAt && (
                    <button
                      type="button"
                      onClick={() => void handleRevoke(k.id)}
                      className="px-3 py-1.5 rounded-full bg-surface-elevated hover:bg-red-950/50 border border-white/10 text-red-300 text-xs flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Revocar</span>
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </>
      )}
    </section>
  );
};
