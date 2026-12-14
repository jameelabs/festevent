export type D1DatabaseConnection = Pick<D1DatabaseSession, 'prepare' | 'batch'>;

export interface Env {
  DB: D1DatabaseConnection;
  ASSETS_BUCKET?: R2Bucket;
  JWT_SECRET: string;
  APP_NAME?: string;
  COMPANY_NAME?: string;
  BASE_DOMAIN?: string;
  CORS_ORIGINS?: string;
  STORAGE_BUCKET_NAME?: string;
  R2_PUBLIC_DOMAIN?: string;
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
