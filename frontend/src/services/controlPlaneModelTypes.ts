export interface ModelsPolicy {
  enabledModels: string[];
  globalRecommended: string[];
  recommendedByUser: Record<string, string[]>;
}

export type ModelPolicyToggleScope = 'enabled' | 'recommended' | 'userRecommended';

export interface ToggleModelPolicyPayload {
  modelId: string;
  scope: ModelPolicyToggleScope;
  enabled: boolean;
  userId?: string;
}

export interface AvailableModelsResponse {
  enabledModels: string[];
  recommended: string[];
}

export interface HfSearchItem {
  id: string;
  downloads?: number;
  likes?: number;
  recommendedQuant?: string;
  reason?: string;
}
