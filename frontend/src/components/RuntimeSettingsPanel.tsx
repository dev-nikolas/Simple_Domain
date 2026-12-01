/**
 * Simple Domain — RuntimeSettingsPanel
 * Panel unificado de configuración local del motor RELIC + activación de Modo Nube vía Gateway.
 */

import React, { useEffect, useState, useCallback } from 'react';
import {
  Cloud,
  CloudOff,
  Cpu,
  Shield,
  Sliders,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Network,
  Zap,
  Server,
} from 'lucide-react';
import {
  CloudStrategy,
  ComposeProfile,
  FabricStatusResponse,
  GatewayRuntimeStatus,
  KvQuantMode,
  RelicRuntimeConfig,
  RuntimeBackend,
  RuntimeProfile,
  SandboxTier,
  controlPlaneService,
} from '../services/controlPlaneService';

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
        controlPlaneService.getGatewayRuntime(),
        controlPlaneService.getFabricStatus().catch(() => null),
      ]);
      setStatus(rt);
      setFabric(fab);
      if (rt.engineConfig) {
        setCfg({ ...DEFAULT_CONFIG, ...rt.engineConfig });
      }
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
      const res = await controlPlaneService.updateRuntimeConfig(cfg);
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
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Error aplicando configuración del motor.',
      });
    } finally {
      setSavingEngine(false);
    }
  };

  const handleActivateCloud = async () => {
    setTogglingCloud(true);
    setFeedback(null);
    try {
      const parsedEndpoints = cloudEndpointsText
        .split(/[\n,]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await controlPlaneService.activateCloudMode({
        strategy: cloudStrategy,
        mode: fallbackToLocal ? 'hybrid' : 'cloud',
        endpoint: parsedEndpoints[0] || 'http://127.0.0.1:8082',
        endpoints: parsedEndpoints,
        apiKeyRef: cloudApiKeyRef.trim(),
        composeProfile: cloudComposeProfile,
        fallbackToLocal,
      });
      setFeedback({
        type: 'ok',
        text: `Modo Nube activo (${res.mode}) -> ${res.activeEngineUrl}`,
      });
      await loadAll();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'No se pudo activar el Modo Nube.',
      });
    } finally {
      setTogglingCloud(false);
    }
  };

  const handleDeactivateCloud = async () => {
    setTogglingCloud(true);
    setFeedback(null);
    try {
      const res = await controlPlaneService.deactivateCloudMode(stopContainersOnDeactivate);
      setFeedback({
        type: 'ok',
        text: `Enrutamiento devuelto a motor Local (${res.activeEngineUrl})${res.stoppedContainers ? ' — contenedores detenidos.' : '.'}`,
      });
      await loadAll();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Error desactivando Modo Nube.',
      });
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
      {/* Estado Live: Target Badge + Fabric Status */}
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

      {/* Feedback Banner */}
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
          {feedback.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          )}
          <span className="select-text">{feedback.text}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* COLUMNA 1: Motor Local (RELIC Engine Runtime Config) */}
        <section className="p-5 bg-[#101117] border border-[#232736] rounded-xl space-y-4">
          <div className="flex items-center justify-between border-b border-[#232736] pb-3">
            <div className="flex items-center gap-2">
              <Sliders className="w-4 h-4 text-cyber-red" />
              <h2 className="font-tech text-sm font-black uppercase tracking-wider text-white">
                Motor RELIC Local
              </h2>
            </div>
            <span className="text-[11px] text-gray-500">models/runtime.json</span>
          </div>

          {/* Perfil & Backend */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block space-y-1 text-xs">
              <span className="text-gray-400 font-bold uppercase text-[11px]">Perfil de Energía</span>
              <select
                value={cfg.profile}
                onChange={(e) => setCfg((prev) => ({ ...prev, profile: e.target.value as RuntimeProfile }))}
                className="w-full bg-[#050508] border border-[#232736] rounded-lg px-2.5 py-2 text-gray-100 focus:border-cyber-red focus:outline-none"
              >
                <option value="eco">eco (bajo consumo, 0 spin)</option>
                <option value="balanced">balanced (equilibrado)</option>
                <option value="max">max (máximo rendimiento)</option>
              </select>
            </label>

            <label className="block space-y-1 text-xs">
              <span className="text-gray-400 font-bold uppercase text-[11px]">Compute Backend</span>
              <select
                value={cfg.backend}
                onChange={(e) => setCfg((prev) => ({ ...prev, backend: e.target.value as RuntimeBackend }))}
                className="w-full bg-[#050508] border border-[#232736] rounded-lg px-2.5 py-2 text-gray-100 focus:border-cyber-red focus:outline-none"
              >
                <option value="cpu">cpu (AVX2 / AVX-512)</option>
                <option value="vulkan_hybrid">vulkan_hybrid (iGPU + CPU)</option>
              </select>
            </label>
          </div>

          {/* KV Quant & Speculative K */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="block space-y-1 text-xs">
              <span className="text-gray-400 font-bold uppercase text-[11px]">KV Quant</span>
              <select
                value={cfg.kv_quant}
                onChange={(e) => setCfg((prev) => ({ ...prev, kv_quant: e.target.value as KvQuantMode }))}
                className="w-full bg-[#050508] border border-[#232736] rounded-lg px-2.5 py-2 text-gray-100 focus:border-cyber-red focus:outline-none"
              >
                <option value="q8_0">q8_0 (estándar)</option>
                <option value="q4_fwht">q4_fwht (FWHT largo ctx)</option>
                <option value="f16">f16 (alta precisión)</option>
              </select>
            </label>

            <label className="block space-y-1 text-xs">
              <span className="text-gray-400 font-bold uppercase text-[11px]">Hilos (0=auto)</span>
              <input
                type="number"
                min={0}
                max={128}
                value={cfg.threads}
                onChange={(e) => setCfg((prev) => ({ ...prev, threads: Math.max(0, Number(e.target.value) || 0) }))}
                className="w-full bg-[#050508] border border-[#232736] rounded-lg px-2.5 py-2 text-gray-100 focus:border-cyber-red focus:outline-none"
              />
            </label>

            <label className="block space-y-1 text-xs">
              <span className="text-gray-400 font-bold uppercase text-[11px]">Speculative K</span>
              <input
                type="number"
                min={1}
                max={8}
                value={cfg.speculative_k}
                onChange={(e) =>
                  setCfg((prev) => ({ ...prev, speculative_k: Math.max(1, Math.min(8, Number(e.target.value) || 4)) }))
                }
                className="w-full bg-[#050508] border border-[#232736] rounded-lg px-2.5 py-2 text-gray-100 focus:border-cyber-red focus:outline-none"
              />
            </label>
          </div>

          {/* Feature Toggles */}
          <div className="space-y-2 pt-1">
            <label className="flex items-center justify-between p-2.5 bg-[#0a0c14] border border-[#1f2333] rounded-lg text-xs cursor-pointer">
              <span className="text-gray-200 flex items-center gap-2">
                <Zap className="w-3.5 h-3.5 text-amber-400" />
                Prefix Cache (Radix KV multi-sesión)
              </span>
              <input
                type="checkbox"
                checked={cfg.prefix_cache_enabled}
                onChange={(e) => setCfg((prev) => ({ ...prev, prefix_cache_enabled: e.target.checked }))}
                className="accent-cyber-red w-4 h-4 cursor-pointer"
              />
            </label>

            <label className="flex items-center justify-between p-2.5 bg-[#0a0c14] border border-[#1f2333] rounded-lg text-xs cursor-pointer">
              <span className="text-gray-200 flex items-center gap-2">
                <Cpu className="w-3.5 h-3.5 text-cyan-400" />
                SAM-Decoding & Speculative Cascade
              </span>
              <input
                type="checkbox"
                checked={cfg.sam_enabled && cfg.speculative_enabled}
                onChange={(e) =>
                  setCfg((prev) => ({
                    ...prev,
                    sam_enabled: e.target.checked,
                    speculative_enabled: e.target.checked,
                  }))
                }
                className="accent-cyber-red w-4 h-4 cursor-pointer"
              />
            </label>

            <label className="flex items-center justify-between p-2.5 bg-[#0a0c14] border border-[#1f2333] rounded-lg text-xs cursor-pointer">
              <span className="text-gray-200 flex items-center gap-2">
                <Shield className="w-3.5 h-3.5 text-emerald-400" />
                Determinismo Estricto (--deterministic-strict)
              </span>
              <input
                type="checkbox"
                checked={cfg.deterministic_strict}
                onChange={(e) => setCfg((prev) => ({ ...prev, deterministic_strict: e.target.checked }))}
                className="accent-cyber-red w-4 h-4 cursor-pointer"
              />
            </label>
          </div>

          {/* Sandbox Tier & Python Pack */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <label className="block space-y-1 text-xs">
              <span className="text-gray-400 font-bold uppercase text-[11px]">Sandbox Tier</span>
              <select
                value={cfg.sandbox_tier}
                onChange={(e) => setCfg((prev) => ({ ...prev, sandbox_tier: e.target.value as SandboxTier }))}
                className="w-full bg-[#050508] border border-[#232736] rounded-lg px-2.5 py-2 text-gray-100 focus:border-cyber-red focus:outline-none"
              >
                <option value="off">off (desactivado)</option>
                <option value="syntax">syntax (verificación estática)</option>
                <option value="wasm-t1">wasm-t1 (WAMR ligero)</option>
                <option value="kernel-t2">kernel-t2 (OS Landlock/JobObject)</option>
                <option value="microvm-t3">microvm-t3 (Linux KVM / Nube)</option>
              </select>
            </label>

            <label className="block space-y-1 text-xs">
              <span className="text-gray-400 font-bold uppercase text-[11px]">Python Pack Path (opcional)</span>
              <input
                type="text"
                placeholder="tools/python_pack/python"
                value={cfg.python_pack_path}
                onChange={(e) => setCfg((prev) => ({ ...prev, python_pack_path: e.target.value }))}
                className="w-full bg-[#050508] border border-[#232736] rounded-lg px-2.5 py-2 text-gray-100 placeholder:text-gray-600 focus:border-cyber-red focus:outline-none"
              />
            </label>
          </div>

          <button
            type="button"
            onClick={() => void handleSaveEngineConfig()}
            disabled={savingEngine}
            className="w-full py-2.5 bg-cyber-red hover:bg-red-600 text-white font-tech text-xs font-black uppercase tracking-wider rounded-lg transition-colors cursor-pointer disabled:opacity-50"
          >
            {savingEngine ? 'Aplicando configuración...' : 'Guardar y Aplicar al Motor'}
          </button>
        </section>

        {/* COLUMNA 2: Activación Modo Nube vía Gateway */}
        <section className="p-5 bg-[#101117] border border-[#232736] rounded-xl space-y-4">
          <div className="flex items-center justify-between border-b border-[#232736] pb-3">
            <div className="flex items-center gap-2">
              <Cloud className="w-4 h-4 text-cyan-400" />
              <h2 className="font-tech text-sm font-black uppercase tracking-wider text-white">
                Modo Nube (Gateway Orchestrator)
              </h2>
            </div>
            <span className={`text-[11px] font-bold ${isCloudRequested ? 'text-cyan-400' : 'text-gray-500'}`}>
              {isCloudRequested ? 'ACTIVADO' : 'LOCAL'}
            </span>
          </div>

          <label className="block space-y-1 text-xs">
            <span className="text-gray-400 font-bold uppercase text-[11px]">Estrategia de Despliegue</span>
            <select
              value={cloudStrategy}
              onChange={(e) => setCloudStrategy(e.target.value as CloudStrategy)}
              className="w-full bg-[#050508] border border-[#232736] rounded-lg px-2.5 py-2 text-gray-100 focus:border-cyan-400 focus:outline-none"
            >
              <option value="remote-cluster">remote-cluster (Endpoints HTTP / Clúster remoto)</option>
              <option value="docker-compose">docker-compose (Orquestación Docker Profiles)</option>
            </select>
          </label>

          {cloudStrategy === 'remote-cluster' ? (
            <label className="block space-y-1 text-xs">
              <span className="text-gray-400 font-bold uppercase text-[11px]">
                Endpoint(s) RELIC Cloud (uno por línea o separados por coma)
              </span>
              <textarea
                rows={3}
                value={cloudEndpointsText}
                onChange={(e) => setCloudEndpointsText(e.target.value)}
                placeholder="https://relic-node-1.example.com&#10;https://relic-node-2.example.com"
                className="w-full bg-[#050508] border border-[#232736] rounded-lg px-2.5 py-2 text-gray-100 placeholder:text-gray-600 focus:border-cyan-400 focus:outline-none font-mono"
              />
            </label>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1 text-xs">
                <span className="text-gray-400 font-bold uppercase text-[11px]">Docker Compose Profile</span>
                <select
                  value={cloudComposeProfile}
                  onChange={(e) => setCloudComposeProfile(e.target.value as ComposeProfile)}
                  className="w-full bg-[#050508] border border-[#232736] rounded-lg px-2.5 py-2 text-gray-100 focus:border-cyan-400 focus:outline-none"
                >
                  <option value="cloud-cluster">cloud-cluster (CPU/GPU escalable :8082)</option>
                  <option value="microvm-kvm">microvm-kvm (Linux KVM Tier-3 :8082)</option>
                  <option value="local-cpu">local-cpu (Contenedor local :8080)</option>
                </select>
              </label>

              <label className="block space-y-1 text-xs">
                <span className="text-gray-400 font-bold uppercase text-[11px]">Endpoint Healthcheck</span>
                <input
                  type="text"
                  value={cloudEndpointsText.split(/[\n,]+/)[0] || 'http://127.0.0.1:8082'}
                  onChange={(e) => setCloudEndpointsText(e.target.value)}
                  className="w-full bg-[#050508] border border-[#232736] rounded-lg px-2.5 py-2 text-gray-100 focus:border-cyan-400 focus:outline-none"
                />
              </label>
            </div>
          )}

          <label className="block space-y-1 text-xs">
            <span className="text-gray-400 font-bold uppercase text-[11px]">Variable de Entorno API Key (apiKeyRef)</span>
            <input
              type="text"
              value={cloudApiKeyRef}
              onChange={(e) => setCloudApiKeyRef(e.target.value)}
              placeholder="RELIC_CLOUD_API_KEY"
              className="w-full bg-[#050508] border border-[#232736] rounded-lg px-2.5 py-2 text-gray-100 placeholder:text-gray-600 focus:border-cyan-400 focus:outline-none"
            />
          </label>

          <div className="space-y-2">
            <label className="flex items-center justify-between p-2.5 bg-[#0a0c14] border border-[#1f2333] rounded-lg text-xs cursor-pointer">
              <span className="text-gray-200">Fallback automático a motor Local (127.0.0.1:8080)</span>
              <input
                type="checkbox"
                checked={fallbackToLocal}
                onChange={(e) => setFallbackToLocal(e.target.checked)}
                className="accent-cyan-400 w-4 h-4 cursor-pointer"
              />
            </label>

            {cloudStrategy === 'docker-compose' && (
              <label className="flex items-center justify-between p-2.5 bg-[#0a0c14] border border-[#1f2333] rounded-lg text-xs cursor-pointer">
                <span className="text-gray-400">Detener contenedores Docker al volver a Local</span>
                <input
                  type="checkbox"
                  checked={stopContainersOnDeactivate}
                  onChange={(e) => setStopContainersOnDeactivate(e.target.checked)}
                  className="accent-cyber-red w-4 h-4 cursor-pointer"
                />
              </label>
            )}
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => void handleActivateCloud()}
              disabled={togglingCloud}
              className="flex-1 py-2.5 bg-cyan-600 hover:bg-cyan-500 text-white font-tech text-xs font-black uppercase tracking-wider rounded-lg transition-colors cursor-pointer disabled:opacity-50 flex items-center justify-center gap-1.5"
            >
              <Cloud className="w-4 h-4" />
              <span>{togglingCloud ? 'Procesando...' : isCloudRequested ? 'Actualizar Modo Nube' : 'Activar Modo Nube'}</span>
            </button>

            {isCloudRequested && (
              <button
                type="button"
                onClick={() => void handleDeactivateCloud()}
                disabled={togglingCloud}
                className="px-4 py-2.5 bg-[#1a1b24] hover:bg-red-950/60 border border-[#2f354a] hover:border-cyber-red text-gray-200 hover:text-white font-tech text-xs font-bold uppercase tracking-wider rounded-lg transition-colors cursor-pointer disabled:opacity-50 flex items-center justify-center gap-1.5"
              >
                <CloudOff className="w-4 h-4" />
                <span>Volver a Local</span>
              </button>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};

export default RuntimeSettingsPanel;
