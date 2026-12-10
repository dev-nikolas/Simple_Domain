/**
 * Simple Domain — Auto-warmup del modelo activo (side effect aislado).
 */

import { useEffect, useRef } from 'react';

interface UseModelAutoWarmupParams {
  enabled: boolean;
  engineOnline: boolean;
  engineWarmedUp: boolean;
  activeModelId: string | null;
  isWarmingUp: boolean;
  warmupActiveModel: () => Promise<void>;
}

export function useModelAutoWarmup({
  enabled,
  engineOnline,
  engineWarmedUp,
  activeModelId,
  isWarmingUp,
  warmupActiveModel,
}: UseModelAutoWarmupParams): void {
  const autoWarmupKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (!enabled) return;
    const key = activeModelId || 'default';
    if (engineOnline && !engineWarmedUp && !isWarmingUp && autoWarmupKeyRef.current !== key) {
      autoWarmupKeyRef.current = key;
      void warmupActiveModel();
    }
  }, [enabled, engineOnline, engineWarmedUp, activeModelId, isWarmingUp, warmupActiveModel]);
}
