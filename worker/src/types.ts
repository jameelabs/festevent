export type D1DatabaseConnection = Pick<D1Database, 'prepare' | 'batch'>;

export interface RequestMetrics {
  d1Ms: number;
  queryCount: number;
  b2Ms: number;
  cacheStatus: string;
  servedByRegion: string | null;
  bookmark: string | null;
}

export interface Env {
  DB: D1DatabaseConnection;
  __requestMetrics?: RequestMetrics;
  JWT_SECRET: string;
  APP_NAME?: string;
  COMPANY_NAME?: string;
  BASE_DOMAIN?: string;
  CORS_ORIGINS?: string;
  STORAGE_BUCKET_NAME?: string;
  B2_BUCKET_NAME?: string;
  B2_REGION?: string;
  B2_KEY_ID?: string;
  B2_APPLICATION_KEY?: string;
  B2_CDN_DOMAIN?: string;
  AI_KEYS_ENCRYPTION_SECRET?: string;
}

export interface AuthUser {
  id: string;
  email: string | null;
  username: string | null;
  role: string;
  tenant_id: string | null;
  is_superadmin: boolean;
  full_name: string | null;
  organisation_id: string | null;
  user_metadata: Record<string, unknown>;
  app_metadata: Record<string, unknown>;
  created_at: string;
}

export interface Variables {
  user: AuthUser | null;
}

export type AppContext = {
  Bindings: Env;
  Variables: Variables;
};
