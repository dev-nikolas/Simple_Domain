/**
 * Simple Domain — Configuración del Usuario (/user/config)
 * Muestra modo (Local vs Nube), estado de token/sesión, cuota con avisos al 80%/100% y carpetas de trabajo.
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

const CARD_CLS = 'rounded-2xl bg-surface border border-white/10 hover:border-white/20 transition-all duration-200 p-5 sm:p-6';
const INPUT_CLS = 'w-full rounded-xl bg-canvas border border-white/10 focus:border-accent-muted outline-none text-sm text-gray-100 placeholder-gray-500 transition-colors';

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
      .catch((err) => setConfigError(err instanceof Error ? err.message : 'No se pudo cargar tu configuración.'))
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
      const updated = await controlPlaneService.updateUserConfig({ enableRelicAgent, systemPrompt, maxTokens: clampedMaxTokens });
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
    <main className="flex-1 overflow-y-auto bg-canvas text-gray-200 p-4 sm:p-8 font-sans">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
          <div className="flex items-center gap-3.5">
            <button
              type="button"
              onClick={onBackToChat}
              className="px-4 py-2 rounded-full bg-surface-elevated hover:bg-surface-hover border border-white/10 text-xs font-medium text-gray-200 hover:text-white flex items-center gap-2 transition-all duration-200 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-accent-soft" />
              <span>Volver al chat</span>
            </button>
            <div>
              <h1 className="text-xl sm:text-2xl font-semibold text-white tracking-tight">Configuración de Usuario</h1>
              <p className="text-xs sm:text-sm text-gray-400 mt-0.5">
                Modo de ejecución, estado de sesión en la nube, cuota de tokens y carpetas locales.
              </p>
            </div>
          </div>
        </div>

        <section className={`${CARD_CLS} space-y-4`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-surface-elevated border border-white/10">
                {isLocalMode ? <Cpu className="w-5 h-5 text-emerald-400" /> : <Cloud className="w-5 h-5 text-sky-400" />}
              </div>
              <div>
                <div className="text-sm font-semibold text-white">
                  {isLocalMode ? 'Modo Local (sin servidor)' : 'Modo Nube / Servidor'}
                </div>
                <div className="text-xs text-gray-400 mt-0.5">
                  {isLocalMode
                    ? 'Tus chats y modelos corren 100% en este dispositivo, gratis y sin cuota.'
                    : `Sesión verificada: ${currentUser.name} (${currentUser.email})`}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`px-3 py-1 rounded-full text-xs font-medium border flex items-center gap-1.5 ${
                  hasToken && !isLocalMode
                    ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                    : 'bg-white/5 border-white/10 text-gray-300'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>{hasToken && !isLocalMode ? 'Token verificado' : 'Sin sesión en nube'}</span>
              </span>

              {isLocalMode && onOpenCloudLogin ? (
                <button type="button" onClick={onOpenCloudLogin} className="px-4 py-2 rounded-full bg-accent-muted hover:bg-accent text-white text-xs font-medium flex items-center gap-1.5 transition-all duration-200 cursor-pointer">
                  <LogIn className="w-3.5 h-3.5" />
                  <span>Iniciar sesión en nube</span>
                </button>
              ) : (
                <button type="button" onClick={onLogout} className="px-4 py-2 rounded-full bg-surface-elevated hover:bg-accent-muted/20 border border-white/10 hover:border-accent-muted/50 text-red-200 text-xs font-medium transition-all duration-200 cursor-pointer">
                  Cerrar sesión
                </button>
              )}
            </div>
          </div>

          {!isLocalMode && sub && !sub.exempt && (
            <div className="pt-4 border-t border-white/10 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-gray-300">Límite mensual de tokens</span>
                <span className="text-white font-mono font-semibold">
                  {sub.used.toLocaleString()} / {sub.limit != null ? sub.limit.toLocaleString() : '∞'} tokens ({sub.pctUsed ?? 0}%)
                </span>
              </div>
              <div className="h-2.5 rounded-full bg-surface-elevated overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    (sub.pctUsed ?? 0) >= 100 ? 'bg-accent' : (sub.pctUsed ?? 0) >= 80 ? 'bg-amber-400' : 'bg-emerald-400'
                  }`}
                  style={{ width: `${Math.min(100, sub.pctUsed ?? 0)}%` }}
                />
              </div>
              <div className="text-xs text-gray-400">
                Reinicio mensual: <span className="font-mono text-gray-300">{new Date(sub.resetAt).toLocaleDateString()}</span> · Restantes:{' '}
                <span className="font-mono text-gray-300">{sub.remaining == null ? 'Ilimitados' : sub.remaining.toLocaleString()}</span> tokens
              </div>
              {(sub.pctUsed ?? 0) >= 80 && (
                <div className={`p-3 rounded-xl border text-xs flex items-center gap-2.5 ${(sub.pctUsed ?? 0) >= 100 ? 'bg-red-950/40 border-red-500/30 text-red-200' : 'bg-amber-950/40 border-amber-500/30 text-amber-200'}`}>
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>
                    {(sub.pctUsed ?? 0) >= 100
                      ? 'Has agotado el 100% de tu cuota mensual en la nube. Puedes esperar el reinicio o usar Modo Local sin cuota.'
                      : 'Has superado el 80% de tu cuota mensual de tokens en la nube.'}
                  </span>
                </div>
              )}
            </div>
          )}
        </section>

        <section className={`${CARD_CLS} space-y-4`}>
          <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-3.5">
            <div className="flex items-center gap-2">
              <Sliders className="w-4 h-4 text-accent-soft" />
              <h2 className="text-sm font-semibold text-white">Preferencias de Inferencia</h2>
            </div>
            {isLoadingConfig && <span className="text-xs text-gray-400">Cargando…</span>}
          </div>

          {isLocalMode || !hasToken ? (
            <p className="text-xs sm:text-sm text-gray-400">
              Inicia sesión en la nube para sincronizar y guardar tu configuración personal de inferencia.
            </p>
          ) : (
            <form onSubmit={handleSaveConfig} className="space-y-4">
              <div className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-canvas p-3.5">
                <div>
                  <label htmlFor="user-config-relic-agent" className="text-xs sm:text-sm font-medium text-white block">Usar RelicAgent</label>
                  <span className="text-xs text-gray-400">Habilita capacidades agénticas en tus conversaciones.</span>
                </div>
                <input
                  id="user-config-relic-agent"
                  type="checkbox"
                  checked={enableRelicAgent}
                  onChange={(e) => { setEnableRelicAgent(e.target.checked); setConfigSaved(false); }}
                  className="h-4 w-4 accent-accent-muted cursor-pointer"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="user-config-system-prompt" className="block text-xs font-medium text-gray-300">System Prompt</label>
                <textarea
                  id="user-config-system-prompt"
                  rows={4}
                  value={systemPrompt}
                  onChange={(e) => { setSystemPrompt(e.target.value); setConfigSaved(false); }}
                  placeholder="Instrucciones base personalizadas para el asistente..."
                  className={`${INPUT_CLS} p-3`}
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="user-config-max-tokens" className="block text-xs font-medium text-gray-300">
                  Máximo de tokens <span className="font-mono text-gray-400">(64 - 32768)</span>
                </label>
                <input
                  id="user-config-max-tokens"
                  type="number"
                  min={64}
                  max={32768}
                  step={64}
                  value={maxTokens}
                  onChange={(e) => { setMaxTokens(Number(e.target.value)); setConfigSaved(false); }}
                  className="w-44 rounded-xl bg-canvas border border-white/10 focus:border-accent-muted outline-none px-3.5 py-2 text-sm font-mono text-gray-100 transition-colors"
                />
              </div>

              {configError && <div className="rounded-xl border border-red-500/30 bg-red-950/30 p-3 text-xs text-red-200">{configError}</div>}
              {configSaved && (
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/30 p-3 text-xs text-emerald-200 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>Configuración guardada correctamente.</span>
                </div>
              )}
              <div className="flex justify-end">
                <button type="submit" disabled={isSavingConfig || isLoadingConfig} className="px-5 py-2.5 rounded-full bg-accent-muted hover:bg-accent disabled:opacity-50 text-white text-xs sm:text-sm font-medium flex items-center gap-2 transition-all duration-200 cursor-pointer">
                  <Save className="w-4 h-4" />
                  <span>{isSavingConfig ? 'Guardando...' : 'Guardar configuración'}</span>
                </button>
              </div>
            </form>
          )}
        </section>

        <section className={CARD_CLS}>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="p-2.5 rounded-xl bg-surface-elevated border border-white/10 shrink-0">
                <FolderOpen className="w-4 h-4 text-accent-soft" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-white">Sandbox de Trabajo</h2>
                <p className="text-xs text-gray-400 truncate mt-0.5">
                  Ruta aislada: <code className="font-mono text-gray-200">{sandboxPath}</code>
                </p>
              </div>
            </div>
            <button type="button" onClick={() => setIsSandboxOpen(true)} className="px-4 py-2 rounded-full bg-accent-muted hover:bg-accent text-white text-xs font-medium flex items-center gap-2 transition-all duration-200 cursor-pointer shrink-0">
              <FolderOpen className="w-3.5 h-3.5" />
              <span>Explorar mi Sandbox</span>
            </button>
          </div>
        </section>
      </div>
      <RelicFileExplorerModal isOpen={isSandboxOpen} onClose={() => setIsSandboxOpen(false)} initialPath={sandboxPath} title="Explorar mi Sandbox" />
    </main>
  );
};

export default UserConfigView;
