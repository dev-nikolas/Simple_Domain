import React, { useEffect, useState } from 'react';
import {
  Building2,
  Code2,
  Laptop,
  Lock,
  ArrowRight,
  Cpu,
  ShieldCheck,
  Wrench,
  Layers,
  Download,
  HardDrive,
  Monitor,
  Terminal,
  Zap,
  Crown,
  Check,
} from 'lucide-react';
import { RelicLogo } from '../components/RelicLogo';
import { RelicCore3D } from '../components/RelicCore3D';
import { controlPlaneService, DesktopReleaseInfo } from '../services/controlPlaneService';

interface LandingViewProps {
  onLoginClick: () => void;
  onRegisterClick: () => void;
  onPlansClick?: () => void;
}

const DEFAULT_RELEASE: DesktopReleaseInfo = {
  tag: 'v1.0.0-desktop',
  windowsUrl: '/downloads/RELIC-Desktop-v1.0.0-win64.exe',
  linuxUrl: '/downloads/RELIC-Desktop-v1.0.0-x86_64.AppImage',
};

export const LandingView: React.FC<LandingViewProps> = ({
  onLoginClick,
  onRegisterClick,
  onPlansClick,
}) => {
  const [release, setRelease] = useState<DesktopReleaseInfo>(DEFAULT_RELEASE);

  useEffect(() => {
    let active = true;
    controlPlaneService
      .getLatestRelease()
      .then((rel) => {
        if (active && rel?.tag) {
          setRelease(rel);
        }
      })
      .catch(() => {
        // Fallback to DEFAULT_RELEASE
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="min-h-screen w-full bg-[#050508] text-gray-200 font-mono flex flex-col relative overflow-x-hidden">
      {/* Ambient Cyberpunk Grid & Glow */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden opacity-30 z-0">
        <div className="absolute -top-48 left-1/4 w-[680px] h-[680px] bg-gradient-to-br from-red-600/20 via-red-950/15 to-transparent rounded-full blur-3xl" />
        <div className="absolute bottom-0 right-1/4 w-[480px] h-[480px] bg-gradient-to-tl from-cyan-500/10 via-transparent to-transparent rounded-full blur-3xl" />
        <div className="w-full h-full cyber-grid-bg opacity-35" />
      </div>

      {/* Header */}
      <header className="relative z-10 border-b border-[#232736] bg-[#0B0D14]/85 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <RelicLogo variant="mark" size={32} />
            <div className="flex items-center gap-2.5">
              <span className="font-tech font-bold text-sm tracking-widest text-white uppercase">
                RELIC-OS
              </span>
              <span className="hidden sm:inline-block text-[10px] px-2 py-0.5 rounded bg-red-950/60 border border-red-500/35 text-cyber-red uppercase tracking-wider">
                Simple Domain
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {onPlansClick && (
              <button
                onClick={onPlansClick}
                className="px-4 py-2 text-xs font-tech uppercase tracking-wider text-gray-300 hover:text-white border border-transparent hover:border-[#232736] rounded transition-colors"
              >
                Planes y Suscripción
              </button>
            )}
            <button
              onClick={onLoginClick}
              className="px-4 py-2 text-xs font-tech uppercase tracking-wider text-gray-300 hover:text-white border border-[#232736] hover:border-gray-500 rounded transition-colors"
            >
              Iniciar Sesión
            </button>
            <button
              onClick={onRegisterClick}
              className="px-4 py-2 text-xs font-tech uppercase tracking-wider bg-cyber-red hover:bg-red-600 text-white rounded transition-colors flex items-center gap-1.5 shadow-[0_0_20px_rgba(255,31,61,0.25)]"
            >
              <span>Registrarse</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 flex-1 flex flex-col justify-center max-w-6xl mx-auto px-6 py-14 sm:py-20 w-full">
        {/* Hero Section */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#0B0D14] border border-[#232736] text-[11px] text-gray-300 mb-6">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>Motor Edge C99/AVX2 · Verificación Simbólica Determinista</span>
            </div>

            <h1 className="text-4xl sm:text-5xl font-tech font-bold text-white tracking-tight leading-tight mb-5">
              IA Local Soberana con{' '}
              <span className="text-cyber-red">RELIC-OS</span>
            </h1>

            <p className="text-sm sm:text-base text-gray-400 leading-relaxed mb-6">
              Un motor de inferencia edge escrito en <span className="text-gray-200">C99/AVX2</span> con
              verificación simbólica determinista, herramientas <span className="text-gray-200">MCP</span> nativas
              y cartuchos de memoria episódica <span className="text-gray-200">Mikoshi</span>. Diseñado para
              ejecutar modelos curados sin depender de la nube.
            </p>

            {/* Architecture Pills */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mb-8 text-[11px]">
              <div className="flex items-center gap-2 px-3 py-2 rounded bg-[#0B0D14]/90 border border-[#232736] text-gray-300">
                <Cpu className="w-3.5 h-3.5 text-cyber-red shrink-0" />
                <span>C99 / AVX2</span>
              </div>
              <div className="flex items-center gap-2 px-3 py-2 rounded bg-[#0B0D14]/90 border border-[#232736] text-gray-300">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>Verificación</span>
              </div>
              <div className="flex items-center gap-2 px-3 py-2 rounded bg-[#0B0D14]/90 border border-[#232736] text-gray-300">
                <Wrench className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                <span>MCP Tools</span>
              </div>
              <div className="flex items-center gap-2 px-3 py-2 rounded bg-[#0B0D14]/90 border border-[#232736] text-gray-300">
                <Layers className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span>Mikoshi</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <button
                onClick={onLoginClick}
                className="px-6 py-3 bg-cyber-red hover:bg-red-600 text-white text-xs font-tech uppercase tracking-widest rounded transition-colors flex items-center gap-2 shadow-[0_0_24px_rgba(255,31,61,0.3)]"
              >
                <span>Iniciar Sesión</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                onClick={onRegisterClick}
                className="px-6 py-3 bg-[#0B0D14] hover:bg-[#141824] text-gray-200 border border-[#232736] hover:border-gray-500 text-xs font-tech uppercase tracking-widest rounded transition-colors"
              >
                Crear Cuenta
              </button>
            </div>
          </div>

          {/* 3D Core HUD */}
          <div className="lg:col-span-5 flex justify-center">
            <div className="relative w-full max-w-sm rounded-xl bg-[#0B0D14]/90 border border-[#232736] p-6 flex flex-col items-center justify-center shadow-2xl">
              <div className="w-full flex items-center justify-between text-[10px] text-gray-500 uppercase tracking-widest mb-4">
                <span>RELIC CORE // 3D</span>
                <span className="text-emerald-400">ONLINE</span>
              </div>
              <div className="relative flex items-center justify-center py-2">
                <div className="absolute inset-0 bg-red-600/10 rounded-full blur-2xl pointer-events-none" />
                <RelicCore3D size={210} />
              </div>
              <div className="w-full mt-4 pt-4 border-t border-[#232736] flex items-center justify-between text-[11px] text-gray-400">
                <span>Formato .relic</span>
                <span className="text-gray-200 font-semibold">4–8 GB RAM</span>
              </div>
            </div>
          </div>
        </div>

        {/* Local Desktop + Cloud Paid Plans Section */}
        <section className="mt-16 sm:mt-20 space-y-6">
          {/* Prominent RELIC Local Desktop Card */}
          <div className="rounded-xl p-6 sm:p-7 bg-gradient-to-br from-[#0D1418] via-[#0B0D14] to-[#0B0D14] border border-emerald-500/40 shadow-[0_0_30px_rgba(16,185,129,0.12)]">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
              <div className="space-y-2.5 max-w-2xl">
                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="w-9 h-9 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center">
                    <HardDrive className="w-5 h-5 text-emerald-400" />
                  </div>
                  <h2 className="font-tech font-bold text-lg text-white">
                    RELIC Local Desktop (Gratis · 100% Offline)
                  </h2>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-tech uppercase tracking-wider bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                    {release.tag}
                  </span>
                </div>
                <p className="text-xs text-gray-300 leading-relaxed">
                  Instala RELIC-OS directamente en tu PC o laptop. Inferencia local sin suscripciones,
                  sin telemetría externa y 100% offline.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row gap-3 shrink-0">
                <a
                  href={release.windowsUrl}
                  download
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-tech uppercase tracking-wider transition-colors shadow-[0_0_20px_rgba(16,185,129,0.25)]"
                >
                  <Monitor className="w-4 h-4" />
                  <span>Windows (.exe)</span>
                  <Download className="w-3.5 h-3.5" />
                </a>
                <a
                  href={release.linuxUrl}
                  download
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#141824] hover:bg-[#1C2233] text-gray-100 border border-[#2A3042] text-xs font-tech uppercase tracking-wider transition-colors"
                >
                  <Terminal className="w-4 h-4 text-emerald-400" />
                  <span>Linux (.AppImage)</span>
                  <Download className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
          </div>

          {/* Cloud Plans: ONLY Pro & Enterprise */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="p-6 rounded-xl bg-[#0D101A] border border-cyber-red/50 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2.5">
                    <Zap className="w-5 h-5 text-cyber-red" />
                    <h3 className="font-tech font-bold text-base text-white uppercase tracking-wider">
                      Cloud Pro
                    </h3>
                  </div>
                  <span className="text-xl font-bold text-white">
                    $19<span className="text-xs font-normal text-gray-400">/mes</span>
                  </span>
                </div>
                <ul className="space-y-2 text-xs text-gray-300">
                  <li className="flex items-center gap-2">
                    <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span>500k tokens mensuales en Cloud</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span>Modelos prioritarios y Mikoshi extendido</span>
                  </li>
                </ul>
              </div>
              {onPlansClick && (
                <button
                  onClick={onPlansClick}
                  className="w-full py-2.5 rounded-lg bg-cyber-red hover:bg-red-600 text-white text-xs font-tech uppercase tracking-wider transition-colors"
                >
                  Ver Plan Pro
                </button>
              )}
            </div>

            <div className="p-6 rounded-xl bg-[#0B0D14] border border-[#232736] hover:border-gray-600 flex flex-col justify-between gap-4 transition-colors">
              <div>
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2.5">
                    <Crown className="w-5 h-5 text-amber-400" />
                    <h3 className="font-tech font-bold text-base text-white uppercase tracking-wider">
                      Cloud Enterprise
                    </h3>
                  </div>
                  <span className="text-xl font-bold text-white">
                    $79<span className="text-xs font-normal text-gray-400">/mes</span>
                  </span>
                </div>
                <ul className="space-y-2 text-xs text-gray-300">
                  <li className="flex items-center gap-2">
                    <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span>Tokens ilimitados, RBAC y herramientas MCP</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span>Telemetría en tiempo real y soporte dedicado</span>
                  </li>
                </ul>
              </div>
              {onPlansClick && (
                <button
                  onClick={onPlansClick}
                  className="w-full py-2.5 rounded-lg bg-[#141824] hover:bg-[#1C2233] text-white border border-[#2A3042] text-xs font-tech uppercase tracking-wider transition-colors"
                >
                  Ver Plan Enterprise
                </button>
              )}
            </div>
          </div>
        </section>

        {/* 3 Audience Cards */}
        <section className="mt-16 sm:mt-20">
          <div className="mb-6">
            <span className="text-[11px] font-tech uppercase tracking-widest text-cyber-red">
              Diseñado para cada entorno
            </span>
            <h2 className="text-xl sm:text-2xl font-tech font-bold text-white mt-1">
              Un mismo motor, tres niveles de soberanía
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {/* Empresas */}
            <div className="p-6 rounded-lg bg-[#0B0D14]/90 border border-[#232736] hover:border-red-500/40 transition-colors flex flex-col">
              <div className="w-10 h-10 rounded-lg bg-red-950/50 border border-red-500/30 flex items-center justify-center mb-4">
                <Building2 className="w-5 h-5 text-cyber-red" />
              </div>
              <h3 className="font-tech font-bold text-sm text-white uppercase tracking-wider mb-2">
                Empresas
              </h3>
              <p className="text-xs text-gray-400 leading-relaxed flex-1">
                Privacidad <span className="text-gray-200">air-gapped</span> sin fuga de datos,
                control de acceso <span className="text-gray-200">RBAC</span> por roles y
                telemetría en tiempo real para auditoría y cumplimiento.
              </p>
            </div>

            {/* Desarrolladores */}
            <div className="p-6 rounded-lg bg-[#0B0D14]/90 border border-[#232736] hover:border-cyan-500/40 transition-colors flex flex-col">
              <div className="w-10 h-10 rounded-lg bg-cyan-950/50 border border-cyan-500/30 flex items-center justify-center mb-4">
                <Code2 className="w-5 h-5 text-cyan-400" />
              </div>
              <h3 className="font-tech font-bold text-sm text-white uppercase tracking-wider mb-2">
                Desarrolladores
              </h3>
              <p className="text-xs text-gray-400 leading-relaxed flex-1">
                <span className="text-gray-200">API compatible con OpenAI</span>, núcleo nativo
                en <span className="text-gray-200">C99/AVX2</span> y ecosistema extensible de
                herramientas <span className="text-gray-200">MCP</span>.
              </p>
            </div>

            {/* Personas del común */}
            <div className="p-6 rounded-lg bg-[#0B0D14]/90 border border-[#232736] hover:border-emerald-500/40 transition-colors flex flex-col">
              <div className="w-10 h-10 rounded-lg bg-emerald-950/50 border border-emerald-500/30 flex items-center justify-center mb-4">
                <Laptop className="w-5 h-5 text-emerald-400" />
              </div>
              <h3 className="font-tech font-bold text-sm text-white uppercase tracking-wider mb-2">
                Personas del común
              </h3>
              <p className="text-xs text-gray-400 leading-relaxed flex-1">
                IA rápida, privada y sin suscripciones con{' '}
                <span className="text-gray-200">RELIC Local Desktop</span> que corre fluidamente
                en laptops de <span className="text-gray-200">4–8 GB</span> de RAM.
              </p>
            </div>
          </div>
        </section>
      </main>

      <footer className="relative z-10 border-t border-[#232736] py-4 px-6 text-center text-[11px] text-gray-500 flex items-center justify-center gap-2">
        <Lock className="w-3.5 h-3.5" />
        <span>RELIC-OS · Simple Domain Control Plane</span>
      </footer>
    </div>
  );
};

export default LandingView;
