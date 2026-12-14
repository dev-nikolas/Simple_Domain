import React, { useEffect, useState } from 'react';
import { Activity, AlertTriangle, CheckCircle2, Globe, Network, RefreshCw, Terminal } from 'lucide-react';
import { getConnectionProfile, probeConnection, updateConnectionProfile } from '../../services/connectionApi';
import type { ConnectionMode, ConnectionProfile } from '../../types/connection';

interface ConnectionProfileCardProps {
  compact?: boolean;
  readOnlyHint?: boolean;
}

const INPUT_CLS =
  'w-full rounded-xl bg-canvas border border-white/10 focus:border-accent-muted outline-none px-3.5 py-2 text-xs text-gray-100 transition-colors';

export const ConnectionProfileCard: React.FC<ConnectionProfileCardProps> = ({
  compact = false,
  readOnlyHint = false,
}) => {
  const [mode, setMode] = useState<ConnectionMode>('local_network');
  const [localUrl, setLocalUrl] = useState('');
  const [vpsHost, setVpsHost] = useState('');
  const [sshUser, setSshUser] = useState('relic');
  const [sshPort, setSshPort] = useState(22);
  const [sshKeyPath, setSshKeyPath] = useState('');
  const [profile, setProfile] = useState<ConnectionProfile | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (readOnlyHint) return;
    let active = true;
    getConnectionProfile()
      .then((p) => {
        if (!active) return;
        setProfile(p);
        setMode(p.mode);
        setLocalUrl(p.localUrl);
        setVpsHost(p.vpsHost);
        setSshUser(p.sshUser || 'relic');
        setSshPort(p.sshPort || 22);
        setSshKeyPath(p.sshKeyPath || '');
      })
      .catch(() => {
        // User may not be authenticated yet on AuthView
      });
    return () => {
      active = false;
    };
  }, [readOnlyHint]);

  const handleSaveAndProbe = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await updateConnectionProfile({ mode, localUrl, vpsHost, sshUser, sshPort, sshKeyPath });
      const probed = await probeConnection();
      setProfile(probed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al probar la conexión');
    } finally {
      setLoading(false);
    }
  };

  const tunnelCmd = `ssh -N -L 3001:127.0.0.1:3001 ${sshUser || 'relic'}@${vpsHost || 'tu-vps.dominio.com'} -p ${sshPort || 22}${sshKeyPath ? ` -i ${sshKeyPath}` : ''}`;

  return (
    <div className="rounded-2xl bg-surface-elevated/60 border border-white/10 p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Network className="w-4 h-4 text-accent-soft" />
          <h3 className="text-sm font-semibold text-white">Conexión Red Local / VPS + SSH</h3>
        </div>
        {profile && (
          <span
            className={`px-2.5 py-0.5 rounded-full text-[11px] font-mono border flex items-center gap-1.5 ${
              profile.status === 'connected'
                ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                : profile.status === 'degraded'
                  ? 'bg-amber-500/15 border-amber-500/30 text-amber-300'
                  : 'bg-red-500/15 border-red-500/30 text-red-300'
            }`}
          >
            <Activity className="w-3 h-3" />
            <span>{profile.status}{profile.lastLatencyMs != null ? ` (${profile.lastLatencyMs} ms)` : ''}</span>
          </span>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => setMode('local_network')}
          className={`px-3 py-2 rounded-xl border text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
            mode === 'local_network'
              ? 'bg-accent-muted/20 border-accent-muted text-white'
              : 'bg-canvas border-white/10 text-gray-400 hover:text-white'
          }`}
        >
          <Network className="w-3.5 h-3.5" />
          <span>Red local / Docker</span>
        </button>
        <button
          type="button"
          onClick={() => setMode('vps_ssh')}
          className={`px-3 py-2 rounded-xl border text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
            mode === 'vps_ssh'
              ? 'bg-accent-muted/20 border-accent-muted text-white'
              : 'bg-canvas border-white/10 text-gray-400 hover:text-white'
          }`}
        >
          <Globe className="w-3.5 h-3.5" />
          <span>VPS + Dominio + SSH</span>
        </button>
      </div>

      <form onSubmit={handleSaveAndProbe} className="space-y-3">
        {mode === 'local_network' ? (
          <div className="space-y-1">
            <label className="block text-[11px] text-gray-300">URL de la instancia en red local</label>
            <input
              type="text"
              value={localUrl}
              onChange={(e) => setLocalUrl(e.target.value)}
              placeholder="http://192.168.1.50:3001"
              className={INPUT_CLS}
            />
          </div>
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="sm:col-span-2 space-y-1">
                <label className="block text-[11px] text-gray-300">Dominio o URL de la VPS</label>
                <input
                  type="text"
                  value={vpsHost}
                  onChange={(e) => setVpsHost(e.target.value)}
                  placeholder="ia.miempresa.com"
                  className={INPUT_CLS}
                />
              </div>
              <div className="space-y-1">
                <label className="block text-[11px] text-gray-300">Puerto SSH</label>
                <input
                  type="number"
                  min={1}
                  max={65535}
                  value={sshPort}
                  onChange={(e) => setSshPort(Number(e.target.value) || 22)}
                  className={INPUT_CLS}
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <label className="block text-[11px] text-gray-300">Usuario SSH</label>
                <input
                  type="text"
                  value={sshUser}
                  onChange={(e) => setSshUser(e.target.value)}
                  placeholder="relic"
                  className={INPUT_CLS}
                />
              </div>
              <div className="space-y-1">
                <label className="block text-[11px] text-gray-300">Ruta local de llave en tu equipo (opcional)</label>
                <input
                  type="text"
                  value={sshKeyPath}
                  onChange={(e) => setSshKeyPath(e.target.value)}
                  placeholder="~/.ssh/id_ed25519"
                  className={INPUT_CLS}
                />
              </div>
            </div>
            <div className="rounded-xl bg-canvas border border-white/10 p-3 space-y-1">
              <div className="flex items-center gap-1.5 text-[11px] text-gray-300 font-medium">
                <Terminal className="w-3.5 h-3.5 text-accent-soft" />
                <span>Comando de túnel SSH (ejecutar en tu PC, nunca subas tu llave privada)</span>
              </div>
              <code className="block text-[11px] font-mono text-emerald-300 break-all">{tunnelCmd}</code>
            </div>
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-red-500/30 bg-red-950/30 p-2.5 text-xs text-red-200 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {profile?.status === 'disconnected' && profile.lastError && (
          <div className="rounded-xl border border-amber-500/30 bg-amber-950/30 p-3 text-xs text-amber-200 space-y-1">
            <div className="font-medium flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>Desconectado: {profile.lastError}</span>
            </div>
            {profile.recoverySteps.map((step) => (
              <p key={step} className="text-[11px] text-amber-100/80 pl-5">• {step}</p>
            ))}
          </div>
        )}

        {profile?.status === 'connected' && (
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/30 p-2.5 text-xs text-emerald-200 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>Conexión verificada correctamente.</span>
          </div>
        )}

        {!readOnlyHint && (
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={loading}
              className={`${compact ? 'px-3.5 py-1.5 text-xs' : 'px-4 py-2 text-xs'} rounded-full bg-accent-muted hover:bg-accent disabled:opacity-50 text-white font-medium flex items-center gap-1.5 cursor-pointer transition-colors`}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>{loading ? 'Probando…' : 'Guardar y probar conexión'}</span>
            </button>
          </div>
        )}
      </form>
    </div>
  );
};
