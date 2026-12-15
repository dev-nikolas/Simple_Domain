import React from 'react';
import { CheckCircle2, Cloud, Cpu, Lock, Server, ShieldCheck, Star } from 'lucide-react';
import { ModelFamilyLogo } from '../../components/models/ModelFamilyLogo';
import { ModelOriginBadge } from '../../components/models/ModelOriginBadge';
import { ExternalCredentialsPanel } from '../../components/credentials/ExternalCredentialsPanel';
import type { CloudAvailableModelItem } from '../../services/controlPlaneService';
import type { InstalledRelicModel } from '../../types/models';
import type { ModelOrigin } from '../../types/externalProviders';

export function formatCleanModelName(id: string, installed?: InstalledRelicModel | null): string {
  if (installed?.displayName) return installed.displayName;
  const parts = String(id || '').split('/').filter(Boolean);
  const tail = parts[parts.length - 1] || id;
  return tail.replace(/\.(relic|gguf)$/i, '');
}

export interface HostModelRow {
  id: string;
  displayName: string;
  origin: ModelOrigin;
  isRecommended: boolean;
  isInstalledOnHost: boolean;
  isActiveOnEngine: boolean;
  sizeLabel: string | null;
}

export const HostModelsSection: React.FC<{
  rows: HostModelRow[];
  isRemoteWebClient: boolean;
  selectedChatModelId: string | null;
  onSelectChatModel?: (modelId: string, credentialId?: string | null) => void;
  isLoading: boolean;
  hasData: boolean;
}> = ({ rows, isRemoteWebClient, selectedChatModelId, onSelectChatModel, isLoading, hasData }) => (
  <section className="rounded-2xl bg-surface border border-white/10 p-5 sm:p-6 space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-sm font-semibold text-white flex items-center gap-2">
        {isRemoteWebClient ? <Server className="w-4 h-4 text-sky-400" /> : <Cpu className="w-4 h-4 text-emerald-400" />}
        <span>{isRemoteWebClient ? 'Modelos en Servidor VPS' : 'Modelos en Equipo Local'}</span>
        <span className="font-mono text-xs text-gray-400 font-normal">({rows.length})</span>
      </h2>
      <span className="text-xs text-gray-400">
        {isRemoteWebClient ? 'Ejecución remota en la VPS · 0 MB en tu equipo' : 'Instalados en tu disco local'}
      </span>
    </div>

    {isLoading && !hasData ? (
      <p className="text-xs sm:text-sm text-gray-400 py-4">Verificando modelos instalados en el servidor…</p>
    ) : rows.length === 0 ? (
      <div className="py-4 space-y-1">
        <p className="text-sm font-medium text-gray-200">
          {isRemoteWebClient ? 'No hay modelos habilitados en el servidor VPS para este filtro' : 'No hay modelos locales instalados'}
        </p>
        <p className="text-xs text-gray-400">
          {isRemoteWebClient ? 'Puedes usar modelos Cloud propios (BYOK) o pedir al administrador que habilite un modelo en la VPS.' : 'Descarga o activa un modelo local, o configura tus API Keys Cloud abajo.'}
        </p>
      </div>
    ) : (
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {rows.map((row) => {
          const isSelected = selectedChatModelId === row.id || (!selectedChatModelId && row.isActiveOnEngine);
          return (
            <div key={row.id} className="rounded-2xl bg-surface-elevated/70 border border-white/10 hover:border-white/20 transition-all duration-200 p-4 flex flex-col justify-between gap-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <ModelFamilyLogo modelIdOrName={row.displayName} size={40} />
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-medium text-white truncate" title={row.id}>{row.displayName}</div>
                    <div className="text-xs text-gray-400 flex flex-wrap items-center gap-1.5 mt-0.5">
                      <span>{row.isActiveOnEngine ? 'Activo en motor' : row.isInstalledOnHost ? (isRemoteWebClient ? 'Instalado en VPS' : 'Instalado en disco') : 'No descargado en servidor'}</span>
                      {row.sizeLabel && <span>· {row.sizeLabel}</span>}
                    </div>
                  </div>
                </div>
                <ModelOriginBadge origin={row.origin} />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/5">
                <div className="flex items-center gap-1.5">
                  {row.isRecommended && (
                    <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-amber-500/15 border border-amber-500/30 text-amber-200 inline-flex items-center gap-1">
                      <Star className="w-2.5 h-2.5" /> Recomendado
                    </span>
                  )}
                  <span className={`px-2 py-0.5 rounded-full text-xs font-medium border ${row.isInstalledOnHost ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300' : 'bg-amber-500/15 border-amber-500/30 text-amber-200'}`}>
                    {row.isInstalledOnHost ? 'Verificado en servidor' : 'Pendiente en servidor'}
                  </span>
                </div>
                {onSelectChatModel && row.isInstalledOnHost && (
                  <button
                    type="button"
                    onClick={() => onSelectChatModel(row.id, null)}
                    className={`px-3 py-1 rounded-full text-xs font-medium border cursor-pointer transition-colors ${isSelected ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-200' : 'bg-canvas border-white/10 text-gray-200 hover:border-relic-border-strong'}`}
                  >
                    {isSelected ? 'En uso en chat' : 'Usar en chat'}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    )}
  </section>
);

export const CloudModelsSection: React.FC<{
  managedCloudModels: CloudAvailableModelItem[];
  personalCloudModels: CloudAvailableModelItem[];
  airgapped: boolean;
  isLocalMode: boolean;
  hasToken: boolean;
  selectedChatModelId: string | null;
  onSelectChatModel?: (modelId: string, credentialId?: string | null) => void;
  onCredentialsChanged: () => void;
}> = ({
  managedCloudModels,
  personalCloudModels,
  airgapped,
  isLocalMode,
  hasToken,
  selectedChatModelId,
  onSelectChatModel,
  onCredentialsChanged,
}) => (
  <div className="space-y-4">
    <section className="rounded-2xl bg-surface border border-white/10 p-5 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-white flex items-center gap-2">
          <Cloud className="w-4 h-4 text-purple-400" />
          <span>Modelos Cloud (Administrados y Propios BYOK)</span>
        </h2>
        {airgapped && (
          <span className="px-2.5 py-0.5 rounded-full text-xs font-mono bg-red-500/15 border border-red-500/30 text-red-300 inline-flex items-center gap-1">
            <Lock className="w-3 h-3" /> Modo Solo Local (Air-Gapped)
          </span>
        )}
      </div>

      {managedCloudModels.length === 0 && personalCloudModels.length === 0 ? (
        <p className="text-xs text-gray-400">
          Aún no hay modelos Cloud activos. Agrega tu propia API Key abajo (Gemini, Qwen, OpenAI-compatible, AWS Bedrock o Azure OpenAI) para usarla de forma independiente en tu cuenta.
        </p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {[...managedCloudModels, ...personalCloudModels].map((item) => {
            const isSelected = selectedChatModelId === item.id;
            const isManaged = item.cloudScope === 'org_managed';
            return (
              <div key={`${item.cloudScope}-${item.credentialId || item.id}`} className="rounded-2xl bg-surface-elevated/70 border border-white/10 p-4 flex flex-col justify-between gap-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-medium text-white truncate">{item.label}</div>
                    <div className="text-xs text-gray-400 font-mono truncate mt-0.5">{item.id}</div>
                  </div>
                  <span className={`px-2 py-0.5 rounded-full text-xs font-medium border shrink-0 ${isManaged ? 'bg-sky-500/15 border-sky-500/30 text-sky-300' : 'bg-purple-500/15 border-purple-500/30 text-purple-300'}`}>
                    {isManaged ? 'Cloud · Administrado' : 'Cloud · Propio (BYOK)'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/5 text-xs text-gray-400">
                  <span className="inline-flex items-center gap-1">
                    <ShieldCheck className="w-3 h-3 text-emerald-400" />
                    {item.maskedHint ? `Llave ${item.maskedHint}` : item.provider}
                  </span>
                  {onSelectChatModel && !airgapped && (
                    <button
                      type="button"
                      onClick={() => onSelectChatModel(item.id, item.credentialId || null)}
                      className={`px-3 py-1 rounded-full text-xs font-medium border cursor-pointer transition-colors ${isSelected ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-200' : 'bg-canvas border-white/10 text-gray-200 hover:border-purple-400'}`}
                    >
                      {isSelected ? <span className="inline-flex items-center gap-1"><CheckCircle2 className="w-3 h-3" /> En uso</span> : 'Usar en chat'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>

    <ExternalCredentialsPanel isLocalMode={isLocalMode} hasToken={hasToken} onChanged={onCredentialsChanged} />
  </div>
);
