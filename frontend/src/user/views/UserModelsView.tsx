import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Cpu, Globe, RefreshCw } from 'lucide-react';
import { AvailableModelsResponse, CloudAvailableModelItem, controlPlaneService, getStoredToken } from '../../services/controlPlaneService';
import { listLocalExternalCredentials } from '../../services/externalCredentialsApi';
import { inferModelOrigin, ModelOriginFilterBar } from '../../components/models/ModelOriginBadge';
import { HardwareTierEstimatorCard } from '../../components/models/HardwareTierEstimatorCard';
import { detectBrowserTopology } from '../../utils/connectionTopology';
import type { InstalledRelicModel } from '../../types/models';
import type { ModelOrigin } from '../../types/externalProviders';
import { CloudModelsSection, formatCleanModelName, HostModelRow, HostModelsSection } from './UserModelsSections';

interface UserModelsViewProps {
  onBackToChat: () => void;
  installedHostModels?: InstalledRelicModel[];
  activeHostModelId?: string | null;
  engineOnline?: boolean;
  isLocalMode?: boolean;
  selectedChatModelId?: string | null;
  onSelectChatModel?: (modelId: string, credentialId?: string | null) => void;
  onRefreshHostModels?: () => void;
}

export const UserModelsView: React.FC<UserModelsViewProps> = ({
  installedHostModels = [],
  activeHostModelId = null,
  engineOnline = false,
  isLocalMode = false,
  selectedChatModelId = null,
  onSelectChatModel,
  onRefreshHostModels,
}) => {
  const topo = useMemo(() => detectBrowserTopology(), []);
  const hasToken = Boolean(getStoredToken());
  const [data, setData] = useState<AvailableModelsResponse | null>(null);
  const [localByokModels, setLocalByokModels] = useState<CloudAvailableModelItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [originFilter, setOriginFilter] = useState<'all' | ModelOrigin>('all');

  const loadModels = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      if (isLocalMode && !hasToken) {
        const creds = await listLocalExternalCredentials().catch(() => []);
        setLocalByokModels(creds.filter((c) => c.enabled).map((c) => ({
          id: `${c.provider === 'aws_bedrock' ? 'bedrock' : c.provider === 'azure_openai' ? 'azure' : c.provider === 'qwen' ? 'qwen_cloud' : c.provider === 'openai_compatible' ? 'openai' : c.provider}:${c.deployment || 'default'}`,
          credentialId: c.id,
          provider: c.provider,
          label: c.label,
          maskedHint: c.maskedHint,
          cloudScope: 'personal_byok',
        })));
        setData({ enabledModels: installedHostModels.map((m) => m.id), recommended: [], managedCloudModels: [], personalCloudModels: [] });
      } else {
        const res = await controlPlaneService.getAvailableModels();
        setData({
          enabledModels: Array.isArray(res.enabledModels) ? res.enabledModels : [],
          recommended: Array.isArray(res.recommended) ? res.recommended : [],
          managedCloudModels: Array.isArray(res.managedCloudModels) ? res.managedCloudModels : [],
          personalCloudModels: Array.isArray(res.personalCloudModels) ? res.personalCloudModels : [],
          airgapped: Boolean(res.airgapped),
        });
      }
      onRefreshHostModels?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron cargar los modelos disponibles.');
    } finally {
      setIsLoading(false);
    }
  }, [hasToken, installedHostModels, isLocalMode, onRefreshHostModels]);

  useEffect(() => {
    void loadModels();
  }, [loadModels]);

  const installedById = useMemo(() => {
    const map = new Map<string, InstalledRelicModel>();
    for (const m of installedHostModels) map.set(m.id.toLowerCase(), m);
    return map;
  }, [installedHostModels]);

  const recommendedSet = useMemo(() => new Set(data?.recommended ?? []), [data?.recommended]);

  const hostRows: HostModelRow[] = useMemo(() => {
    const sourceIds = (data?.enabledModels && data.enabledModels.length > 0)
      ? data.enabledModels
      : installedHostModels.map((m) => m.id);
    return sourceIds
      .map((id): HostModelRow => {
        const inst = installedById.get(id.toLowerCase()) || null;
        const origin = inferModelOrigin(id, inst?.origin, topo.hostModelOrigin);
        const sizeLabel = inst?.sizeBytes ? `${(inst.sizeBytes / (1024 ** 3)).toFixed(2)} GB` : null;
        return {
          id,
          displayName: formatCleanModelName(id, inst),
          origin,
          isRecommended: recommendedSet.has(id),
          isInstalledOnHost: Boolean(inst) || installedHostModels.length === 0 && engineOnline,
          isActiveOnEngine: Boolean(activeHostModelId && activeHostModelId.toLowerCase() === id.toLowerCase()),
          sizeLabel,
        };
      })
      .filter((r) => r.origin !== 'cloud')
      .filter((r) => originFilter === 'all' || r.origin === originFilter);
  }, [activeHostModelId, data?.enabledModels, engineOnline, installedById, installedHostModels, originFilter, recommendedSet, topo.hostModelOrigin]);

  const availableOrigins: ModelOrigin[] = topo.isRemoteWebClient ? ['vps', 'cloud'] : ['local', 'cloud'];
  const showHostSection = originFilter === 'all' || originFilter === topo.hostModelOrigin;
  const showCloudSection = originFilter === 'all' || originFilter === 'cloud';

  return (
    <main className="flex-1 overflow-y-auto bg-canvas text-gray-200 p-4 sm:p-8 font-sans">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
          <div className="flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-relic-surface-2 border border-relic-border flex items-center justify-center shrink-0">
              <Cpu className="w-5 h-5 text-relic-muted" />
            </div>
            <div>
              <h1 className="font-display text-xl sm:text-2xl font-semibold text-white tracking-tight">
                Modelos Disponibles
              </h1>
              <p className="text-xs sm:text-sm text-gray-400 mt-0.5">
                {topo.isRemoteWebClient
                  ? `Conectado a ${topo.label} (${topo.host}) · Los modelos del servidor corren en la VPS (0 MB en tu PC).`
                  : 'Ejecución local en este dispositivo y acceso a tus credenciales Cloud BYOK.'}
              </p>
            </div>
          </div>
          <button type="button" onClick={() => void loadModels()} disabled={isLoading} className="px-4 py-2 rounded-full bg-surface-elevated hover:bg-surface-hover border border-white/10 text-xs font-medium text-gray-200 hover:text-white flex items-center gap-2 transition-all duration-200 cursor-pointer disabled:opacity-50">
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-relic-muted' : ''}`} />
            <span>{isLoading ? 'Actualizando...' : 'Actualizar'}</span>
          </button>
        </div>

        <div className="rounded-2xl bg-surface border border-white/10 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 text-gray-300">
            <Globe className="w-4 h-4 text-sky-400 shrink-0" />
            <span>Topología detectada: <strong className="text-white">{topo.label}</strong> (<span className="font-mono">{topo.host}</span>)</span>
          </div>
          <span className={`px-2.5 py-0.5 rounded-full text-xs font-mono border ${engineOnline ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300' : 'bg-amber-500/15 border-amber-500/30 text-amber-200'}`}>
            {engineOnline ? 'Motor conectado' : 'Motor en espera'}
          </span>
        </div>

        {error && (
          <div role="alert" className="rounded-2xl border border-relic-danger/40 bg-relic-danger-subtle p-4 text-xs sm:text-sm text-danger-soft flex flex-wrap items-center justify-between gap-3">
            <span>{error}</span>
            <button type="button" onClick={() => void loadModels()} disabled={isLoading} className="px-3 py-1.5 rounded-full bg-surface-elevated hover:bg-surface-hover border border-white/10 text-gray-200 text-xs font-medium cursor-pointer">
              Reintentar
            </button>
          </div>
        )}

        <ModelOriginFilterBar selected={originFilter} onSelect={setOriginFilter} availableOrigins={availableOrigins} />

        {showHostSection && (
          <HostModelsSection
            rows={hostRows}
            isRemoteWebClient={topo.isRemoteWebClient}
            selectedChatModelId={selectedChatModelId}
            onSelectChatModel={onSelectChatModel}
            isLoading={isLoading}
            hasData={Boolean(data)}
          />
        )}

        {showCloudSection && (
          <CloudModelsSection
            managedCloudModels={data?.managedCloudModels ?? []}
            personalCloudModels={isLocalMode && !hasToken ? localByokModels : (data?.personalCloudModels ?? [])}
            airgapped={Boolean(data?.airgapped)}
            isLocalMode={isLocalMode}
            hasToken={hasToken}
            selectedChatModelId={selectedChatModelId}
            onSelectChatModel={onSelectChatModel}
            onCredentialsChanged={() => void loadModels()}
          />
        )}

        {!topo.isRemoteWebClient && <HardwareTierEstimatorCard />}
      </div>
    </main>
  );
};

export default UserModelsView;
