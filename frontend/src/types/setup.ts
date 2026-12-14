export interface SetupStatus {
  initialized: boolean;
  requiresSetup: boolean;
  instanceName: string;
  defaultLocale: 'es' | 'en';
  registrationMode: 'private' | 'open';
  networkMode: 'local_only' | 'hybrid';
}

export interface SetupInitializePayload {
  locale: 'es' | 'en';
  jwtSecret?: string;
  docSigningSecret?: string;
  adminName: string;
  adminEmail: string;
  adminPassword: string;
  instanceName: string;
  allowedOrigins: string;
  registrationMode: 'private' | 'open';
  networkMode: 'local_only' | 'hybrid';
}

export interface SetupInitializeResponse {
  initialized: boolean;
  requiresSetup: boolean;
  token: string;
  admin: {
    id: string;
    email: string;
    name: string;
    role: string;
  };
  instanceName: string;
  defaultLocale: 'es' | 'en';
  registrationMode: 'private' | 'open';
  networkMode: 'local_only' | 'hybrid';
}

export interface SetupPreflightReport {
  postgres: { ok: boolean; initialized?: boolean; requiresSetup?: boolean; error?: string };
  redis: { ok: boolean; configured?: boolean; status?: string; error?: string };
  engine: { ok: boolean; engineOnline: boolean; engineWarmedUp: boolean; activeModelId: string | null; error?: string };
  engineOnline: boolean;
  engineWarmedUp: boolean;
  activeModelId: string | null;
  diskFreeBytes: number;
  diskTotalBytes: number;
  hardware: {
    ok: boolean;
    profile: {
      cpuModel?: string;
      totalRamGB?: number;
      avx2?: boolean;
      recommendedTier?: string;
      recommendedModelSlug?: string;
    } | null;
    error?: string;
  };
}
