import React, { useEffect, useState } from 'react';
import { ArrowLeft, Sparkles } from 'lucide-react';
import {
  controlPlaneService,
  ControlPlaneUser,
  DesktopReleaseInfo,
  PlanId,
  PlanInfo,
} from '../../services/controlPlaneService';
import {
  DEFAULT_PLANS,
  DEFAULT_RELEASE,
  PlansCloudGridSection,
  PlansDesktopDownloadCard,
} from './sections/PlansCardsSection';

export interface PlansViewProps {
  currentUser: ControlPlaneUser | null;
  onPlanUpgraded?: (user: ControlPlaneUser) => void;
  onBack?: () => void;
  onRequireAuth?: () => void;
}

export const PlansView: React.FC<PlansViewProps> = ({
  currentUser,
  onPlanUpgraded,
  onBack,
  onRequireAuth,
}) => {
  const [plans, setPlans] = useState<PlanInfo[]>(DEFAULT_PLANS);
  const [release, setRelease] = useState<DesktopReleaseInfo>(DEFAULT_RELEASE);
  const [loadingPlans, setLoadingPlans] = useState<boolean>(true);
  const [upgradingId, setUpgradingId] = useState<PlanId | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const currentPlan: PlanId = currentUser?.plan ?? 'none';

  useEffect(() => {
    let active = true;
    controlPlaneService
      .getPlans()
      .then((data) => {
        if (active && Array.isArray(data) && data.length > 0) {
          const paidOnly = data.filter((p) => p.id === 'pro' || p.id === 'enterprise');
          if (paidOnly.length > 0) {
            setPlans(paidOnly);
          }
        }
      })
      .catch(() => {
        // Fallback to DEFAULT_PLANS
      })
      .finally(() => {
        if (active) setLoadingPlans(false);
      });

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

  const handleSelectPlan = async (planId: PlanId) => {
    if (!currentUser) {
      if (onRequireAuth) onRequireAuth();
      return;
    }

    setError(null);
    setSuccessMsg(null);
    setUpgradingId(planId);

    try {
      const res = await controlPlaneService.upgradePlan(planId);
      const updatedUser: ControlPlaneUser = res.user ?? {
        ...currentUser,
        plan: planId,
        activeAccount: true,
      };
      onPlanUpgraded?.(updatedUser);
      setSuccessMsg(`Plan ${planId.toUpperCase()} activado correctamente.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo actualizar el plan.');
    } finally {
      setUpgradingId(null);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto bg-[#07080D] text-gray-100 px-6 py-8">
      <div className="max-w-5xl mx-auto space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-[#232736] pb-6">
          <div>
            <div className="flex items-center gap-2 text-xs font-tech uppercase tracking-widest text-cyber-red mb-1">
              <Sparkles className="w-3.5 h-3.5" />
              <span>
                {currentUser?.role === 'admin'
                  ? 'RELIC-OS // Control de Versiones y Releases'
                  : 'RELIC-OS // Suscripción Cloud y Desktop Local'}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white">
              {currentUser?.role === 'admin'
                ? 'Versiones y Releases del Sistema'
                : 'Planes Cloud y Descarga Local'}
            </h1>
            <p className="text-sm text-gray-400 mt-1">
              {currentUser?.role === 'admin'
                ? 'Revisa la versión activa de RELIC-OS Desktop y sus binarios de distribución.'
                : 'Ejecuta RELIC gratis y 100% offline en tu equipo, o activa un plan Cloud administrado.'}
            </p>
          </div>

          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="self-start sm:self-auto inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0B0D14] hover:bg-[#141824] border border-[#232736] text-xs font-tech uppercase tracking-wider text-gray-300 hover:text-white transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Volver</span>
            </button>
          )}
        </div>

        {error && (
          <div className="px-4 py-3 rounded-xl bg-red-950/60 border border-red-500/40 text-xs text-red-200">
            {error}
          </div>
        )}
        {successMsg && (
          <div className="px-4 py-3 rounded-xl bg-emerald-950/60 border border-emerald-500/40 text-xs text-emerald-200">
            {successMsg}
          </div>
        )}

        <PlansDesktopDownloadCard release={release} />

        {currentUser?.role !== 'admin' && (
          <PlansCloudGridSection
            plans={plans}
            currentUser={currentUser}
            currentPlan={currentPlan}
            upgradingId={upgradingId}
            loadingPlans={loadingPlans}
            onSelectPlan={(id) => void handleSelectPlan(id)}
          />
        )}
      </div>
    </div>
  );
};

export default PlansView;
