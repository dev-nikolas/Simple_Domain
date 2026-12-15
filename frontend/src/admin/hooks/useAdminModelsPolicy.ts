import { useEffect, useState } from 'react';
import { ModelPolicyToggleScope, ModelsPolicy, controlPlaneService } from '../../services/controlPlaneService';

export function useAdminModelsPolicy(currentRoute: string) {
  const [modelsPolicy, setModelsPolicy] = useState<ModelsPolicy | null>(null);
  const [togglingPolicyKey, setTogglingPolicyKey] = useState<string | null>(null);

  useEffect(() => {
    if (!currentRoute.startsWith('/admin/models')) return;
    let cancelled = false;
    controlPlaneService.getModelsPolicy().then((policy) => {
      if (!cancelled) setModelsPolicy(policy);
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [currentRoute]);

  const handleToggleModelPolicy = async (
    modelId: string, scope: ModelPolicyToggleScope, enabled: boolean, userId?: string,
  ) => {
    const key = `${scope}:${userId ?? ''}:${modelId}`;
    setTogglingPolicyKey(key);
    try {
      const saved = await controlPlaneService.toggleModelPolicy({
        modelId, scope, enabled, ...(userId ? { userId } : {}),
      });
      setModelsPolicy(saved);
    } finally {
      setTogglingPolicyKey(null);
    }
  };

  return {
    modelsPolicy,
    togglingPublishModelId: togglingPolicyKey?.startsWith('enabled::') ? togglingPolicyKey.slice('enabled::'.length) : null,
    togglingRecommendModelId: togglingPolicyKey?.startsWith('recommended::') ? togglingPolicyKey.slice('recommended::'.length) : null,
    togglingUserModelKey: togglingPolicyKey?.startsWith('userRecommended:') ? togglingPolicyKey : null,
    handleToggleModelPolicy,
  };
}
