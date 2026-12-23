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
    <main className="flex-1 overflow-y-auto bg-relic-bg text-relic-text p-4 sm:p-8 font-sans">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-relic-border pb-5">
          <div className="flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-card bg-relic-surface-2 border border-relic-border flex items-center justify-center shrink-0">
              <Sliders className="w-5 h-5 text-relic-muted" />
            </div>
            <div>
              <h1 className="font-display text-xl sm:text-2xl font-semibold text-relic-text tracking-tight">Configuración de Usuario</h1>
              <p className="text-xs sm:text-sm text-relic-muted mt-0.5">Modo de ejecución, estado de sesión, cuota de tokens y archivos de trabajo.</p>
            </div>
          </div>
        </div>

        <section className={`${CARD_CLS} space-y-4`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-card bg-relic-surface-2 border border-relic-border">
                {isLocalMode ? <Cpu className="w-5 h-5 text-relic-ok" /> : <Globe className="w-5 h-5 text-relic-muted" />}
              </div>
              <div>
                <div className="text-sm font-semibold text-relic-text">
                  {isLocalMode ? 'Instancia local (en tu equipo)' : `Conectado a ${topo.label} (${topo.host})`}
                </div>
                <div className="text-xs text-relic-muted mt-0.5">
                  {isLocalMode ? 'Modelos en tu equipo y credenciales externas independientes.' : `Sesión verificada: ${currentUser.name} (${currentUser.email})`}
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className={`px-3 py-1 rounded-badge text-xs font-medium border flex items-center gap-1.5 ${vm.hasToken && !isLocalMode ? 'bg-relic-ok-subtle border-relic-ok/30 text-relic-ok' : 'bg-relic-surface-2 border-relic-border text-relic-muted'}`}>
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>{vm.hasToken && !isLocalMode ? 'Sesión verificada' : 'Sin sesión en nube'}</span>
              </span>
              {isLocalMode && onOpenCloudLogin ? (
                <button type="button" onClick={onOpenCloudLogin} className="px-4 py-2 rounded-control bg-relic-accent hover:bg-relic-accent-hover text-relic-accent-fg text-xs font-medium flex items-center gap-1.5 transition-all duration-200 cursor-pointer">
                  <LogIn className="w-3.5 h-3.5" />
                  <span>Iniciar sesión en nube</span>
                </button>
              ) : (
                <button type="button" onClick={onLogout} className="px-4 py-2 rounded-control bg-relic-surface-2 hover:bg-relic-danger-subtle border border-relic-border hover:border-relic-danger/40 text-relic-danger text-xs font-medium transition-all duration-200 cursor-pointer">Cerrar sesión</button>
              )}
            </div>
          </div>

          {!isLocalMode && vm.sub && !vm.sub.exempt && (
            <div className="pt-4 border-t border-relic-border space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-relic-muted">Límite mensual de tokens</span>
                <span className="text-relic-text font-mono font-semibold">{vm.sub.used.toLocaleString()} / {vm.sub.limit != null ? vm.sub.limit.toLocaleString() : '∞'} tokens ({vm.sub.pctUsed ?? 0}%)</span>
              </div>
              <div className="h-2.5 rounded-badge bg-relic-surface-2 overflow-hidden">
                <div className={`h-full rounded-badge transition-all duration-300 ${(vm.sub.pctUsed ?? 0) >= 100 ? 'bg-relic-danger' : (vm.sub.pctUsed ?? 0) >= 80 ? 'bg-relic-warn' : 'bg-relic-ok'}`} style={{ width: `${Math.min(100, vm.sub.pctUsed ?? 0)}%` }} />
              </div>
              <div className="text-xs text-relic-muted">
                Reinicio mensual: <span className="font-mono text-relic-text">{new Date(vm.sub.resetAt).toLocaleDateString()}</span> · Restantes: <span className="font-mono text-relic-text">{vm.sub.remaining == null ? 'Ilimitados' : vm.sub.remaining.toLocaleString()}</span> tokens
              </div>
              {(vm.sub.pctUsed ?? 0) >= 80 && (
                <div role="alert" className={`p-3 rounded-card border text-xs flex items-center gap-2.5 ${(vm.sub.pctUsed ?? 0) >= 100 ? 'bg-relic-danger-subtle border-relic-danger/30 text-relic-danger' : 'bg-relic-warn-subtle border-relic-warn/30 text-relic-warn'}`}>
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{(vm.sub.pctUsed ?? 0) >= 100 ? 'Has agotado tu cuota mensual en la nube. Espera el reinicio o usa un modelo local.' : 'Has superado el 80% de tu cuota mensual de tokens en la nube.'}</span>
                </div>
              )}
            </div>
          )}
        </section>

        <section className={`${CARD_CLS} space-y-4`}>
          <div className="flex items-center justify-between gap-2 border-b border-relic-border pb-3.5">
            <div className="flex items-center gap-2">
              <Sliders className="w-4 h-4 text-relic-muted" />
              <h2 className="text-sm font-semibold text-relic-text">Preferencias de Inferencia</h2>
            </div>
            {vm.isLoadingConfig && <span className="text-xs text-relic-muted">Cargando…</span>}
          </div>
          {isLocalMode || !vm.hasToken ? (
            <p className="text-xs sm:text-sm text-relic-muted">Inicia sesión para sincronizar y guardar tu configuración personal de inferencia.</p>
          ) : (
            <form onSubmit={vm.handleSaveConfig} className="space-y-4">
              <div className="flex items-center justify-between gap-3 rounded-card border border-relic-border bg-relic-bg p-3.5">
                <div>
                  <label htmlFor="user-config-relic-agent" className="text-xs sm:text-sm font-medium text-relic-text block">Permitir acciones automáticas</label>
                  <span className="text-xs text-relic-muted">Habilita el uso de herramientas y conectores durante tus conversaciones.</span>
                </div>
                <input id="user-config-relic-agent" type="checkbox" checked={vm.enableRelicAgent} onChange={(e) => { vm.setEnableRelicAgent(e.target.checked); vm.setConfigSaved(false); }} className="h-4 w-4 accent-relic-accent cursor-pointer" />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="user-config-system-prompt" className="block text-xs font-medium text-relic-text">Instrucciones base</label>
                <textarea id="user-config-system-prompt" rows={4} value={vm.systemPrompt} onChange={(e) => { vm.setSystemPrompt(e.target.value); vm.setConfigSaved(false); }} placeholder="Instrucciones personalizadas para el asistente..." className={`${INPUT_CLS} p-3`} />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="user-config-max-tokens" className="block text-xs font-medium text-relic-text">Máximo de tokens <span className="font-mono text-relic-muted">(64 - 32768)</span></label>
                <input id="user-config-max-tokens" type="number" min={64} max={32768} step={64} value={vm.maxTokens} onChange={(e) => { vm.setMaxTokens(Number(e.target.value)); vm.setConfigSaved(false); }} className="w-44 rounded-control bg-relic-bg border border-relic-border focus:border-relic-accent outline-none px-3.5 py-2 text-sm font-mono text-relic-text transition-colors" />
              </div>
              {vm.configError && <div role="alert" className="rounded-control border border-relic-danger/30 bg-relic-danger-subtle p-3 text-xs text-relic-danger">{vm.configError}</div>}
              {vm.configSaved && (
                <div role="status" className="rounded-control border border-relic-ok/30 bg-relic-ok-subtle p-3 text-xs text-relic-ok flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>Configuración guardada correctamente.</span>
                </div>
              )}
              <div className="flex justify-end">
                <button type="submit" disabled={vm.isSavingConfig || vm.isLoadingConfig} className="px-5 py-2.5 rounded-control bg-relic-accent hover:bg-relic-accent-hover disabled:opacity-50 text-relic-accent-fg text-xs sm:text-sm font-medium flex items-center gap-2 transition-all duration-200 cursor-pointer">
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
              <div className="p-2.5 rounded-card bg-relic-surface-2 border border-relic-border shrink-0">
                <FolderOpen className="w-4 h-4 text-relic-muted" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-relic-text">Archivos de trabajo</h2>
                <p className="text-xs text-relic-muted truncate mt-0.5">Espacio privado de archivos aislado para tu cuenta.</p>
              </div>
            </div>
            <button type="button" onClick={() => vm.setIsSandboxOpen(true)} className="px-4 py-2 rounded-control bg-relic-accent hover:bg-relic-accent-hover text-relic-accent-fg text-xs font-medium flex items-center gap-2 transition-all duration-200 cursor-pointer shrink-0">
              <FolderOpen className="w-3.5 h-3.5" />
              <span>Explorar archivos</span>
            </button>
          </div>
        </section>
      </div>
      <RelicFileExplorerModal isOpen={vm.isSandboxOpen} onClose={() => vm.setIsSandboxOpen(false)} initialPath={vm.sandboxPath} title="Archivos de trabajo" />
    </main>
  );
};

export default UserConfigView;
