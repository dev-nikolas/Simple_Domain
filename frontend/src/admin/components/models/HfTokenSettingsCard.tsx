import React, { useEffect, useState } from 'react';
import { KeyRound, Loader2, Save, Trash2 } from 'lucide-react';
import { buildApiUrl } from '../../../config/endpoints';
import { getStoredToken } from '../../../services/controlPlaneAuth';

export const HfTokenSettingsCard: React.FC = () => {
  const [configured, setConfigured] = useState<boolean>(false);
  const [maskedToken, setMaskedToken] = useState<string | null>(null);
  const [source, setSource] = useState<string>('none');
  const [tokenInput, setTokenInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setErr(null);
    try {
      const auth = getStoredToken();
      const res = await fetch(buildApiUrl('/v1/models/hf-config'), {
        cache: 'no-store',
        headers: auth ? { Authorization: `Bearer ${auth}` } : undefined,
      });
      if (res.ok) {
        const data = await res.json();
        setConfigured(Boolean(data.configured));
        setMaskedToken(data.maskedToken || null);
        setSource(String(data.source || 'none'));
      } else {
        setErr(`No se pudo leer la configuración HF (HTTP ${res.status}).`);
      }
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : 'No se pudo leer la configuración HF.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void load(); }, []);

  const save = async () => {
    const clean = tokenInput.trim();
    if (!clean) { setErr('Ingresa un token de Hugging Face.'); return; }
    setSaving(true); setErr(null); setMsg(null);
    try {
      const auth = getStoredToken();
      const res = await fetch(buildApiUrl('/v1/models/hf-config'), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...(auth ? { Authorization: `Bearer ${auth}` } : {}) },
        body: JSON.stringify({ hfToken: clean }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      setConfigured(Boolean(data.configured));
      setMaskedToken(data.maskedToken || null);
      setSource(String(data.source || 'stored'));
      setTokenInput('');
      setMsg('Token de Hugging Face guardado. Se usará automáticamente en búsquedas/descargas.');
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : 'No se pudo guardar el token.');
    } finally {
      setSaving(false);
    }
  };

  const clear = async () => {
    setSaving(true); setErr(null); setMsg(null);
    try {
      const auth = getStoredToken();
      const res = await fetch(buildApiUrl('/v1/models/hf-config'), {
        method: 'DELETE',
        headers: auth ? { Authorization: `Bearer ${auth}` } : undefined,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      setConfigured(false); setMaskedToken(null); setSource('none'); setTokenInput('');
      setMsg('Token de Hugging Face eliminado.');
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : 'No se pudo eliminar el token.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="p-4 rounded-2xl bg-surface border border-white/10 space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-white">
          <KeyRound className="w-4 h-4 text-relic-muted" />
          <span>Token de Hugging Face</span>
        </div>
        <span className={`text-xs px-2 py-0.5 rounded-full border ${configured ? 'text-emerald-300 border-emerald-500/30 bg-emerald-950/30' : 'text-gray-400 border-white/10 bg-surface-elevated'}`}>
          {loading ? 'Cargando…' : configured ? `Activo (${maskedToken || source})` : 'Sin token (modo público)'}
        </span>
      </div>
      <p className="text-xs text-gray-400">Se guarda en la configuración del servidor y se usa automáticamente para búsquedas/inspección/descargas en Hugging Face (modelos gated o mayor límite de tasa). No se muestra el token completo.</p>
      <div className="flex flex-col sm:flex-row gap-2">
        <input
          type="password"
          value={tokenInput}
          onChange={(e) => setTokenInput(e.target.value)}
          placeholder={configured ? 'Nuevo token (dejar vacío para conservar)' : 'hf_...'}
          className="flex-1 px-3 py-2 rounded-xl bg-canvas border border-white/10 focus:border-relic-accent text-xs text-gray-200 outline-none transition-colors"
          autoComplete="off"
        />
        <button type="button" onClick={save} disabled={saving || loading} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-relic-accent hover:bg-relic-accent-hover text-relic-accent-fg text-xs font-medium disabled:opacity-50">
          {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />} Guardar
        </button>
        {configured && (
          <button type="button" onClick={clear} disabled={saving || loading} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-surface-elevated hover:bg-surface-hover border border-white/10 text-gray-200 text-xs font-medium disabled:opacity-50">
            <Trash2 className="w-3.5 h-3.5" /> Quitar
          </button>
        )}
      </div>
      {msg && <div className="text-xs text-emerald-300">{msg}</div>}
      {err && <div className="text-xs text-danger-soft">{err}</div>}
    </div>
  );
};

export default HfTokenSettingsCard;
