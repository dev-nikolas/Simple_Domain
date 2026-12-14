export type ModelOrigin = 'local' | 'vps' | 'cloud';

export type ExternalProviderId =
  | 'gemini'
  | 'qwen'
  | 'openai_compatible'
  | 'aws_bedrock'
  | 'azure_openai';

export interface ExternalCredentialItem {
  id: string;
  provider: ExternalProviderId;
  label: string;
  maskedHint: string;
  region: string;
  endpoint: string;
  deployment: string;
  timeoutMs: number;
  tokenLimit: number | null;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface UpsertExternalCredentialPayload {
  provider: ExternalProviderId;
  label?: string;
  secret?: string;
  region?: string;
  endpoint?: string;
  deployment?: string;
  timeoutMs?: number;
  tokenLimit?: number | null;
  enabled?: boolean;
}

export interface CloudProviderConfigItem {
  provider: ExternalProviderId;
  enabled: boolean;
  maskedHint: string;
  region: string;
  endpoint: string;
  deployment: string;
  timeoutMs: number;
  monthlyTokenLimit: number | null;
  updatedAt: string;
}

export interface UpsertCloudProviderPayload {
  enabled?: boolean;
  secret?: string;
  secondarySecret?: string;
  region?: string;
  endpoint?: string;
  deployment?: string;
  timeoutMs?: number;
  monthlyTokenLimit?: number | null;
}

export interface UsageByGroupItem {
  key: string;
  totalRequests: number;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}
