import React from 'react';
import { Check, Crown, Download, HardDrive, Monitor, Terminal, Zap } from 'lucide-react';
import { ControlPlaneUser, DesktopReleaseInfo, PlanId, PlanInfo } from '../../../services/controlPlaneService';

export const DEFAULT_PLANS: PlanInfo[] = [
  {
    id: 'pro',
    name: 'Pro',
    price: '$19',
    period: '/ mes',
    description: 'Potencia cloud para análisis avanzado, modelos prioritarios y memoria episódica.',
    highlighted: true,
    badge: 'Recomendado',
    features: [
      '500k tokens mensuales en Cloud',
      'Modelos prioritarios y cuantizaciones rápidas',
      'Memoria episódica Mikoshi extendida',
      'Cartuchos y habilidades opcionales',
    ],
  },
  {
    id: 'enterprise',
    name: 'Enterprise',
    price: '$79',
    period: '/ mes',
    description: 'Control total multi-usuario, auditoría, RBAC y despliegue dedicado.',
    features: [
      'Tokens ilimitados en Cloud',
      'Gestión de roles y usuarios (RBAC)',
      'Herramientas MCP y telemetría en tiempo real',
      'SLA dedicado y soporte prioritario',
    ],
  },
];

export const DEFAULT_RELEASE: DesktopReleaseInfo = {
  tag: 'v1.0.0-desktop',
  windowsUrl: '/downloads/RELIC-Desktop-v1.0.0-win64.exe',
  linuxUrl: '/downloads/RELIC-Desktop-v1.0.0-x86_64.AppImage',
};

export const PlansDesktopDownloadCard: React.FC<{ release: DesktopReleaseInfo }> = ({ release }) => (
  <div className="relative rounded-2xl p-6 sm:p-8 bg-gradient-to-br from-[#0D1418] via-[#0B0D14] to-[#0B0D14] border border-emerald-500/40 shadow-[0_0_32px_rgba(16,185,129,0.12)]">
    <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
      <div className="space-y-3 max-w-2xl">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="p-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30">
            <HardDrive className="w-5 h-5 text-emerald-400" />
          </div>
          <h2 className="text-xl font-semibold text-white">RELIC Local Desktop (Gratis · 100% Offline)</h2>
          <span className="px-2.5 py-1 rounded-full text-[10px] font-tech uppercase tracking-wider bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
            {release.tag}
          </span>
        </div>
        <p className="text-xs sm:text-sm text-gray-300 leading-relaxed">
          Descarga el binario nativo de RELIC-OS y corre modelos locales sin suscripción, sin límites de tokens y sin enviar datos a la nube.
        </p>
        <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-gray-300 pt-1">
          <span className="inline-flex items-center gap-1.5"><Check className="w-3.5 h-3.5 text-emerald-400" />Motor C99/AVX2 nativo</span>
          <span className="inline-flex items-center gap-1.5"><Check className="w-3.5 h-3.5 text-emerald-400" />100% Offline y privado</span>
          <span className="inline-flex items-center gap-1.5"><Check className="w-3.5 h-3.5 text-emerald-400" />Gratis para siempre</span>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row lg:flex-col gap-3 shrink-0">
        <a
          href={release.windowsUrl}
          download
          className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-tech uppercase tracking-wider transition-colors shadow-[0_0_20px_rgba(16,185,129,0.25)]"
        >
          <Monitor className="w-4 h-4" />
          <span>Descargar Windows (.exe)</span>
          <Download className="w-3.5 h-3.5" />
        </a>
        <a
          href={release.linuxUrl}
          download
          className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#141824] hover:bg-[#1C2233] text-gray-100 border border-[#2A3042] text-xs font-tech uppercase tracking-wider transition-colors"
        >
          <Terminal className="w-4 h-4 text-emerald-400" />
          <span>Descargar Linux (.AppImage)</span>
          <Download className="w-3.5 h-3.5" />
        </a>
      </div>
    </div>
  </div>
);

export const PlansCloudGridSection: React.FC<{
  plans: PlanInfo[];
  currentUser: ControlPlaneUser | null;
  currentPlan: PlanId;
  upgradingId: PlanId | null;
  loadingPlans: boolean;
  onSelectPlan: (planId: PlanId) => void;
}> = ({ plans, currentUser, currentPlan, upgradingId, loadingPlans, onSelectPlan }) => (
  <div className="space-y-4">
    <h3 className="text-xs font-tech uppercase tracking-widest text-gray-400">
      Planes Cloud Administrados (Pro &amp; Enterprise)
    </h3>
    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
      {plans.map((plan) => {
        const isCurrent = Boolean(currentUser && currentPlan === plan.id && currentUser.activeAccount);
        const isUpgrading = upgradingId === plan.id;
        return (
          <div
            key={plan.id}
            className={`relative flex flex-col justify-between rounded-2xl p-6 border transition-all ${
              plan.highlighted
                ? 'bg-[#0D101A] border-cyber-red/60 shadow-[0_0_30px_rgba(255,31,61,0.12)]'
                : 'bg-[#0B0D14] border-[#232736] hover:border-gray-600'
            }`}
          >
            <div>
              <div className="flex items-center justify-between gap-2 mb-4">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-xl bg-white/[0.04] border border-white/[0.06]">
                    {plan.id === 'enterprise' ? <Crown className="w-5 h-5 text-amber-400" /> : <Zap className="w-5 h-5 text-cyber-red" />}
                  </div>
                  <h2 className="text-lg font-semibold text-white">{plan.name}</h2>
                </div>
                {isCurrent ? (
                  <span className="px-2.5 py-1 rounded-full text-[10px] font-tech uppercase tracking-wider bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                    Plan Actual
                  </span>
                ) : plan.badge ? (
                  <span className="px-2.5 py-1 rounded-full text-[10px] font-tech uppercase tracking-wider bg-cyber-red/15 text-red-300 border border-cyber-red/30">
                    {plan.badge}
                  </span>
                ) : null}
              </div>
              <div className="flex items-baseline gap-1 mb-3">
                <span className="text-3xl font-bold text-white">{plan.price}</span>
                {plan.period && <span className="text-xs text-gray-400">{plan.period}</span>}
              </div>
              {plan.description && <p className="text-xs text-gray-400 leading-relaxed mb-5">{plan.description}</p>}
              <ul className="space-y-2.5 mb-6">
                {plan.features.map((feat, idx) => (
                  <li key={idx} className="flex items-start gap-2.5 text-xs text-gray-300">
                    <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>
            </div>
            <button
              type="button"
              disabled={isCurrent || isUpgrading || loadingPlans}
              onClick={() => onSelectPlan(plan.id)}
              className={`w-full py-2.5 px-4 rounded-xl text-xs font-tech uppercase tracking-wider transition-all cursor-pointer disabled:cursor-not-allowed ${
                isCurrent
                  ? 'bg-white/[0.05] text-gray-400 border border-white/[0.08]'
                  : plan.highlighted
                    ? 'bg-cyber-red hover:bg-red-600 text-white shadow-[0_0_20px_rgba(255,31,61,0.25)]'
                    : 'bg-[#141824] hover:bg-[#1C2233] text-white border border-[#2A3042]'
              }`}
            >
              {isUpgrading ? 'Activando...' : isCurrent ? 'Plan Activo' : 'Activar / Mejorar Plan'}
            </button>
          </div>
        );
      })}
    </div>
  </div>
);
