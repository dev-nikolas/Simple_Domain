import React, { useEffect, useState } from 'react';
import { Gauge, Loader2, Save } from 'lucide-react';
import { buildApiUrl } from '../../../config/endpoints';
import { getStoredToken } from '../../../services/controlPlaneAuth';

type Cfg = {
  profile?: 'conservative'|'balanced'|'max'|'custom';
  ram_budget_mode: 'auto'|'pct'|'mb';
  ram_budget_pct: number;
  ram_budget_mb: number;
  ram_reserve_mb: number;
  allow_swap_spill: boolean;
  max_inference_threads: number;
  power_profile: 'power_saver'|'balanced'|'performance';
  max_prefill_chunk_tokens: number;
  max_context_tokens: number;
  disk_min_free_gb: number;
  enforce_mode: 'warn'|'block';
};

const PROFILE_PRESETS: Record<string, Partial<Cfg>> = {
  conservative: { profile: 'conservative', ram_budget_mode: 'pct', ram_budget_pct: 50, ram_budget_mb: 6144, ram_reserve_mb: 4096, allow_swap_spill: false, max_inference_threads: 2, power_profile: 'power_saver', max_prefill_chunk_tokens: 16, max_context_tokens: 2048, enforce_mode: 'warn' },
  balanced: { profile: 'balanced', ram_budget_mode: 'pct', ram_budget_pct: 70, ram_budget_mb: 8192, ram_reserve_mb: 2048, allow_swap_spill: false, max_inference_threads: 2, power_profile: 'balanced', max_prefill_chunk_tokens: 32, max_context_tokens: 4096, enforce_mode: 'warn' },
  max: { profile: 'max', ram_budget_mode: 'auto', ram_budget_pct: 90, ram_budget_mb: 65536, ram_reserve_mb: 1536, allow_swap_spill: false, max_inference_threads: 4, power_profile: 'performance', max_prefill_chunk_tokens: 64, max_context_tokens: 4096, enforce_mode: 'warn' },
};

export const ResourceBudgetCard: React.FC = () => {
  const [cfg, setCfg] = useState<Cfg | null>(null);
  const [host, setHost] = useState<any>(null);
  const [effective, setEffective] = useState<any>(null);
  const [runtime, setRuntime] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const load = async () => {
    setLoading(true); setErr(null);
    try {
      const auth = getStoredToken();
      const res = await fetch(buildApiUrl('/v1/models/resource-config'), { cache: 'no-store', headers: auth ? { Authorization: `Bearer ${auth}` } : undefined });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error?.message || `HTTP ${res.status}`);
      setCfg(data.config); setHost(data.host); setEffective(data.effective); setRuntime(data.runtime ?? null);
    } catch (e: unknown) { setErr(e instanceof Error ? e.message : 'No se pudo cargar la configuración.'); }
    finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, []);

  const save = async () => {
    if (!cfg) return;
    setSaving(true); setErr(null); setMsg(null);
    try {
      const auth = getStoredToken();
      const res = await fetch(buildApiUrl('/v1/models/resource-config'), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...(auth ? { Authorization: `Bearer ${auth}` } : {}) },
        body: JSON.stringify(cfg),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error?.message || (data?.error?.details || []).join(', ') || `HTTP ${res.status}`);
      setCfg(data.config); setHost(data.host); setEffective(data.effective); setRuntime(data.runtime ?? null);
      setMsg('Presupuesto guardado. Se aplica en próximas descargas/activaciones (load boundary).');
    } catch (e: unknown) { setErr(e instanceof Error ? e.message : 'No se pudo guardar.'); }
    finally { setSaving(false); }
  };

  const set = (k: keyof Cfg, v: any) => setCfg((c) => c ? ({ ...c, [k]: v, profile: k === 'profile' ? v : 'custom' }) : c);
  const applyProfile = (id: string) => {
    const preset = PROFILE_PRESETS[id];
    if (!preset) { set('profile', 'custom' as any); return; }
    setCfg((c) => c ? ({ ...c, ...preset }) : c);
  };

  return (
    <div className="p-4 rounded-2xl bg-surface border border-white/10 space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-white">
          <Gauge className="w-4 h-4 text-relic-muted" />
          <span>Presupuesto de recursos (modelos/inferencia)</span>
        </div>
        <button type="button" onClick={save} disabled={saving || loading || !cfg} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-relic-accent hover:bg-relic-accent-hover text-relic-accent-fg text-xs font-medium disabled:opacity-50">
          {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />} Guardar
        </button>
      </div>

      {host && effective && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
          <div className="p-2 rounded-xl bg-canvas border border-white/10 text-gray-300">
            <div className="text-gray-500 mb-1">Host (real)</div>
            <div>RAM: {host.ram_available_mb} MB disp / {host.ram_total_mb} MB total</div>
            <div>Swap: {host.swap_free_mb ?? 'N/D'} / {host.swap_total_mb ?? 'N/D'} MB</div>
            <div>CPU: {host.cpu_cores} vCPU · Disco libre: {host.disk_free_gb ?? 'N/D'} GB</div>
          </div>
          <div className="p-2 rounded-xl bg-canvas border border-white/10 text-gray-300">
            <div className="text-gray-500 mb-1">Límite efectivo (aplicado)</div>
            <div>RAM modelos: <span className="text-white font-medium">{effective.ram_effective_mb} MB</span> <span className="text-gray-500">({effective.ram_limit_reason})</span></div>
            <div className="text-gray-500">{effective.ram_budget_explanation}</div>
            <div>Hilos: <span className="text-white font-medium">{effective.threads_effective}</span> ({effective.threads_limit_reason})</div>
          </div>
        </div>
      )}

      {cfg && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs">
          <label className="space-y-1 text-gray-300 sm:col-span-2 lg:col-span-3"><span>Perfil de recursos</span>
            <div className="flex flex-wrap gap-2">
              {([
                ['conservative', 'Conservador', 'Reserva más RAM para el sistema'],
                ['balanced', 'Balanceado', 'Buen equilibrio para uso diario'],
                ['max', 'Máximo', 'Usa lo que necesite del equipo'],
                ['custom', 'Personalizado', 'Ajuste manual'],
              ] as const).map(([id, label, hint]) => (
                <button key={id} type="button" onClick={() => applyProfile(id)}
                  className={`px-3 py-2 rounded-xl border text-left transition-colors ${(cfg.profile || 'balanced') === id ? 'bg-relic-accent/15 border-relic-accent/60 text-white' : 'bg-canvas border-white/10 text-gray-300 hover:border-white/25'}`}>
                  <div className="font-medium">{label}</div>
                  <div className="text-[10px] text-gray-500">{hint}</div>
                </button>
              ))}
            </div>
          </label>

          <label className="space-y-1 text-gray-300"><span>Modo RAM</span>
            <select value={cfg.ram_budget_mode} onChange={e=>set('ram_budget_mode', e.target.value as any)} className="w-full px-2 py-2 rounded-xl bg-canvas border border-white/10 text-gray-200">
              <option value="auto">Auto (usar lo disponible)</option>
              <option value="pct">% del total</option>
              <option value="mb">MB fijos</option>
            </select>
          </label>
          <label className="space-y-1 text-gray-300"><span>RAM budget % (deseo)</span>
            <input type="number" min={10} max={95} value={cfg.ram_budget_pct} onChange={e=>set('ram_budget_pct', Number(e.target.value))} disabled={cfg.ram_budget_mode !== 'pct'} className="w-full px-2 py-2 rounded-xl bg-canvas border border-white/10 text-gray-200 disabled:opacity-40" />
          </label>
          <label className="space-y-1 text-gray-300"><span>RAM budget MB (deseo)</span>
            <input type="number" min={512} value={cfg.ram_budget_mb} onChange={e=>set('ram_budget_mb', Number(e.target.value))} disabled={cfg.ram_budget_mode !== 'mb'} className="w-full px-2 py-2 rounded-xl bg-canvas border border-white/10 text-gray-200 disabled:opacity-40" />
          </label>
          <label className="space-y-1 text-gray-300"><span>Reserva RAM SO/servicios (MB)</span>
            <input type="number" min={512} value={cfg.ram_reserve_mb} onChange={e=>set('ram_reserve_mb', Number(e.target.value))} className="w-full px-2 py-2 rounded-xl bg-canvas border border-white/10 text-gray-200" />
          </label>
          <label className="space-y-1 text-gray-300"><span>Hilos máx. inferencia</span>
            <input type="number" min={1} max={256} value={cfg.max_inference_threads} onChange={e=>set('max_inference_threads', Number(e.target.value))} className="w-full px-2 py-2 rounded-xl bg-canvas border border-white/10 text-gray-200" />
          </label>
          <label className="space-y-1 text-gray-300"><span>Perfil energía</span>
            <select value={cfg.power_profile} onChange={e=>set('power_profile', e.target.value as any)} className="w-full px-2 py-2 rounded-xl bg-canvas border border-white/10 text-gray-200">
              <option value="power_saver">Ahorro</option><option value="balanced">Balanceado</option><option value="performance">Rendimiento</option>
            </select>
          </label>
          <label className="space-y-1 text-gray-300"><span>Max context tokens</span>
            <input type="number" min={256} value={cfg.max_context_tokens} onChange={e=>set('max_context_tokens', Number(e.target.value))} className="w-full px-2 py-2 rounded-xl bg-canvas border border-white/10 text-gray-200" />
          </label>
          <label className="space-y-1 text-gray-300"><span>Prefill chunk tokens</span>
            <input type="number" min={1} value={cfg.max_prefill_chunk_tokens} onChange={e=>set('max_prefill_chunk_tokens', Number(e.target.value))} className="w-full px-2 py-2 rounded-xl bg-canvas border border-white/10 text-gray-200" />
          </label>
          <label className="space-y-1 text-gray-300"><span>Disco mínimo libre (GB)</span>
            <input type="number" min={1} value={cfg.disk_min_free_gb} onChange={e=>set('disk_min_free_gb', Number(e.target.value))} className="w-full px-2 py-2 rounded-xl bg-canvas border border-white/10 text-gray-200" />
          </label>
          <label className="space-y-1 text-gray-300"><span>Modo al exceder</span>
            <select value={cfg.enforce_mode} onChange={e=>set('enforce_mode', e.target.value as any)} className="w-full px-2 py-2 rounded-xl bg-canvas border border-white/10 text-gray-200">
              <option value="warn">Avisar (recomendado)</option><option value="block">Bloquear</option>
            </select>
          </label>
          <label className="flex items-center gap-2 text-gray-300 pt-5"><input type="checkbox" checked={cfg.allow_swap_spill} onChange={e=>set('allow_swap_spill', e.target.checked)} /> Permitir spill a swap (no recomendado)</label>
        </div>
      )}

      {runtime && (
        <div className={`p-2 rounded-xl border text-xs ${runtime.online ? 'bg-canvas border-white/10 text-gray-300' : 'bg-canvas border-white/10 text-gray-500'}`}>
          <div className="text-gray-500 mb-1">Runtime RELIC (estado real reportado)</div>
          {!runtime.online && <div>Motor no disponible / sin respuesta de health.</div>}
          {runtime.online && !runtime.resources && <div>Motor online pero sin telemetría de recursos (versión antigua o no expuesta).</div>}
          {runtime.online && runtime.resources && (
            <div className="space-y-0.5">
              <div>Hilos: deseado={runtime.resources.desired_threads} efectivo=<span className="text-white font-medium">{runtime.resources.effective_threads}</span> hw={runtime.resources.hw_threads} <span className="text-gray-500">({runtime.resources.threads_reason})</span></div>
              <div>Contexto máx: {runtime.resources.max_context_tokens || 'modelo/default'} · Prefill chunk: {runtime.resources.max_prefill_chunk_tokens} · Swap spill: {runtime.resources.allow_swap_spill ? 'permitido (RIESGO)' : 'bloqueado'}</div>
              <div>Power: {runtime.resources.power_profile} ({runtime.resources.power_profile_reason}) · RSS proceso: {runtime.resources.process_rss_mb} MB</div>
              <div className="text-gray-500">model_mapped_bytes={runtime.resources.model_mapped_bytes} · kv_bytes_reserved={runtime.resources.kv_bytes_reserved}</div>
              {(runtime.resources.threads_reason === 'cpu_cores') && (
                <div className="text-amber-300">Ajuste: el runtime recortó hilos por límite de CPU ({runtime.resources.threads_reason}).</div>
              )}
            </div>
          )}
        </div>
      )}

      {msg && <div className="text-xs text-emerald-300">{msg}</div>}
      {err && <div className="text-xs text-danger-soft">{err}</div>}
      <p className="text-xs text-gray-500">El límite efectivo es <span className="text-gray-300">min(deseo, RAM disponible - reserva)</span>. En modo <span className="text-gray-300">Auto</span> el sistema usa lo que necesite del equipo (según RAM disponible real). La reserva evita dejar al SO sin memoria.</p>
    </div>
  );
};

export default ResourceBudgetCard;
