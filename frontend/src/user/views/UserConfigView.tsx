import React from 'react';
import { AlertTriangle, CheckCircle2, Cpu, FolderOpen, Globe, LogIn, Save, ShieldCheck, Sliders } from 'lucide-react';
import { RelicFileExplorerModal } from '../../components/fs/RelicFileExplorerModal';
import { ConnectionProfileCard } from '../../components/connection/ConnectionProfileCard';
import { ExternalCredentialsPanel } from '../../components/credentials/ExternalCredentialsPanel';
import { RunLedgerPanel } from '../../components/guard/RunLedgerPanel';
import { detectBrowserTopology } from '../../utils/connectionTopology';
import { CARD_CLS, INPUT_CLS, UserConfigViewProps, useUserConfig } from './useUserConfig';
import { UserGatewayKeysSection } from './UserGatewayKeysSection';

export const UserConfigView: React.FC<UserConfigViewProps> = ({ currentUser, isLocalMode, onOpenCloudLogin, onLogout }) => {
  const vm = useUserConfig({ currentUser, isLocalMode });
  const topo = detectBrowserTopology();

  return (
    <main className="flex-1 overflow-y-auto bg-canvas text-gray-200 p-4 sm:p-8 font-sans">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
          <div className="flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-relic-surface-2 border border-relic-border flex items-center justify-center shrink-0">
              <Sliders className="w-5 h-5 text-relic-muted" />
            </div>
            <div>
              <h1 className="font-display text-xl sm:text-2xl font-semibold text-white tracking-tight">Configuración de Usuario</h1>
              <p className="text-xs sm:text-sm text-gray-400 mt-0.5">Modo de ejecución, estado de sesión en la nube, cuota de tokens y carpetas locales.</p>
            </div>
          </div>
        </div>

        <section className={`${CARD_CLS} space-y-4`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-surface-elevated border border-white/10">
                {isLocalMode ? <Cpu className="w-5 h-5 text-emerald-400" /> : <Globe className="w-5 h-5 text-sky-400" />}
              </div>
              <div>
                <div className="text-sm font-semibold text-white">
                  {isLocalMode ? 'Instancia Local (en tu equipo)' : `Conectado a ${topo.label} (${topo.host})`}
                </div>
                <div className="text-xs text-gray-400 mt-0.5">
                  {isLocalMode ? 'Modelos en tu disco local y credenciales Cloud BYOK independientes.' : `Sesión verificada: ${currentUser.name} (${currentUser.email})`}
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className={`px-3 py-1 rounded-full text-xs font-medium border flex items-center gap-1.5 ${vm.hasToken && !isLocalMode ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300' : 'bg-white/5 border-white/10 text-gray-300'}`}>
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>{vm.hasToken && !isLocalMode ? 'Token verificado' : 'Sin sesión en nube'}</span>
              </span>
              {isLocalMode && onOpenCloudLogin ? (
                <button type="button" onClick={onOpenCloudLogin} className="px-4 py-2 rounded-full bg-relic-accent hover:bg-relic-accent-hover text-relic-accent-fg text-xs font-medium flex items-center gap-1.5 transition-all duration-200 cursor-pointer">
                  <LogIn className="w-3.5 h-3.5" />
                  <span>Iniciar sesión en nube</span>
                </button>
              ) : (
                <button type="button" onClick={onLogout} className="px-4 py-2 rounded-full bg-surface-elevated hover:bg-relic-danger-subtle border border-white/10 hover:border-relic-border-strong text-red-200 text-xs font-medium transition-all duration-200 cursor-pointer">Cerrar sesión</button>
              )}
            </div>
          </div>

          {!isLocalMode && vm.sub && !vm.sub.exempt && (
            <div className="pt-4 border-t border-white/10 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-gray-300">Límite mensual de tokens</span>
                <span className="text-white font-mono font-semibold">{vm.sub.used.toLocaleString()} / {vm.sub.limit != null ? vm.sub.limit.toLocaleString() : '∞'} tokens ({vm.sub.pctUsed ?? 0}%)</span>
              </div>
              <div className="h-2.5 rounded-full bg-surface-elevated overflow-hidden">
                <div className={`h-full rounded-full transition-all duration-300 ${(vm.sub.pctUsed ?? 0) >= 100 ? 'bg-relic-accent' : (vm.sub.pctUsed ?? 0) >= 80 ? 'bg-amber-400' : 'bg-emerald-400'}`} style={{ width: `${Math.min(100, vm.sub.pctUsed ?? 0)}%` }} />
              </div>
              <div className="text-xs text-gray-400">
                Reinicio mensual: <span className="font-mono text-gray-300">{new Date(vm.sub.resetAt).toLocaleDateString()}</span> · Restantes: <span className="font-mono text-gray-300">{vm.sub.remaining == null ? 'Ilimitados' : vm.sub.remaining.toLocaleString()}</span> tokens
              </div>
              {(vm.sub.pctUsed ?? 0) >= 80 && (
                <div className={`p-3 rounded-xl border text-xs flex items-center gap-2.5 ${(vm.sub.pctUsed ?? 0) >= 100 ? 'bg-red-950/40 border-red-500/30 text-red-200' : 'bg-amber-950/40 border-amber-500/30 text-amber-200'}`}>
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{(vm.sub.pctUsed ?? 0) >= 100 ? 'Has agotado el 100% de tu cuota mensual en la nube. Puedes esperar el reinicio o usar Modo Local sin cuota.' : 'Has superado el 80% de tu cuota mensual de tokens en la nube.'}</span>
                </div>
              )}
            </div>
          )}
        </section>

        <section className={`${CARD_CLS} space-y-4`}>
          <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-3.5">
            <div className="flex items-center gap-2">
              <Sliders className="w-4 h-4 text-relic-muted" />
              <h2 className="text-sm font-semibold text-white">Preferencias de Inferencia</h2>
            </div>
            {vm.isLoadingConfig && <span className="text-xs text-gray-400">Cargando…</span>}
          </div>
          {isLocalMode || !vm.hasToken ? (
            <p className="text-xs sm:text-sm text-gray-400">Inicia sesión en la nube para sincronizar y guardar tu configuración personal de inferencia.</p>
          ) : (
            <form onSubmit={vm.handleSaveConfig} className="space-y-4">
              <div className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-canvas p-3.5">
                <div>
                  <label htmlFor="user-config-relic-agent" className="text-xs sm:text-sm font-medium text-white block">Usar RelicAgent</label>
                  <span className="text-xs text-gray-400">Habilita capacidades agénticas en tus conversaciones.</span>
                </div>
                <input id="user-config-relic-agent" type="checkbox" checked={vm.enableRelicAgent} onChange={(e) => { vm.setEnableRelicAgent(e.target.checked); vm.setConfigSaved(false); }} className="h-4 w-4 accent-accent-muted cursor-pointer" />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="user-config-system-prompt" className="block text-xs font-medium text-gray-300">System Prompt</label>
                <textarea id="user-config-system-prompt" rows={4} value={vm.systemPrompt} onChange={(e) => { vm.setSystemPrompt(e.target.value); vm.setConfigSaved(false); }} placeholder="Instrucciones base personalizadas para el asistente..." className={`${INPUT_CLS} p-3`} />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="user-config-max-tokens" className="block text-xs font-medium text-gray-300">Máximo de tokens <span className="font-mono text-gray-400">(64 - 32768)</span></label>
                <input id="user-config-max-tokens" type="number" min={64} max={32768} step={64} value={vm.maxTokens} onChange={(e) => { vm.setMaxTokens(Number(e.target.value)); vm.setConfigSaved(false); }} className="w-44 rounded-xl bg-canvas border border-white/10 focus:border-relic-accent outline-none px-3.5 py-2 text-sm font-mono text-gray-100 transition-colors" />
              </div>
              {vm.configError && <div className="rounded-xl border border-red-500/30 bg-red-950/30 p-3 text-xs text-red-200">{vm.configError}</div>}
              {vm.configSaved && (
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/30 p-3 text-xs text-emerald-200 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>Configuración guardada correctamente.</span>
                </div>
              )}
              <div className="flex justify-end">
                <button type="submit" disabled={vm.isSavingConfig || vm.isLoadingConfig} className="px-5 py-2.5 rounded-full bg-relic-accent hover:bg-relic-accent-hover disabled:opacity-50 text-relic-accent-fg text-xs sm:text-sm font-medium flex items-center gap-2 transition-all duration-200 cursor-pointer">
                  <Save className="w-4 h-4" />
                  <span>{vm.isSavingConfig ? 'Guardando...' : 'Guardar configuración'}</span>
                </button>
              </div>
            </form>
          )}
        </section>

        <UserGatewayKeysSection isLocalMode={isLocalMode} hasToken={vm.hasToken} />

        <ExternalCredentialsPanel isLocalMode={isLocalMode} hasToken={vm.hasToken} />

        <RunLedgerPanel isLocalMode={isLocalMode} hasToken={vm.hasToken} />

        <ConnectionProfileCard readOnlyHint />

        <section className={CARD_CLS}>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="p-2.5 rounded-xl bg-surface-elevated border border-white/10 shrink-0">
                <FolderOpen className="w-4 h-4 text-relic-muted" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-white">Sandbox de Trabajo</h2>
                <p className="text-xs text-gray-400 truncate mt-0.5">Ruta aislada: <code className="font-mono text-gray-200">{vm.sandboxPath}</code></p>
              </div>
            </div>
            <button type="button" onClick={() => vm.setIsSandboxOpen(true)} className="px-4 py-2 rounded-full bg-relic-accent hover:bg-relic-accent-hover text-relic-accent-fg text-xs font-medium flex items-center gap-2 transition-all duration-200 cursor-pointer shrink-0">
              <FolderOpen className="w-3.5 h-3.5" />
              <span>Explorar mi Sandbox</span>
            </button>
          </div>
        </section>
      </div>
      <RelicFileExplorerModal isOpen={vm.isSandboxOpen} onClose={() => vm.setIsSandboxOpen(false)} initialPath={vm.sandboxPath} title="Explorar mi Sandbox" />
    </main>
  );
};

export default UserConfigView;
