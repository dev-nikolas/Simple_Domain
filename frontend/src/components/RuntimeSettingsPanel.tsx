/**
 * Simple Domain — RuntimeSettingsPanel
 * Panel unificado de configuración local del motor RELIC + activación de Modo Nube vía Gateway.
 */

import React, { useEffect, useState, useCallback } from 'react';
import { AlertTriangle, CheckCircle2, Cloud, Network, RefreshCw, Server } from 'lucide-react';
import {
  CloudStrategy,
  ComposeProfile,
  FabricStatusResponse,
  GatewayRuntimeStatus,
  RelicRuntimeConfig,
  runtimeApi,
} from '../services/runtimeApi';
import { RuntimeLocalSection } from './RuntimeLocalSection';
import { RuntimeCloudSection } from './RuntimeCloudSection';

const DEFAULT_CONFIG: RelicRuntimeConfig = {
  profile: 'balanced',
  backend: 'cpu',
  threads: 0,
  spin_wait_us: 200,
  prefix_cache_enabled: true,
  kv_quant: 'q8_0',
  speculative_enabled: true,
  speculative_k: 4,
  sam_enabled: true,
  deterministic_strict: false,
  sandbox_tier: 'off',
  sandbox_timeout_ms: 5000,
  sandbox_max_memory_mb: 128,
  sandbox_allow_network: false,
  toolbox_dir: 'tools/sandbox_pack',
  python_pack_path: '',
  fabric_mode: 'standalone',
  fabric_transport: 'http',
  fabric_endpoint: '',
};

export const RuntimeSettingsPanel: React.FC = () => {
  const [status, setStatus] = useState<GatewayRuntimeStatus | null>(null);
  const [fabric, setFabric] = useState<FabricStatusResponse | null>(null);
  const [cfg, setCfg] = useState<RelicRuntimeConfig>(DEFAULT_CONFIG);

  const [cloudStrategy, setCloudStrategy] = useState<CloudStrategy>('remote-cluster');
  const [cloudEndpointsText, setCloudEndpointsText] = useState<string>('http://127.0.0.1:8082');
  const [cloudComposeProfile, setCloudComposeProfile] = useState<ComposeProfile>('cloud-cluster');
  const [cloudApiKeyRef, setCloudApiKeyRef] = useState<string>('RELIC_CLOUD_API_KEY');
  const [fallbackToLocal, setFallbackToLocal] = useState<boolean>(true);
  const [stopContainersOnDeactivate, setStopContainersOnDeactivate] = useState<boolean>(false);

  const [loading, setLoading] = useState<boolean>(true);
  const [savingEngine, setSavingEngine] = useState<boolean>(false);
  const [togglingCloud, setTogglingCloud] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'warn' | 'err'; text: string } | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [rt, fab] = await Promise.all([
        runtimeApi.getGatewayRuntime(),
        runtimeApi.getFabricStatus().catch(() => null),
      ]);
      setStatus(rt);
      setFabric(fab);
      if (rt.engineConfig) setCfg({ ...DEFAULT_CONFIG, ...rt.engineConfig });
      if (rt.cloud) {
        setCloudStrategy(rt.cloud.strategy || 'remote-cluster');
        const list =
          rt.cloud.endpoints && rt.cloud.endpoints.length > 0
            ? rt.cloud.endpoints
            : rt.cloud.endpoint
              ? [rt.cloud.endpoint]
              : ['http://127.0.0.1:8082'];
        setCloudEndpointsText(list.join('\n'));
        setCloudComposeProfile(rt.cloud.composeProfile || 'cloud-cluster');
        setCloudApiKeyRef(rt.cloud.apiKeyRef || 'RELIC_CLOUD_API_KEY');
        setFallbackToLocal(rt.cloud.fallbackToLocal !== false);
      }
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'No se pudo consultar el estado del Gateway.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleSaveEngineConfig = async () => {
    setSavingEngine(true);
    setFeedback(null);
    try {
      const res = await runtimeApi.updateRuntimeConfig(cfg);
      if (res.config) setCfg({ ...DEFAULT_CONFIG, ...res.config });
      setFeedback({
        type: res.requiresReload ? 'warn' : 'ok',
        text: res.requiresReload
          ? 'Configuración guardada en models/runtime.json. Los cambios de backend o KV-quant requieren recargar el modelo.'
          : res.engineApplied
            ? 'Configuración aplicada en caliente al motor RELIC y persistida en models/runtime.json.'
            : 'Motor offline: configuración guardada en models/runtime.json para el próximo arranque.',
      });
      await loadAll();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Error aplicando configuración del motor.' });
    } finally {
      setSavingEngine(false);
    }
  };

  const handleActivateCloud = async () => {
    setTogglingCloud(true);
    setFeedback(null);
    try {
      const parsedEndpoints = cloudEndpointsText.split(/[\n,]+/).map((s) => s.trim()).filter(Boolean);
      const res = await runtimeApi.activateCloudMode({
        strategy: cloudStrategy,
        mode: fallbackToLocal ? 'hybrid' : 'cloud',
        endpoint: parsedEndpoints[0] || 'http://127.0.0.1:8082',
        endpoints: parsedEndpoints,
        apiKeyRef: cloudApiKeyRef.trim(),
        composeProfile: cloudComposeProfile,
        fallbackToLocal,
      });
      setFeedback({ type: 'ok', text: `Modo Nube activo (${res.mode}) -> ${res.activeEngineUrl}` });
      await loadAll();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'No se pudo activar el Modo Nube.' });
    } finally {
      setTogglingCloud(false);
    }
  };

  const handleDeactivateCloud = async () => {
    setTogglingCloud(true);
    setFeedback(null);
    try {
      const res = await runtimeApi.deactivateCloudMode(stopContainersOnDeactivate);
      setFeedback({
        type: 'ok',
        text: `Enrutamiento devuelto a motor Local (${res.activeEngineUrl})${res.stoppedContainers ? ' — contenedores detenidos.' : '.'}`,
      });
      await loadAll();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Error desactivando Modo Nube.' });
    } finally {
      setTogglingCloud(false);
    }
  };

  const isCloudRequested = Boolean(status?.cloud?.active && status?.mode !== 'local');
  const isFallbackActive = Boolean(isCloudRequested && status?.activeTarget === 'local');
  const badgeMode = isFallbackActive ? 'Fallback' : status?.activeTarget === 'cloud' ? 'Cloud' : 'Local';
  const badgeClasses =
    badgeMode === 'Cloud'
      ? 'bg-cyan-950/60 border-cyan-500/60 text-cyan-200'
      : badgeMode === 'Fallback'
        ? 'bg-amber-950/60 border-amber-500/60 text-amber-200'
        : 'bg-emerald-950/60 border-emerald-500/60 text-emerald-200';

  return (
    <div className="space-y-5">
      <div className="p-4 bg-[#0a0c14] border border-[#232736] rounded-xl flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <span className={`px-2.5 py-1 rounded-md border text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 ${badgeClasses}`}>
            {badgeMode === 'Cloud' ? <Cloud className="w-3.5 h-3.5" /> : <Server className="w-3.5 h-3.5" />}
            <span>{badgeMode}</span>
          </span>
          <div className="text-xs text-gray-300">
            <span className="text-gray-500">Target activo: </span>
            <code className="text-cyber-red">{status?.activeEngineUrl || 'http://127.0.0.1:8080'}</code>
          </div>
          <div className="flex items-center gap-1.5 text-xs px-2.5 py-1 rounded bg-[#101117] border border-[#232736] text-gray-300">
            <Network className="w-3.5 h-3.5 text-cyan-400" />
            <span>
              Fabric: <strong className="text-white">{String(fabric?.engine?.mode || cfg.fabric_mode)}</strong>
              {' / '}
              <span className="text-cyan-300">{String(fabric?.engine?.transport || cfg.fabric_transport)}</span>
              {fabric?.gatewayCluster && fabric.gatewayCluster.totalCloudNodes > 0 && (
                <span className="text-gray-400 ml-1.5">
                  ({fabric.gatewayCluster.healthyCloudNodes}/{fabric.gatewayCluster.totalCloudNodes} nodos OK)
                </span>
              )}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void loadAll()}
          disabled={loading}
          className="px-3 py-1.5 bg-[#101117] hover:bg-[#1a1b24] border border-[#232736] text-gray-200 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Actualizar</span>
        </button>
      </div>

      {feedback && (
        <div
          className={`p-3 rounded-xl border text-xs flex items-center gap-2 ${
            feedback.type === 'ok'
              ? 'bg-emerald-950/40 border-emerald-600/50 text-emerald-200'
              : feedback.type === 'warn'
                ? 'bg-amber-950/40 border-amber-500/50 text-amber-200'
                : 'bg-red-950/50 border-cyber-red text-red-200'
          }`}
        >
          {feedback.type === 'ok' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
          <span className="select-text">{feedback.text}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <RuntimeLocalSection
          cfg={cfg}
          setCfg={setCfg}
          savingEngine={savingEngine}
          onSave={() => void handleSaveEngineConfig()}
        />
        <RuntimeCloudSection
          isCloudRequested={isCloudRequested}
          cloudStrategy={cloudStrategy}
          setCloudStrategy={setCloudStrategy}
          cloudEndpointsText={cloudEndpointsText}
          setCloudEndpointsText={setCloudEndpointsText}
          cloudComposeProfile={cloudComposeProfile}
          setCloudComposeProfile={setCloudComposeProfile}
          cloudApiKeyRef={cloudApiKeyRef}
          setCloudApiKeyRef={setCloudApiKeyRef}
          fallbackToLocal={fallbackToLocal}
          setFallbackToLocal={setFallbackToLocal}
          stopContainersOnDeactivate={stopContainersOnDeactivate}
          setStopContainersOnDeactivate={setStopContainersOnDeactivate}
          togglingCloud={togglingCloud}
          onActivateCloud={() => void handleActivateCloud()}
          onDeactivateCloud={() => void handleDeactivateCloud()}
        />
      </div>
    </div>
  );
};

export default RuntimeSettingsPanel;
