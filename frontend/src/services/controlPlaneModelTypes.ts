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

export interface CloudAvailableModelItem {
  id: string;
  credentialId?: string;
  provider: string;
  label: string;
  deployment?: string;
  endpoint?: string;
  region?: string;
  maskedHint?: string;
  cloudScope: 'org_managed' | 'personal_byok';
}

export interface AvailableModelsResponse {
  enabledModels: string[];
  recommended: string[];
  managedCloudModels?: CloudAvailableModelItem[];
  personalCloudModels?: CloudAvailableModelItem[];
  airgapped?: boolean;
}

export interface HfSearchItem {
  id: string;
  downloads?: number;
  likes?: number;
  recommendedQuant?: string;
  reason?: string;
}
