import React from 'react';
import {
  Building2,
  Check,
  Code2,
  Crown,
  Download,
  HardDrive,
  Laptop,
  Monitor,
  Terminal,
  Zap,
} from 'lucide-react';
import { DesktopReleaseInfo } from '../services/controlPlaneService';

interface HomePageSectionsProps {
  release: DesktopReleaseInfo;
  onPlansClick?: () => void;
}

export const HomePageSections: React.FC<HomePageSectionsProps> = ({
  release,
  onPlansClick,
}) => (
  <>
    <section className="mt-16 sm:mt-20 space-y-6">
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

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="p-6 rounded-xl bg-[#0D101A] border border-cyber-red/50 flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2.5">
                <Zap className="w-5 h-5 text-cyber-red" />
                <h3 className="font-tech font-bold text-base text-white uppercase tracking-wider">Cloud Pro</h3>
              </div>
              <span className="text-xl font-bold text-white">
                $19<span className="text-xs font-normal text-gray-400">/mes</span>
              </span>
            </div>
            <ul className="space-y-2 text-xs text-gray-300">
              <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" /><span>500k tokens mensuales en Cloud</span></li>
              <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" /><span>Modelos prioritarios y Mikoshi extendido</span></li>
            </ul>
          </div>
          {onPlansClick && (
            <button onClick={onPlansClick} className="w-full py-2.5 rounded-lg bg-cyber-red hover:bg-red-600 text-white text-xs font-tech uppercase tracking-wider transition-colors">
              Ver Plan Pro
            </button>
          )}
        </div>

        <div className="p-6 rounded-xl bg-[#0B0D14] border border-[#232736] hover:border-gray-600 flex flex-col justify-between gap-4 transition-colors">
          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2.5">
                <Crown className="w-5 h-5 text-amber-400" />
                <h3 className="font-tech font-bold text-base text-white uppercase tracking-wider">Cloud Enterprise</h3>
              </div>
              <span className="text-xl font-bold text-white">
                $79<span className="text-xs font-normal text-gray-400">/mes</span>
              </span>
            </div>
            <ul className="space-y-2 text-xs text-gray-300">
              <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" /><span>Tokens ilimitados, RBAC y herramientas MCP</span></li>
              <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" /><span>Telemetría en tiempo real y soporte dedicado</span></li>
            </ul>
          </div>
          {onPlansClick && (
            <button onClick={onPlansClick} className="w-full py-2.5 rounded-lg bg-[#141824] hover:bg-[#1C2233] text-white border border-[#2A3042] text-xs font-tech uppercase tracking-wider transition-colors">
              Ver Plan Enterprise
            </button>
          )}
        </div>
      </div>
    </section>

    <section className="mt-16 sm:mt-20">
      <div className="mb-6">
        <span className="text-[11px] font-tech uppercase tracking-widest text-cyber-red">Diseñado para cada entorno</span>
        <h2 className="text-xl sm:text-2xl font-tech font-bold text-white mt-1">Un mismo motor, tres niveles de soberanía</h2>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="p-6 rounded-lg bg-[#0B0D14]/90 border border-[#232736] hover:border-red-500/40 transition-colors flex flex-col">
          <div className="w-10 h-10 rounded-lg bg-red-950/50 border border-red-500/30 flex items-center justify-center mb-4">
            <Building2 className="w-5 h-5 text-cyber-red" />
          </div>
          <h3 className="font-tech font-bold text-sm text-white uppercase tracking-wider mb-2">Empresas</h3>
          <p className="text-xs text-gray-400 leading-relaxed flex-1">
            Privacidad <span className="text-gray-200">air-gapped</span> sin fuga de datos, control de acceso <span className="text-gray-200">RBAC</span> por roles y telemetría en tiempo real para auditoría.
          </p>
        </div>

        <div className="p-6 rounded-lg bg-[#0B0D14]/90 border border-[#232736] hover:border-cyan-500/40 transition-colors flex flex-col">
          <div className="w-10 h-10 rounded-lg bg-cyan-950/50 border border-cyan-500/30 flex items-center justify-center mb-4">
            <Code2 className="w-5 h-5 text-cyan-400" />
          </div>
          <h3 className="font-tech font-bold text-sm text-white uppercase tracking-wider mb-2">Desarrolladores</h3>
          <p className="text-xs text-gray-400 leading-relaxed flex-1">
            <span className="text-gray-200">API compatible con OpenAI</span>, núcleo nativo en <span className="text-gray-200">C99/AVX2</span> y ecosistema extensible de herramientas <span className="text-gray-200">MCP</span>.
          </p>
        </div>

        <div className="p-6 rounded-lg bg-[#0B0D14]/90 border border-[#232736] hover:border-emerald-500/40 transition-colors flex flex-col">
          <div className="w-10 h-10 rounded-lg bg-emerald-950/50 border border-emerald-500/30 flex items-center justify-center mb-4">
            <Laptop className="w-5 h-5 text-emerald-400" />
          </div>
          <h3 className="font-tech font-bold text-sm text-white uppercase tracking-wider mb-2">Personas del común</h3>
          <p className="text-xs text-gray-400 leading-relaxed flex-1">
            IA rápida, privada y sin suscripciones con <span className="text-gray-200">RELIC Local Desktop</span> que corre fluidamente en laptops de <span className="text-gray-200">4–8 GB</span> de RAM.
          </p>
        </div>
      </div>
    </section>
  </>
);
