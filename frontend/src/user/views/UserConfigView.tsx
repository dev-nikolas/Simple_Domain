/**
 * Simple Domain — Configuración del Usuario (/user/config)
 * Muestra modo (Local vs Nube), estado de token/sesión, plan/cuota con avisos al 80%/100% y carpetas de trabajo.
 */

import React, { useEffect, useState } from 'react';
import { AlertTriangle, ArrowLeft, CheckCircle2, Cloud, Cpu, FolderOpen, LogIn, Save, ShieldCheck, Sliders } from 'lucide-react';
import { ControlPlaneUser, controlPlaneService, getStoredToken } from '../../services/controlPlaneService';
import { RelicFileExplorerModal } from '../../components/fs/RelicFileExplorerModal';

interface UserConfigViewProps {
  currentUser: ControlPlaneUser;
  isLocalMode: boolean;
  onBackToChat: () => void;
  onOpenCloudLogin?: () => void;
  onLogout: () => void;
}

export const UserConfigView: React.FC<UserConfigViewProps> = ({ currentUser, isLocalMode, onBackToChat, onOpenCloudLogin, onLogout }) => {
  const [sub, setSub] = useState<Awaited<ReturnType<typeof controlPlaneService.getMySubscription>> | null>(null);
  const [enableRelicAgent, setEnableRelicAgent] = useState<boolean>(true);
  const [systemPrompt, setSystemPrompt] = useState<string>('');
  const [maxTokens, setMaxTokens] = useState<number>(2048);
  const [isLoadingConfig, setIsLoadingConfig] = useState<boolean>(false);
  const [isSavingConfig, setIsSavingConfig] = useState<boolean>(false);
  const [configError, setConfigError] = useState<string | null>(null);
  const [configSaved, setConfigSaved] = useState<boolean>(false);
  const [isSandboxOpen, setIsSandboxOpen] = useState<boolean>(false);
  const hasToken = Boolean(getStoredToken());
  const sandboxPath = `/app/workspaces/${currentUser.id}`;

  useEffect(() => {
    if (isLocalMode || !hasToken) return;
    controlPlaneService.getMySubscription().then(setSub).catch(() => setSub(null));
    setIsLoadingConfig(true);
    setConfigError(null);
    controlPlaneService
      .getUserConfig()
      .then((cfg) => {
        setEnableRelicAgent(Boolean(cfg.enableRelicAgent));
        setSystemPrompt(cfg.systemPrompt ?? '');
        setMaxTokens(typeof cfg.maxTokens === 'number' ? cfg.maxTokens : 2048);
      })
      .catch((err) => {
        setConfigError(err instanceof Error ? err.message : 'No se pudo cargar tu configuración.');
      })
      .finally(() => setIsLoadingConfig(false));
  }, [isLocalMode, hasToken]);

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLocalMode || !hasToken) return;
    const clampedMaxTokens = Math.min(32768, Math.max(64, Number(maxTokens) || 2048));
    setMaxTokens(clampedMaxTokens);
    setIsSavingConfig(true);
    setConfigError(null);
    setConfigSaved(false);
    try {
      const updated = await controlPlaneService.updateUserConfig({
        enableRelicAgent,
        systemPrompt,
        maxTokens: clampedMaxTokens,
      });
      setEnableRelicAgent(Boolean(updated.enableRelicAgent));
      setSystemPrompt(updated.systemPrompt ?? systemPrompt);
      setMaxTokens(typeof updated.maxTokens === 'number' ? updated.maxTokens : clampedMaxTokens);
      setConfigSaved(true);
    } catch (err) {
      setConfigError(err instanceof Error ? err.message : 'No se pudo guardar tu configuración.');
    } finally {
      setIsSavingConfig(false);
    }
  };

  return (
    <main className="flex-1 overflow-y-auto bg-[#050508] text-gray-200 p-4 sm:p-8 font-mono">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex items-center justify-between border-b border-[#232736] pb-4">
          <div className="flex items-center gap-3">
            <button type="button" onClick={onBackToChat} className="px-3 py-1.5 bg-[#0b0d14] hover:bg-[#141826] border border-[#232736] hover:border-cyber-red text-xs text-gray-200 flex items-center gap-1.5 cursor-pointer">
              <ArrowLeft className="w-3.5 h-3.5 text-cyber-red" />
              <span>VOLVER AL CHAT</span>
            </button>
            <div>
              <h1 className="text-base sm:text-lg font-bold text-white">Configuración de Usuario</h1>
              <p className="text-xs text-gray-400 font-sans">Modo de ejecución, estado de sesión en la nube, cuota de tokens y carpetas locales.</p>
            </div>
          </div>
        </div>

        <section className="border border-[#232736] bg-[#0b0d14] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              {isLocalMode ? (
                <Cpu className="w-5 h-5 text-emerald-400" />
              ) : (
                <Cloud className="w-5 h-5 text-sky-400" />
              )}
              <div className="font-sans">
                <div className="text-sm font-semibold text-white">
                  {isLocalMode ? 'Modo Local (sin servidor)' : 'Modo Nube / Servidor'}
                </div>
                <div className="text-xs text-gray-400">
                  {isLocalMode
                    ? 'Tus chats y modelos corren 100% en este dispositivo, gratis y sin cuota.'
                    : `Sesión verificada: ${currentUser.name} (${currentUser.email})`}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className={`px-2.5 py-1 text-[11px] border flex items-center gap-1.5 ${
                hasToken && !isLocalMode
                  ? 'bg-emerald-950/50 border-emerald-500/40 text-emerald-300'
                  : 'bg-white/5 border-white/10 text-gray-300'
              }`}>
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>{hasToken && !isLocalMode ? 'TOKEN VERIFICADO' : 'SIN SESIÓN EN NUBE'}</span>
              </span>

              {isLocalMode && onOpenCloudLogin ? (
                <button type="button" onClick={onOpenCloudLogin} className="px-3 py-1.5 bg-cyber-red hover:bg-cyber-red-bright text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
                  <LogIn className="w-3.5 h-3.5" />
                  <span>Iniciar sesión en nube</span>
                </button>
              ) : (
                <button type="button" onClick={onLogout} className="px-3 py-1.5 bg-[#16080c] hover:bg-cyber-red/20 border border-cyber-red/60 text-red-200 text-xs font-bold cursor-pointer">
                  Cerrar sesión
                </button>
              )}
            </div>
          </div>

          {!isLocalMode && sub && !sub.exempt && (
            <div className="pt-3 border-t border-[#1e2232] space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-gray-300">
                  Plan actual: <strong className="text-white uppercase">{sub.plan === 'none' ? 'Sin plan activo' : sub.plan}</strong>
                </span>
                <span className="text-gray-300">
                  {sub.used.toLocaleString()} / {sub.limit.toLocaleString()} tokens ({sub.pctUsed}%)
                </span>
              </div>
              <div className="h-2 bg-[#171b29] overflow-hidden">
                <div
                  className={`h-full ${
                    sub.pctUsed >= 100 ? 'bg-red-500' : sub.pctUsed >= 80 ? 'bg-amber-400' : 'bg-emerald-400'
                  }`}
                  style={{ width: `${Math.min(100, sub.pctUsed)}%` }}
                />
              </div>
              <div className="text-[11px] text-gray-400">
                Reinicio mensual: {new Date(sub.resetAt).toLocaleDateString()} · Restantes: {sub.remaining.toLocaleString()} tokens
              </div>
              {sub.pctUsed >= 80 && (
                <div className={`p-2.5 border text-xs flex items-center gap-2 ${
                  sub.pctUsed >= 100
                    ? 'bg-red-950/40 border-red-500/40 text-red-200'
                    : 'bg-amber-950/40 border-amber-500/40 text-amber-200'
                }`}>
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>
                    {sub.pctUsed >= 100
                      ? 'Has agotado el 100% de tu cuota mensual en la nube. Puedes esperar el reinicio o usar Modo Local sin cuota.'
                      : 'Has superado el 80% de tu cuota mensual de tokens en la nube.'}
                  </span>
                </div>
              )}
            </div>
          )}
        </section>

        <section className="border border-[#232736] bg-[#0b0d14] p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 border-b border-[#1e2232] pb-3">
            <div className="flex items-center gap-2">
              <Sliders className="w-4 h-4 text-cyber-red" />
              <h2 className="text-sm font-bold text-white uppercase tracking-wider">
                Preferencias de Inferencia
              </h2>
            </div>
            {isLoadingConfig && <span className="text-[11px] text-gray-400">Cargando…</span>}
          </div>

          {isLocalMode || !hasToken ? (
            <p className="text-xs text-gray-400 font-sans">
              Inicia sesión en la nube para sincronizar y guardar tu configuración personal de inferencia.
            </p>
          ) : (
            <form onSubmit={handleSaveConfig} className="space-y-4">
              <div className="flex items-center justify-between gap-3 border border-[#1e2232] bg-[#10131f] p-3">
                <div className="font-sans">
                  <label htmlFor="user-config-relic-agent" className="text-xs font-semibold text-white block">Usar RelicAgent</label>
                  <span className="text-[11px] text-gray-400">Habilita capacidades agénticas en tus conversaciones.</span>
                </div>
                <input
                  id="user-config-relic-agent"
                  type="checkbox"
                  checked={enableRelicAgent}
                  onChange={(e) => { setEnableRelicAgent(e.target.checked); setConfigSaved(false); }}
                  className="h-4 w-4 accent-cyber-red cursor-pointer"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="user-config-system-prompt" className="block text-xs font-bold text-gray-300">System Prompt</label>
                <textarea
                  id="user-config-system-prompt"
                  rows={4}
                  value={systemPrompt}
                  onChange={(e) => { setSystemPrompt(e.target.value); setConfigSaved(false); }}
                  placeholder="Instrucciones base personalizadas para el asistente..."
                  className="w-full bg-[#07090f] border border-[#232736] focus:border-cyber-red outline-none p-2.5 text-xs text-gray-100 font-sans"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="user-config-max-tokens" className="block text-xs font-bold text-gray-300">Máximo de tokens (64 - 32768)</label>
                <input
                  id="user-config-max-tokens"
                  type="number"
                  min={64}
                  max={32768}
                  step={64}
                  value={maxTokens}
                  onChange={(e) => { setMaxTokens(Number(e.target.value)); setConfigSaved(false); }}
                  className="w-44 bg-[#07090f] border border-[#232736] focus:border-cyber-red outline-none px-3 py-2 text-xs text-gray-100"
                />
              </div>

              {configError && (
                <div className="border border-red-500/40 bg-red-950/30 p-2.5 text-xs text-red-200">{configError}</div>
              )}
              {configSaved && (
                <div className="border border-emerald-500/40 bg-emerald-950/30 p-2.5 text-xs text-emerald-200 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>Configuración guardada correctamente.</span>
                </div>
              )}
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={isSavingConfig || isLoadingConfig}
                  className="px-4 py-2 bg-cyber-red hover:bg-cyber-red-bright disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{isSavingConfig ? 'Guardando...' : 'Guardar configuración'}</span>
                </button>
              </div>
            </form>
          )}
        </section>

        <section className="border border-[#232736] bg-[#0b0d14] p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <FolderOpen className="w-4 h-4 text-cyber-red shrink-0" />
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-white uppercase tracking-wider">Sandbox de Trabajo</h2>
                <p className="text-xs text-gray-400 truncate">
                  Ruta aislada: <code className="text-gray-200">{sandboxPath}</code>
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsSandboxOpen(true)}
              className="px-3 py-1.5 bg-cyber-red hover:bg-cyber-red-bright text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <FolderOpen className="w-3.5 h-3.5" />
              <span>Explorar mi Sandbox</span>
            </button>
          </div>
        </section>
      </div>
      <RelicFileExplorerModal
        isOpen={isSandboxOpen}
        onClose={() => setIsSandboxOpen(false)}
        initialPath={sandboxPath}
        title="Explorar mi Sandbox"
      />
    </main>
  );
};

export default UserConfigView;
