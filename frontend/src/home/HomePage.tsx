import React, { useEffect, useState } from 'react';
import { ArrowRight, Cpu, Layers, Lock, ShieldCheck, Wrench } from 'lucide-react';
import { RelicLogo } from '../admin/components/layout/RelicLogo';
import { RelicCore3D } from '../admin/components/layout/RelicCore3D';
import { controlPlaneService, DesktopReleaseInfo } from '../services/controlPlaneService';
import { HomePageSections } from './HomePageSections';

export interface HomePageProps {
  onLoginClick: () => void;
  onRegisterClick: () => void;
  onPlansClick?: () => void;
}

const DEFAULT_RELEASE: DesktopReleaseInfo = {
  tag: 'v1.0.0-desktop',
  windowsUrl: '/downloads/RELIC-Desktop-v1.0.0-win64.exe',
  linuxUrl: '/downloads/RELIC-Desktop-v1.0.0-x86_64.AppImage',
};

export const HomePage: React.FC<HomePageProps> = ({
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
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="min-h-screen w-full bg-[#050508] text-gray-200 font-mono flex flex-col relative overflow-x-hidden">
      <div className="absolute inset-0 pointer-events-none overflow-hidden opacity-30 z-0">
        <div className="absolute -top-48 left-1/4 w-[680px] h-[680px] bg-gradient-to-br from-red-600/20 via-red-950/15 to-transparent rounded-full blur-3xl" />
        <div className="absolute bottom-0 right-1/4 w-[480px] h-[480px] bg-gradient-to-tl from-cyan-500/10 via-transparent to-transparent rounded-full blur-3xl" />
        <div className="w-full h-full cyber-grid-bg opacity-35" />
      </div>

      <header className="relative z-10 border-b border-[#232736] bg-[#0B0D14]/85 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <RelicLogo variant="mark" size={32} />
            <div className="flex items-center gap-2.5">
              <span className="font-tech font-bold text-sm tracking-widest text-white uppercase">RELIC-OS</span>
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

      <main className="relative z-10 flex-1 flex flex-col justify-center max-w-6xl mx-auto px-6 py-14 sm:py-20 w-full">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#0B0D14] border border-[#232736] text-[11px] text-gray-300 mb-6">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>Motor Edge C99/AVX2 · Verificación Simbólica Determinista</span>
            </div>

            <h1 className="text-4xl sm:text-5xl font-tech font-bold text-white tracking-tight leading-tight mb-5">
              IA Local Soberana con <span className="text-cyber-red">RELIC-OS</span>
            </h1>

            <p className="text-sm sm:text-base text-gray-400 leading-relaxed mb-6">
              Un motor de inferencia edge escrito en <span className="text-gray-200">C99/AVX2</span> con
              verificación simbólica determinista, herramientas <span className="text-gray-200">MCP</span> nativas
              y cartuchos de memoria episódica <span className="text-gray-200">Mikoshi</span>. Diseñado para
              ejecutar modelos curados sin depender de la nube.
            </p>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mb-8 text-[11px]">
              <div className="flex items-center gap-2 px-3 py-2 rounded bg-[#0B0D14]/90 border border-[#232736] text-gray-300">
                <Cpu className="w-3.5 h-3.5 text-cyber-red shrink-0" /><span>C99 / AVX2</span>
              </div>
              <div className="flex items-center gap-2 px-3 py-2 rounded bg-[#0B0D14]/90 border border-[#232736] text-gray-300">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" /><span>Verificación</span>
              </div>
              <div className="flex items-center gap-2 px-3 py-2 rounded bg-[#0B0D14]/90 border border-[#232736] text-gray-300">
                <Wrench className="w-3.5 h-3.5 text-cyan-400 shrink-0" /><span>MCP Tools</span>
              </div>
              <div className="flex items-center gap-2 px-3 py-2 rounded bg-[#0B0D14]/90 border border-[#232736] text-gray-300">
                <Layers className="w-3.5 h-3.5 text-amber-400 shrink-0" /><span>Mikoshi</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <button
                onClick={onLoginClick}
                className="px-6 py-3 bg-cyber-red hover:bg-red-600 text-white text-xs font-tech uppercase tracking-widest rounded transition-colors flex items-center gap-2 shadow-[0_0_24px_rgba(255,31,61,0.3)]"
              >
                <span>Iniciar Sesión</span><ArrowRight className="w-4 h-4" />
              </button>
              <button
                onClick={onRegisterClick}
                className="px-6 py-3 bg-[#0B0D14] hover:bg-[#141824] text-gray-200 border border-[#232736] hover:border-gray-500 text-xs font-tech uppercase tracking-widest rounded transition-colors"
              >
                Crear Cuenta
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 flex justify-center">
            <div className="relative w-full max-w-sm rounded-xl bg-[#0B0D14]/90 border border-[#232736] p-6 flex flex-col items-center justify-center shadow-2xl">
              <div className="w-full flex items-center justify-between text-[10px] text-gray-500 uppercase tracking-widest mb-4">
                <span>RELIC CORE // 3D</span><span className="text-emerald-400">ONLINE</span>
              </div>
              <div className="relative flex items-center justify-center py-2">
                <div className="absolute inset-0 bg-red-600/10 rounded-full blur-2xl pointer-events-none" />
                <RelicCore3D size={210} />
              </div>
              <div className="w-full mt-4 pt-4 border-t border-[#232736] flex items-center justify-between text-[11px] text-gray-400">
                <span>Formato .relic</span><span className="text-gray-200 font-semibold">4–8 GB RAM</span>
              </div>
            </div>
          </div>
        </div>

        <HomePageSections release={release} onPlansClick={onPlansClick} />
      </main>

      <footer className="relative z-10 border-t border-[#232736] py-4 px-6 text-center text-[11px] text-gray-500 flex items-center justify-center gap-2">
        <Lock className="w-3.5 h-3.5" />
        <span>RELIC-OS · Simple Domain Control Plane</span>
      </footer>
    </div>
  );
};

export default HomePage;
