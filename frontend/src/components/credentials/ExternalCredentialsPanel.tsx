import React, { useEffect, useState } from 'react';
import { Cloud, Key, Plus, ShieldCheck, Trash2 } from 'lucide-react';
import {
  createExternalCredential,
  deleteExternalCredential,
  listExternalCredentials,
} from '../../services/externalCredentialsApi';
import type { ExternalCredentialItem, ExternalProviderId } from '../../types/externalProviders';

interface ExternalCredentialsPanelProps {
  isLocalMode: boolean;
  hasToken: boolean;
}

const PROVIDERS: Array<{ id: ExternalProviderId; label: string }> = [
  { id: 'gemini', label: 'Google Gemini (BYOK)' },
  { id: 'qwen', label: 'Qwen / DashScope (BYOK)' },
  { id: 'openai_compatible', label: 'OpenAI-Compatible (BYOK)' },
  { id: 'aws_bedrock', label: 'AWS Bedrock' },
  { id: 'azure_openai', label: 'Azure OpenAI' },
];

const INPUT_CLS =
  'w-full rounded-xl bg-canvas border border-white/10 focus:border-accent-muted outline-none px-3.5 py-2 text-xs text-gray-100';

export const ExternalCredentialsPanel: React.FC<ExternalCredentialsPanelProps> = ({
  isLocalMode,
  hasToken,
}) => {
  const [items, setItems] = useState<ExternalCredentialItem[]>([]);
  const [provider, setProvider] = useState<ExternalProviderId>('gemini');
  const [label, setLabel] = useState('');
  const [secret, setSecret] = useState('');
  const [region, setRegion] = useState('');
  const [endpoint, setEndpoint] = useState('');
  const [deployment, setDeployment] = useState('');
  const [timeoutMs, setTimeoutMs] = useState(30000);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadItems = async () => {
    if (isLocalMode || !hasToken) return;
    setLoading(true);
    try {
      setItems(await listExternalCredentials());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron cargar credenciales externas');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadItems();
  }, [isLocalMode, hasToken]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await createExternalCredential({
        provider,
        label: label.trim() || provider,
        secret,
        region: region.trim(),
        endpoint: endpoint.trim(),
        deployment: deployment.trim(),
        timeoutMs,
      });
      setSecret('');
      setLabel('');
      await loadItems();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error guardando credencial externa');
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('¿Eliminar esta credencial externa?')) return;
    setError(null);
    try {
      await deleteExternalCredential(id);
      await loadItems();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo eliminar');
    }
  };

  return (
    <section className="rounded-2xl bg-surface border border-white/10 p-5 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3.5">
        <div className="flex items-center gap-2">
          <Cloud className="w-4 h-4 text-purple-400" />
          <div>
            <h2 className="text-sm font-semibold text-white">Credenciales de Proveedores Externos (BYOK / Cloud)</h2>
            <p className="text-[11px] text-gray-400">
              Cifradas con AES-256-GCM (enc:v2). Totalmente independientes de tus Llaves de acceso al Gateway (rlk_gw_*).
            </p>
          </div>
        </div>
        {loading && <span className="text-xs text-gray-400">Cargando…</span>}
      </div>

      {isLocalMode || !hasToken ? (
        <p className="text-xs text-gray-400">
          Inicia sesión en la nube para configurar credenciales personales BYOK o Cloud.
        </p>
      ) : (
        <>
          <form onSubmit={handleCreate} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <select
                value={provider}
                onChange={(e) => setProvider(e.target.value as ExternalProviderId)}
                className={INPUT_CLS}
              >
                {PROVIDERS.map((p) => (
                  <option key={p.id} value={p.id}>{p.label}</option>
                ))}
              </select>
              <input
                type="text"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="Etiqueta (ej. Gemini Producción)"
                className={INPUT_CLS}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="password"
                required
                value={secret}
                onChange={(e) => setSecret(e.target.value)}
                placeholder="API Key / Token del proveedor externo"
                className={INPUT_CLS}
              />
              <input
                type="number"
                min={1000}
                max={180000}
                value={timeoutMs}
                onChange={(e) => setTimeoutMs(Number(e.target.value) || 30000)}
                placeholder="Timeout (ms)"
                className={INPUT_CLS}
              />
            </div>

            {provider === 'aws_bedrock' && (
              <input
                type="text"
                required
                value={region}
                onChange={(e) => setRegion(e.target.value)}
                placeholder="Región AWS (ej. us-east-1)"
                className={INPUT_CLS}
              />
            )}

            {provider === 'azure_openai' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  required
                  value={endpoint}
                  onChange={(e) => setEndpoint(e.target.value)}
                  placeholder="Endpoint Azure (https://mi-recurso.openai.azure.com)"
                  className={INPUT_CLS}
                />
                <input
                  type="text"
                  required
                  value={deployment}
                  onChange={(e) => setDeployment(e.target.value)}
                  placeholder="Deployment (ej. gpt-4o)"
                  className={INPUT_CLS}
                />
              </div>
            )}

            {provider === 'openai_compatible' && (
              <input
                type="text"
                value={endpoint}
                onChange={(e) => setEndpoint(e.target.value)}
                placeholder="Endpoint personalizado opcional (https://...)"
                className={INPUT_CLS}
              />
            )}

            {error && (
              <div className="rounded-xl border border-red-500/30 bg-red-950/30 p-2.5 text-xs text-red-200">
                {error}
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="submit"
                className="px-4 py-2 rounded-full bg-accent-muted hover:bg-accent text-white text-xs font-medium flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Guardar credencial cifrada</span>
              </button>
            </div>
          </form>

          <div className="space-y-2 pt-2 border-t border-white/10">
            {items.length === 0 ? (
              <p className="text-xs text-gray-400">Sin credenciales externas registradas.</p>
            ) : (
              items.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-canvas border border-white/10 px-3.5 py-2.5 text-xs"
                >
                  <div className="space-y-0.5">
                    <div className="font-medium text-white flex items-center gap-2">
                      <Key className="w-3.5 h-3.5 text-purple-300" />
                      <span>{item.label}</span>
                      <span className="px-2 py-0.5 rounded-full bg-white/5 text-[10px] font-mono text-gray-300">
                        {item.provider}
                      </span>
                      <code className="text-[11px] font-mono text-emerald-300">{item.maskedHint}</code>
                    </div>
                    <div className="text-[11px] text-gray-400 flex items-center gap-2">
                      <ShieldCheck className="w-3 h-3 text-emerald-400" />
                      <span>Cifrada enc:v2 · Timeout {item.timeoutMs} ms</span>
                      {item.region && <span>· {item.region}</span>}
                      {item.deployment && <span>· {item.deployment}</span>}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDelete(item.id)}
                    className="px-3 py-1.5 rounded-full bg-surface-elevated hover:bg-red-950/50 border border-white/10 text-red-300 text-[11px] flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Eliminar</span>
                  </button>
                </div>
              ))
            )}
          </div>
        </>
      )}
    </section>
  );
};
