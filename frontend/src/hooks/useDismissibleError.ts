import { useState } from 'react';

interface UseDismissibleErrorParams {
  chatError: string | null;
  modelsActionError: string | null;
  clearChatError: () => void;
  clearModelsActionError: () => void;
}

export function useDismissibleError({
  chatError,
  modelsActionError,
  clearChatError,
  clearModelsActionError,
}: UseDismissibleErrorParams) {
  const [dismissedError, setDismissedError] = useState<string | null>(null);
  const rawError = chatError || modelsActionError || null;
  const activeError = rawError && rawError !== dismissedError ? rawError : null;

  const handleDismissError = () => {
    if (rawError) setDismissedError(rawError);
    clearChatError();
    clearModelsActionError();
  };

  return { activeError, handleDismissError };
}
