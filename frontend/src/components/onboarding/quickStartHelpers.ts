import { InstalledRelicModel } from '../../types/models';
import { isRecommendedModel } from '../models/ModelMetaCard';

export interface QuickStartOnboardingProps {
  models: InstalledRelicModel[];
  activeModel: InstalledRelicModel | null;
  activeDraftModelId?: string | null;
  engineOnline: boolean;
  engineWarmedUp: boolean;
  isWarmingUp: boolean;
  isSwitchingModel: boolean;
  chatDisabledReason?: string | null;
  onSelectModel?: (modelId: string, draftModelId?: string | null) => void;
  onOpenModelsHub?: () => void;
  onQuickDownloadRecommended?: () => void;
  onRetryEngine?: () => void;
  onWarmupModel?: () => void;
  onSendMessage: (text: string) => void;
}

export function pickRecommendedModel(models: InstalledRelicModel[], activeModel: InstalledRelicModel | null) {
  return activeModel || models.find(isRecommendedModel) || models[0] || null;
}

export function looksLikeMemoryIssue(reason: string | null | undefined): boolean {
  if (!reason) return false;
  const r = reason.toLowerCase();
  return ['memoria', 'ram', 'oom', 'out of memory', 'insufficient memory'].some((k) => r.includes(k));
}

export function getStep2Label(hasModels: boolean, selected: InstalledRelicModel | null, isActive: boolean, warmed: boolean, warming: boolean, switching: boolean) {
  if (!hasModels) return 'Descargar modelo recomendado';
  if (!selected) return 'Elegir modelo';
  if (isActive && warmed) return 'Modelo listo';
  if (isActive && warming) return 'Calentando modelo...';
  if (isActive && !warmed) return 'Calentar modelo';
  if (switching) return 'Cargando modelo...';
  return 'Cargar modelo seleccionado';
}
