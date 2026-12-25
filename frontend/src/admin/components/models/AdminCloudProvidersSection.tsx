import React, { useEffect, useState } from 'react';
import { Cloud, Save, ShieldCheck, Trash2 } from 'lucide-react';
import { deleteCloudProvider, listCloudProviders, upsertCloudProvider } from '../../../services/externalCredentialsApi';
import type { CloudProviderConfigItem, ExternalProviderId } from '../../../types/externalProviders';
import { confirmDialog } from '../../../components/ui/confirmDialog';

const CORPORATE_PROVIDERS: Array<{ id: ExternalProviderId; label: string }> = [
  { id: 'aws_bedrock', label: 'AWS Bedrock' },
  { id: 'azure_openai', label: 'Azure OpenAI' },
  { id: 'gemini', label: 'Google Gemini (Global)' },
  { id: 'qwen', label: 'Qwen / DashScope (Global)' },
  { id: 'openai_compatible', label: 'OpenAI-Compatible (Global)' },
];

const INPUT_CLS =
  'w-full rounded-xl bg-canvas border border-white/10 focus:border-relic-accent outline-none px-3.5 py-2 text-xs text-gray-100';

export const AdminCloudProvidersSection: React.FC = () => {
  const [configs, setConfigs] = useState<CloudProviderConfigItem[]>([]);
  const [provider, setProvider] = useState<ExternalProviderId>('aws_bedrock');
  const [secret, setSecret] = useState('');
  const [secondarySecret, setSecondarySecret] = useState('');
  const [region, setRegion] = useState('us-east-1');
  const [endpoint, setEndpoint] = useState('');
  const [deployment, setDeployment] = useState('');
  const [timeoutMs, setTimeoutMs] = useState(30000);
  const [monthlyLimit, setMonthlyLimit] = useState('');
  const [enabled, setEnabled] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const load = async () => {
    try {
      setConfigs(await listCloudProviders());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron cargar proveedores cloud');
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavedMsg(null);
    try {
      await upsertCloudProvider(provider, {
        enabled,
        secret: secret.trim() || undefined,
        secondarySecret: secondarySecret.trim() || undefined,
        region: region.trim(),
        endpoint: endpoint.trim(),
        deployment: deployment.trim(),
        timeoutMs,
        monthlyTokenLimit: monthlyLimit ? Number(monthlyLimit) : null,
      });
      setSecret('');
      setSecondarySecret('');
      setSavedMsg(`Proveedor ${provider} guardado de forma cifrada.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error guardando proveedor');
    }
  };

  const handleDelete = async (p: ExternalProviderId) => {
    const confirmed = await confirmDialog({
      title: 'Eliminar proveedor',
      message: `¿Eliminar configuración de ${p}?`,
      confirmLabel: 'Eliminar',
      tone: 'danger',
    });
    if (!confirmed) return;
    await deleteCloudProvider(p);
    await load();
  };

  return (
    <section className="rounded-2xl bg-surface border border-white/10 p-5 sm:p-6 space-y-4">
      <div className="flex items-center justify-between border-b border-white/10 pb-3">
        <div className="flex items-center gap-2">
          <Cloud className="w-4 h-4 text-purple-400" />
          <div>
            <h2 className="text-sm font-semibold text-white">Proveedores Cloud Corporativos (AWS Bedrock / Azure OpenAI / Global)</h2>
            <p className="text-xs text-gray-400">Credenciales cifradas en Control Plane, separadas de tus claves personales de acceso al gateway.</p>
          </div>
        </div>
      </div>

      <form onSubmit={handleSave} className="space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <select value={provider} onChange={(e) => setProvider(e.target.value as ExternalProviderId)} className={INPUT_CLS}>
            {CORPORATE_PROVIDERS.map((p) => (
              <option key={p.id} value={p.id}>{p.label}</option>
            ))}
          </select>
          <input type="password" value={secret} onChange={(e) => setSecret(e.target.value)} placeholder="Access Key / API Key" className={INPUT_CLS} />
          <input type="password" value={secondarySecret} onChange={(e) => setSecondarySecret(e.target.value)} placeholder="Secret secundario (AWS Secret, opcional)" className={INPUT_CLS} />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
          <input type="text" value={region} onChange={(e) => setRegion(e.target.value)} placeholder="Región (ej. us-east-1)" className={INPUT_CLS} />
          <input type="text" value={endpoint} onChange={(e) => setEndpoint(e.target.value)} placeholder="Endpoint Azure / Custom" className={INPUT_CLS} />
          <input type="text" value={deployment} onChange={(e) => setDeployment(e.target.value)} placeholder="Deployment Azure" className={INPUT_CLS} />
          <input type="number" value={monthlyLimit} onChange={(e) => setMonthlyLimit(e.target.value)} placeholder="Límite tokens/mes" className={INPUT_CLS} />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex items-center gap-2 text-xs text-gray-300 cursor-pointer">
            <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} className="accent-accent-muted" />
            <span>Habilitado</span>
          </label>
          <div className="flex items-center gap-2">
            <input type="number" min={1000} max={180000} value={timeoutMs} onChange={(e) => setTimeoutMs(Number(e.target.value) || 30000)} className="w-28 rounded-xl bg-canvas border border-white/10 px-2.5 py-1.5 text-xs font-mono text-gray-100" />
            <span className="text-xs text-gray-400">ms</span>
            <button type="submit" className="px-4 py-2 rounded-full bg-relic-accent hover:bg-relic-accent-hover text-relic-accent-fg text-xs font-medium flex items-center gap-1.5 cursor-pointer">
              <Save className="w-3.5 h-3.5" />
              <span>Guardar proveedor</span>
            </button>
          </div>
        </div>
      </form>

      {error && <div className="rounded-xl border border-red-500/30 bg-red-950/30 p-2.5 text-xs text-red-200">{error}</div>}
      {savedMsg && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/30 p-2.5 text-xs text-emerald-200 flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 shrink-0" />
          <span>{savedMsg}</span>
        </div>
      )}

      {configs.length > 0 && (
        <div className="space-y-2 pt-2 border-t border-white/10">
          {configs.map((c) => (
            <div key={c.provider} className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-canvas border border-white/10 px-3.5 py-2.5 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-white">{c.provider}</span>
                <code className="text-xs font-mono text-emerald-300">{c.maskedHint}</code>
                <span className={`px-2 py-0.5 rounded-full text-xs ${c.enabled ? 'bg-emerald-500/15 text-emerald-300' : 'bg-gray-500/20 text-gray-400'}`}>
                  {c.enabled ? 'Activo' : 'Inactivo'}
                </span>
                {c.region && <span className="text-gray-400">{c.region}</span>}
                {c.deployment && <span className="text-gray-400">{c.deployment}</span>}
              </div>
              <button type="button" onClick={() => void handleDelete(c.provider)} className="px-2.5 py-1 rounded-full bg-surface-elevated text-red-300 text-xs flex items-center gap-1 cursor-pointer">
                <Trash2 className="w-3 h-3" />
                <span>Quitar</span>
              </button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
