import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { isAuthRejectedError, isSessionAccessTokenExpired } from '../utils/sessionUtils';
import {
  buildStorageUploadAttempts,
  executeResilientStorageUpload,
  materializeUploadPayload,
} from '../../providers/storage/uploadResilience';

const SESSION_STORAGE_KEY = 'festevent_auth_session_v1';

export type ApiError = {
  code?: string;
  message: string;
  details?: string;
  hint?: string;
  status?: number;
};

export type ApiResponse<T = any> = {
  data: T | null;
  error: ApiError | null;
  count: number | null;
};

export type AuthSession = {
  access_token: string;
  refresh_token?: string;
  token_type?: string;
  expires_in?: number;
  expires_at?: number;
  user: any;
};

type AuthChangeEvent =
  | 'INITIAL_SESSION'
  | 'SIGNED_IN'
  | 'SIGNED_OUT'
  | 'TOKEN_REFRESHED'
  | 'USER_UPDATED';

type AuthListener = (event: AuthChangeEvent, session: AuthSession | null) => void;

const storageAdapter = {
  async getItem(key: string): Promise<string | null> {
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.localStorage) {
        return window.localStorage.getItem(key);
      }
      return null;
    }
    return AsyncStorage.getItem(key);
  },
  async setItem(key: string, value: string): Promise<void> {
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(key, value);
      }
      return;
    }
    await AsyncStorage.setItem(key, value);
  },
  async removeItem(key: string): Promise<void> {
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.removeItem(key);
      }
      return;
    }
    await AsyncStorage.removeItem(key);
  },
};

export const PRODUCTION_API_URL = 'https://api.jameelabs.com';
const D1_BOOKMARK_STORAGE_KEY = 'festevent_d1_bookmark_v1';

export function getApiBaseUrl(): string {
  const configured =
    process.env.EXPO_PUBLIC_API_URL ||
    process.env.VITE_API_URL ||
    '';

  if (configured.trim()) {
    return configured.trim().replace(/\/+$/, '');
  }

  if (typeof window !== 'undefined' && window.location) {
    const host = window.location.hostname;
    if (host === 'localhost' || host === '127.0.0.1') {
      return 'http://127.0.0.1:8787';
    }
    return PRODUCTION_API_URL;
  }

  return 'http://127.0.0.1:8787';
}

let cachedSession: AuthSession | null = null;
let sessionLoaded = false;
const authListeners = new Set<AuthListener>();

async function loadStoredSession(): Promise<AuthSession | null> {
  if (sessionLoaded) return cachedSession;
  try {
    const raw = await storageAdapter.getItem(SESSION_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AuthSession;
      if (parsed && typeof parsed.access_token === 'string') {
        cachedSession = parsed;
      }
    }
  } catch {
    cachedSession = null;
  }
  sessionLoaded = true;
  return cachedSession;
}

async function persistSession(session: AuthSession | null, event?: AuthChangeEvent) {
  cachedSession = session;
  sessionLoaded = true;
  if (session) {
    await storageAdapter.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
  } else {
    await storageAdapter.removeItem(SESSION_STORAGE_KEY);
  }
  if (event) {
    for (const listener of Array.from(authListeners)) {
      try {
        listener(event, session);
      } catch {
        // Isolate subscriber errors
      }
    }
  }
}

async function getAuthHeaders(): Promise<Record<string, string>> {
  const session = await loadStoredSession();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Client-Info': 'festevent-web-client/1.0',
  };
  if (session?.access_token) {
    headers.Authorization = `Bearer ${session.access_token}`;
  }
  return headers;
}

async function apiFetch<T = any>(
  path: string,
  init: RequestInit = {},
): Promise<{ ok: boolean; status: number; body: T | null }> {
  const baseUrl = getApiBaseUrl();
  const url = path.startsWith('http://') || path.startsWith('https://') ? path : `${baseUrl}${path}`;
  const defaultHeaders = await getAuthHeaders();
  const mergedHeaders: Record<string, string> = {
    ...defaultHeaders,
    ...((init.headers as Record<string, string>) || {}),
  };
  const bookmarkKey = `${D1_BOOKMARK_STORAGE_KEY}:${baseUrl}`;
  const bookmark = await storageAdapter.getItem(bookmarkKey);
  if (bookmark && !mergedHeaders['X-D1-Bookmark'] && !mergedHeaders['x-d1-bookmark']) {
    mergedHeaders['X-D1-Bookmark'] = bookmark;
  }

  if (init.body instanceof FormData) {
    delete mergedHeaders['Content-Type'];
  }

  const response = await fetch(url, {
    ...init,
    headers: mergedHeaders,
  });
  const nextBookmark = response.headers.get('x-d1-bookmark');
  if (nextBookmark) {
    await storageAdapter.setItem(bookmarkKey, nextBookmark);
  }

  const text = await response.text();
  let parsed: any = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = { message: text };
    }
  }

  return { ok: response.ok, status: response.status, body: parsed };
}

type FilterSpec = { column: string; op: string; value: unknown };
type OrderSpec = { column: string; ascending?: boolean; nullsFirst?: boolean };

class DbQueryBuilder<T = any> implements PromiseLike<ApiResponse<T>> {
  private table: string;
  private method: 'GET' | 'POST' | 'PATCH' | 'DELETE' = 'GET';
  private selectClause = '*';
  private payload: unknown = null;
  private isUpsert = false;
  private onConflict?: string;
  private filters: FilterSpec[] = [];
  private orders: OrderSpec[] = [];
  private limitValue?: number;
  private offsetValue?: number;
  private isSingle = false;
  private isMaybeSingle = false;
  private countMode?: string;
  private headOnly = false;
  private signal?: AbortSignal;

  constructor(table: string) {
    this.table = table;
  }

  select(columns = '*', options?: { count?: 'exact' | 'planned' | 'estimated'; head?: boolean }) {
    this.selectClause = columns;
    if (options?.count) this.countMode = options.count;
    if (options?.head) this.headOnly = true;
    return this;
  }

  insert(values: Record<string, any> | Record<string, any>[]) {
    this.method = 'POST';
    this.payload = values;
    this.isUpsert = false;
    return this;
  }

  upsert(
    values: Record<string, any> | Record<string, any>[],
    options?: { onConflict?: string; ignoreDuplicates?: boolean },
  ) {
    this.method = 'POST';
    this.payload = values;
    this.isUpsert = true;
    this.onConflict = options?.onConflict;
    return this;
  }

  update(values: Record<string, any>) {
    this.method = 'PATCH';
    this.payload = values;
    return this;
  }

  delete() {
    this.method = 'DELETE';
    return this;
  }

  eq(column: string, value: unknown) {
    this.filters.push({ column, op: 'eq', value });
    return this;
  }

  neq(column: string, value: unknown) {
    this.filters.push({ column, op: 'neq', value });
    return this;
  }

  gt(column: string, value: unknown) {
    this.filters.push({ column, op: 'gt', value });
    return this;
  }

  gte(column: string, value: unknown) {
    this.filters.push({ column, op: 'gte', value });
    return this;
  }

  lt(column: string, value: unknown) {
    this.filters.push({ column, op: 'lt', value });
    return this;
  }

  lte(column: string, value: unknown) {
    this.filters.push({ column, op: 'lte', value });
    return this;
  }

  like(column: string, pattern: string) {
    this.filters.push({ column, op: 'like', value: pattern });
    return this;
  }

  ilike(column: string, pattern: string) {
    this.filters.push({ column, op: 'ilike', value: pattern });
    return this;
  }

  is(column: string, value: null | boolean) {
    this.filters.push({ column, op: 'is', value });
    return this;
  }

  in(column: string, values: unknown[]) {
    this.filters.push({ column, op: 'in', value: values });
    return this;
  }

  contains(column: string, value: unknown) {
    this.filters.push({ column, op: 'contains', value });
    return this;
  }

  overlaps(column: string, value: unknown) {
    this.filters.push({ column, op: 'overlaps', value });
    return this;
  }

  not(column: string, op: string, value: unknown) {
    this.filters.push({ column, op: 'not', value: { op, value } });
    return this;
  }

  or(expression: string) {
    this.filters.push({ column: '__or__', op: 'or', value: expression });
    return this;
  }

  filter(column: string, op: string, value: unknown) {
    this.filters.push({ column, op, value });
    return this;
  }

  order(column: string, options?: { ascending?: boolean; nullsFirst?: boolean }) {
    this.orders.push({
      column,
      ascending: options?.ascending ?? true,
      nullsFirst: options?.nullsFirst,
    });
    return this;
  }

  limit(count: number) {
    this.limitValue = count;
    return this;
  }

  range(from: number, to: number) {
    this.offsetValue = from;
    this.limitValue = Math.max(0, to - from + 1);
    return this;
  }

  single<U = T>(): DbQueryBuilder<U> {
    this.isSingle = true;
    return this as unknown as DbQueryBuilder<U>;
  }

  maybeSingle<U = T>(): DbQueryBuilder<U> {
    this.isMaybeSingle = true;
    return this as unknown as DbQueryBuilder<U>;
  }

  returns<U = T>(): DbQueryBuilder<U> {
    return this as unknown as DbQueryBuilder<U>;
  }

  abortSignal(signal: AbortSignal) {
    this.signal = signal;
    return this;
  }

  private async execute(): Promise<ApiResponse<T>> {
    try {
      const encodedTable = encodeURIComponent(this.table);
      if (this.method === 'GET') {
        const qs = new URLSearchParams();
        if (this.selectClause) qs.set('select', this.selectClause);
        if (this.filters.length) qs.set('filters', JSON.stringify(this.filters));
        if (this.orders.length) qs.set('order', JSON.stringify(this.orders));
        if (this.limitValue !== undefined) qs.set('limit', String(this.limitValue));
        if (this.offsetValue !== undefined) qs.set('offset', String(this.offsetValue));
        if (this.isSingle) qs.set('single', '1');
        if (this.isMaybeSingle) qs.set('maybeSingle', '1');
        if (this.countMode) qs.set('count', this.countMode);
        if (this.headOnly) qs.set('head', '1');

        const res = await apiFetch<ApiResponse<T>>(`/api/db/${encodedTable}?${qs.toString()}`, {
          method: 'GET',
          signal: this.signal,
        });
        if (!res.ok && res.body?.error) {
          return { data: null, error: res.body.error, count: res.body.count ?? null };
        }
        return {
          data: res.body?.data ?? null,
          error: res.body?.error ?? (res.ok ? null : { message: `HTTP ${res.status}`, status: res.status }),
          count: res.body?.count ?? null,
        };
      }

      if (this.method === 'POST') {
        const res = await apiFetch<ApiResponse<T>>(`/api/db/${encodedTable}`, {
          method: 'POST',
          signal: this.signal,
          body: JSON.stringify({
            rows: this.payload,
            upsert: this.isUpsert,
            onConflict: this.onConflict,
            select: this.selectClause,
            single: this.isSingle,
            maybeSingle: this.isMaybeSingle,
          }),
        });
        return {
          data: res.body?.data ?? null,
          error: res.body?.error ?? (res.ok ? null : { message: `HTTP ${res.status}`, status: res.status }),
          count: res.body?.count ?? null,
        };
      }

      if (this.method === 'PATCH') {
        const res = await apiFetch<ApiResponse<T>>(`/api/db/${encodedTable}`, {
          method: 'PATCH',
          signal: this.signal,
          body: JSON.stringify({
            values: this.payload,
            filters: this.filters,
            select: this.selectClause,
            single: this.isSingle,
            maybeSingle: this.isMaybeSingle,
          }),
        });
        return {
          data: res.body?.data ?? null,
          error: res.body?.error ?? (res.ok ? null : { message: `HTTP ${res.status}`, status: res.status }),
          count: res.body?.count ?? null,
        };
      }

      const res = await apiFetch<ApiResponse<T>>(`/api/db/${encodedTable}`, {
        method: 'DELETE',
        signal: this.signal,
        body: JSON.stringify({
          filters: this.filters,
          select: this.selectClause,
        }),
      });
      return {
        data: res.body?.data ?? null,
        error: res.body?.error ?? (res.ok ? null : { message: `HTTP ${res.status}`, status: res.status }),
        count: res.body?.count ?? null,
      };
    } catch (err: any) {
      return {
        data: null,
        error: { code: 'NETWORK_ERROR', message: err?.message || 'Network request failed' },
        count: null,
      };
    }
  }

  then<TResult1 = ApiResponse<T>, TResult2 = never>(
    onfulfilled?: ((value: ApiResponse<T>) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: any) => TResult2 | PromiseLike<TResult2>) | null,
  ): Promise<TResult1 | TResult2> {
    return this.execute().then(onfulfilled, onrejected);
  }
}

class RpcQueryBuilder<T = any> implements PromiseLike<ApiResponse<T>> {
  private fn: string;
  private params: Record<string, unknown>;
  private countMode?: string;
  private headOnly = false;
  private selectClause?: string;
  private filters: FilterSpec[] = [];
  private orders: OrderSpec[] = [];
  private offsetValue?: number;
  private limitValue?: number;
  private isSingle = false;
  private isMaybeSingle = false;
  private signal?: AbortSignal;

  constructor(fn: string, params: Record<string, unknown> = {}, options?: { count?: string; head?: boolean }) {
    this.fn = fn;
    this.params = params;
    this.countMode = options?.count;
    this.headOnly = Boolean(options?.head);
  }

  select(columns = '*') {
    this.selectClause = columns;
    return this;
  }

  eq(column: string, value: unknown) {
    this.filters.push({ column, op: 'eq', value });
    return this;
  }

  neq(column: string, value: unknown) {
    this.filters.push({ column, op: 'neq', value });
    return this;
  }

  in(column: string, values: unknown[]) {
    this.filters.push({ column, op: 'in', value: values });
    return this;
  }

  is(column: string, value: null | boolean) {
    this.filters.push({ column, op: 'is', value });
    return this;
  }

  or(expression: string) {
    this.filters.push({ column: '__or__', op: 'or', value: expression });
    return this;
  }

  order(column: string, options?: { ascending?: boolean; nullsFirst?: boolean }) {
    this.orders.push({ column, ascending: options?.ascending ?? true, nullsFirst: options?.nullsFirst });
    return this;
  }

  range(from: number, to: number) {
    this.offsetValue = from;
    this.limitValue = Math.max(0, to - from + 1);
    return this;
  }

  limit(n: number) {
    this.limitValue = n;
    return this;
  }

  single<U = T>(): RpcQueryBuilder<U> {
    this.isSingle = true;
    return this as unknown as RpcQueryBuilder<U>;
  }

  maybeSingle<U = T>(): RpcQueryBuilder<U> {
    this.isMaybeSingle = true;
    return this as unknown as RpcQueryBuilder<U>;
  }

  returns<U = T>(): RpcQueryBuilder<U> {
    return this as unknown as RpcQueryBuilder<U>;
  }

  abortSignal(signal: AbortSignal) {
    this.signal = signal;
    return this;
  }

  private async execute(): Promise<ApiResponse<T>> {
    try {
      const res = await apiFetch<ApiResponse<T>>(`/api/rpc/${encodeURIComponent(this.fn)}`, {
        method: 'POST',
        signal: this.signal,
        body: JSON.stringify({
          params: this.params,
          options: {
            count: this.countMode,
            head: this.headOnly,
            select: this.selectClause,
            filters: this.filters,
            order: this.orders,
            offset: this.offsetValue,
            limit: this.limitValue,
          },
        }),
      });
      if (!res.ok) {
        return {
          data: null,
          error: res.body?.error ?? { message: `RPC ${this.fn} failed (HTTP ${res.status})`, status: res.status },
          count: null,
        };
      }
      let data: any = res.body?.data ?? null;
      if ((this.isSingle || this.isMaybeSingle) && Array.isArray(data)) {
        data = data[0] ?? null;
      }
      return {
        data,
        error: res.body?.error ?? null,
        count: res.body?.count ?? (Array.isArray(res.body?.data) ? res.body!.data.length : null),
      };
    } catch (err: any) {
      return {
        data: null,
        error: { code: 'NETWORK_ERROR', message: err?.message || `RPC ${this.fn} request failed` },
        count: null,
      };
    }
  }

  then<TResult1 = ApiResponse<T>, TResult2 = never>(
    onfulfilled?: ((value: ApiResponse<T>) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: any) => TResult2 | PromiseLike<TResult2>) | null,
  ): Promise<TResult1 | TResult2> {
    return this.execute().then(onfulfilled, onrejected);
  }
}

class RealtimeChannelShim {
  topic: string;
  constructor(topic: string) {
    this.topic = topic;
  }
  on(_event: string, _filter: any, _callback?: (payload: any) => void) {
    return this;
  }
  subscribe(callback?: (status: string) => void) {
    if (typeof callback === 'function') {
      setTimeout(() => callback('SUBSCRIBED'), 0);
    }
    return this;
  }
  unsubscribe() {
    return Promise.resolve('ok');
  }
  send(_payload: any) {
    return Promise.resolve('ok');
  }
}

export const apiClient = {
  from<T = any>(table: string) {
    return new DbQueryBuilder<T>(table);
  },

  rpc<T = any>(fn: string, params: Record<string, unknown> = {}, options?: { count?: string; head?: boolean }) {
    return new RpcQueryBuilder<T>(fn, params, options);
  },

  auth: {
    async signInWithPassword(credentials: { email: string; password: string }) {
      try {
        const res = await apiFetch<any>('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email: credentials.email, password: credentials.password }),
        });
        if (!res.ok || !res.body?.session) {
          return {
            data: { user: null, session: null },
            error: { code: res.body?.error || 'INVALID_CREDENTIALS', message: res.body?.message || 'Invalid login credentials' },
          };
        }
        await persistSession(res.body.session, 'SIGNED_IN');
        return {
          data: { user: res.body.user, session: res.body.session },
          error: null,
        };
      } catch (err: any) {
        return {
          data: { user: null, session: null },
          error: { code: 'NETWORK_ERROR', message: err?.message || 'Login request failed' },
        };
      }
    },

    async signUp(credentials: { email: string; password: string; options?: { data?: Record<string, unknown> } }) {
      try {
        const res = await apiFetch<any>('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify({
            email: credentials.email,
            password: credentials.password,
            ...(credentials.options?.data || {}),
          }),
        });
        if (!res.ok || !res.body?.session) {
          return {
            data: { user: null, session: null },
            error: { code: res.body?.error || 'SIGNUP_FAILED', message: res.body?.message || 'Registration failed' },
          };
        }
        await persistSession(res.body.session, 'SIGNED_IN');
        return { data: { user: res.body.user, session: res.body.session }, error: null };
      } catch (err: any) {
        return { data: { user: null, session: null }, error: { message: err?.message || 'Registration failed' } };
      }
    },

    async signOut(options?: { scope?: 'global' | 'local' | 'others' }) {
      const current = await loadStoredSession();
      try {
        await apiFetch('/api/auth/logout', {
          method: 'POST',
          body: JSON.stringify({
            refresh_token: current?.refresh_token,
            scope: options?.scope || 'global',
          }),
        });
      } catch {
        // Always clear local session even if offline
      }
      await persistSession(null, 'SIGNED_OUT');
      return { error: null };
    },

    async clearLocalSession() {
      await persistSession(null);
      return { error: null };
    },

    async validateSession(): Promise<{
      user: any | null;
      profile: {
        id: string;
        tenant_id: string | null;
        role: string | null;
        full_name?: string | null;
        is_superadmin?: boolean;
        organisation_id?: string | null;
      } | null;
      networkError: boolean;
    }> {
      try {
        const res = await apiFetch<any>('/api/auth/session', { method: 'GET' });
        if (!res.ok) {
          return { user: null, profile: null, networkError: res.status >= 500 };
        }
        const user = res.body?.user ?? null;
        const profile = res.body?.profile ?? null;
        if (user) {
          const stored = await loadStoredSession();
          if (stored?.access_token) {
            await persistSession({ ...stored, user });
          }
        }
        return { user, profile, networkError: false };
      } catch {
        return { user: null, profile: null, networkError: true };
      }
    },

    async getSession() {
      const stored = await loadStoredSession();
      if (!stored?.access_token) {
        return { data: { session: null }, error: null };
      }

      if (isSessionAccessTokenExpired(stored)) {
        if (stored.refresh_token) {
          const refreshed = await apiClient.auth.refreshSession();
          if (refreshed.data.session?.user?.id) {
            return { data: { session: refreshed.data.session }, error: null };
          }
          if (isAuthRejectedError(refreshed.error)) {
            await persistSession(null);
            return { data: { session: null }, error: null };
          }
          // Transient offline failure while holding a refresh token: return stored so team-leader offline mode can prompt retry
          return { data: { session: stored.user?.id ? stored : null }, error: null };
        }
        await persistSession(null);
        return { data: { session: null }, error: null };
      }

      if (stored.user?.id) {
        return { data: { session: stored }, error: null };
      }
      try {
        const res = await apiFetch<any>('/api/auth/session', { method: 'GET' });
        if (res.ok && res.body?.user) {
          const updated: AuthSession = { ...stored, user: res.body.user };
          await persistSession(updated);
          return { data: { session: updated }, error: null };
        }
        if (res.ok && !res.body?.user) {
          await persistSession(null);
        }
      } catch {
        // Offline or unreachable backend
      }
      return { data: { session: null }, error: null };
    },

    async getUser() {
      const stored = await loadStoredSession();
      if (!stored?.access_token) {
        return { data: { user: null }, error: null };
      }
      const res = await apiFetch<any>('/api/auth/me', { method: 'GET' });
      if (res.ok && res.body?.user) {
        return { data: { user: res.body.user }, error: null };
      }
      return { data: { user: stored.user ?? null }, error: null };
    },

    async setSession(tokens: { access_token: string; refresh_token: string }) {
      const tempSession: AuthSession = {
        access_token: tokens.access_token,
        refresh_token: tokens.refresh_token,
        token_type: 'bearer',
        user: null,
      };
      await persistSession(tempSession);
      const res = await apiFetch<any>('/api/auth/session', { method: 'GET' });
      if (!res.ok || !res.body?.user) {
        await persistSession(null);
        return {
          data: { user: null, session: null },
          error: { code: 'INVALID_SESSION', message: 'Failed to validate session' },
        };
      }
      const verified: AuthSession = {
        ...tempSession,
        user: res.body.user,
      };
      await persistSession(verified, 'SIGNED_IN');
      return { data: { user: res.body.user, session: verified }, error: null };
    },

    async refreshSession() {
      const current = await loadStoredSession();
      if (!current?.refresh_token) {
        return {
          data: { session: null, user: null, profile: null },
          error: { code: 'NO_REFRESH_TOKEN', message: 'No refresh token' },
        };
      }
      try {
        const res = await apiFetch<any>('/api/auth/refresh', {
          method: 'POST',
          body: JSON.stringify({ refresh_token: current.refresh_token }),
        });
        if (!res.ok || !res.body?.session) {
          const err = {
            code: res.body?.error || (res.status === 401 ? 'INVALID_TOKEN' : undefined),
            status: res.status,
            message: res.body?.message || 'Refresh failed',
          };
          if (res.status === 401 || res.status === 400) {
            await persistSession(null);
          }
          return { data: { session: null, user: null, profile: null }, error: err };
        }
        await persistSession(res.body.session, 'TOKEN_REFRESHED');
        return {
          data: { session: res.body.session, user: res.body.user, profile: res.body.profile ?? null },
          error: null,
        };
      } catch (err: any) {
        return {
          data: { session: null, user: null, profile: null },
          error: { code: 'NETWORK_ERROR', message: err?.message || 'Refresh failed' },
        };
      }
    },

    onAuthStateChange(callback: AuthListener) {
      authListeners.add(callback);
      loadStoredSession().then((session) => {
        try {
          callback('INITIAL_SESSION', session);
        } catch {
          // ignore
        }
      });
      return {
        data: {
          subscription: {
            unsubscribe: () => {
              authListeners.delete(callback);
            },
          },
        },
      };
    },
  },

  functions: {
    async invoke<T = any>(
      functionName: string,
      options?: { body?: Record<string, unknown>; headers?: Record<string, string> },
    ): Promise<{ data: T | null; error: (ApiError & { context?: { status: number; json: () => Promise<any> } }) | null }> {
      try {
        const res = await apiFetch<any>(`/api/functions/${encodeURIComponent(functionName)}`, {
          method: 'POST',
          headers: options?.headers,
          body: JSON.stringify(options?.body ?? {}),
        });
        if (!res.ok) {
          return {
            data: res.body as T,
            error: {
              code: res.body?.error || `HTTP_${res.status}`,
              message: res.body?.message || `Function ${functionName} failed`,
              status: res.status,
              context: {
                status: res.status,
                json: async () => res.body,
              },
            },
          };
        }
        return { data: res.body as T, error: null };
      } catch (err: any) {
        return {
          data: null,
          error: {
            code: 'NETWORK_ERROR',
            message: err?.message || `Could not invoke function ${functionName}`,
          },
        };
      }
    },
  },

  storage: {
    from(bucket: string) {
      const base = getApiBaseUrl();
      const normalize = (path: string) => `${bucket}/${path}`.replace(/\/+/g, '/').replace(/^\/+/, '');
      return {
        async upload(path: string, file: Blob | ArrayBuffer | Uint8Array, options?: {
          contentType?: string;
          upsert?: boolean;
          signal?: AbortSignal;
        }) {
          try {
            const key = normalize(path);
            const encoded = key.split('/').map(encodeURIComponent).join('/');
            const payloadBytes = await materializeUploadPayload(file);
            const windowOrigin =
              Platform.OS === 'web' && typeof window !== 'undefined' && window.location?.origin
                ? window.location.origin
                : null;
            const attempts = buildStorageUploadAttempts({
              primaryBaseUrl: base,
              encodedKey: encoded,
              windowOrigin,
            });
            const headers: Record<string, string> = {
              'Content-Type': options?.contentType || 'application/octet-stream',
              ...(options?.upsert === false ? { 'If-None-Match': '*' } : {}),
            };
            const res = await executeResilientStorageUpload(
              attempts,
              (attempt) =>
                apiFetch<any>(attempt.url, {
                  method: attempt.method,
                  headers,
                  body: payloadBytes as any,
                  signal: options?.signal,
                }),
              options?.signal,
            );
            if (!res.ok) {
              return {
                data: null,
                error: {
                  status: res.status,
                  message: res.body?.message || res.body?.error || `Upload failed (HTTP ${res.status})`,
                },
              };
            }
            return { data: { path: key, ...(res.body && typeof res.body === 'object' ? res.body : {}) }, error: null };
          } catch (err: any) {
            return { data: null, error: { message: err?.message || 'Upload failed' } };
          }
        },
        async remove(paths: string[]): Promise<{ data: string[] | null; error: ApiError | null }> {
          for (const p of paths) {
            const key = p.startsWith(`${bucket}/`) ? p : normalize(p);
            const encoded = key.split('/').map(encodeURIComponent).join('/');
            await apiFetch(`/api/storage/object/${encoded}`, { method: 'DELETE' });
          }
          return { data: paths, error: null };
        },
        getPublicUrl(path: string) {
          const key = path.startsWith(`${bucket}/`) ? path : normalize(path);
          const encoded = key.split('/').map(encodeURIComponent).join('/');
          return { data: { publicUrl: `${base}/api/storage/object/${encoded}` } };
        },
        async createSignedUrl(path: string, _expiresIn: number): Promise<{ data: { signedUrl: string } | null; error: ApiError | null }> {
          const key = path.startsWith(`${bucket}/`) ? path : normalize(path);
          const encoded = key.split('/').map(encodeURIComponent).join('/');
          return { data: { signedUrl: `${base}/api/storage/object/${encoded}` }, error: null };
        },
      };
    },
  },

  ai: {
    async listKeys(tenantId?: string): Promise<ApiResponse<{
      id: string;
      tenant_id: string | null;
      provider: 'gemini' | 'openai' | 'anthropic';
      label: string | null;
      masked_key: string;
      is_active: boolean;
      created_at: string;
    }[]>> {
      try {
        const qs = tenantId ? `?tenantId=${encodeURIComponent(tenantId)}` : '';
        const res = await apiFetch<any>(`/api/ai/keys${qs}`, { method: 'GET' });
        return {
          data: res.body?.data ?? null,
          error: res.body?.error ?? (res.ok ? null : { message: `HTTP ${res.status}`, status: res.status }),
          count: Array.isArray(res.body?.data) ? res.body.data.length : null,
        };
      } catch (err: any) {
        return { data: null, error: { code: 'NETWORK_ERROR', message: err?.message || 'Failed to load AI keys' }, count: null };
      }
    },

    async addKey(input: {
      provider: 'gemini' | 'openai' | 'anthropic';
      apiKey: string;
      label?: string;
      tenantId?: string;
    }): Promise<ApiResponse<any>> {
      try {
        const res = await apiFetch<any>('/api/ai/keys', {
          method: 'POST',
          body: JSON.stringify(input),
        });
        return {
          data: res.body?.data ?? null,
          error: res.body?.error ?? (res.ok ? null : { message: `HTTP ${res.status}`, status: res.status }),
          count: null,
        };
      } catch (err: any) {
        return { data: null, error: { code: 'NETWORK_ERROR', message: err?.message || 'Failed to save API key' }, count: null };
      }
    },

    async updateKey(
      id: string,
      patch: { is_active?: boolean; label?: string | null; tenantId?: string },
    ): Promise<ApiResponse<any>> {
      try {
        const res = await apiFetch<any>(`/api/ai/keys/${encodeURIComponent(id)}`, {
          method: 'PATCH',
          body: JSON.stringify(patch),
        });
        return {
          data: res.body?.data ?? null,
          error: res.body?.error ?? (res.ok ? null : { message: `HTTP ${res.status}`, status: res.status }),
          count: null,
        };
      } catch (err: any) {
        return { data: null, error: { code: 'NETWORK_ERROR', message: err?.message || 'Failed to update API key' }, count: null };
      }
    },

    async deleteKey(id: string, tenantId?: string): Promise<ApiResponse<{ id: string; deleted: boolean }>> {
      try {
        const qs = tenantId ? `?tenantId=${encodeURIComponent(tenantId)}` : '';
        const res = await apiFetch<any>(`/api/ai/keys/${encodeURIComponent(id)}${qs}`, {
          method: 'DELETE',
        });
        return {
          data: res.body?.data ?? null,
          error: res.body?.error ?? (res.ok ? null : { message: `HTTP ${res.status}`, status: res.status }),
          count: null,
        };
      } catch (err: any) {
        return { data: null, error: { code: 'NETWORK_ERROR', message: err?.message || 'Failed to delete API key' }, count: null };
      }
    },

    async chat(payload: {
      scope: 'public' | 'admin';
      tenantId?: string;
      festivalId?: string;
      message: string;
      history?: { role: 'user' | 'assistant'; content: string }[];
      systemInstruction?: string;
      model?: string;
    }): Promise<{ ok: boolean; provider?: string; response?: string; code?: string; error?: string }> {
      try {
        const res = await apiFetch<any>('/api/ai/chat', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        if (!res.body) {
          return { ok: false, code: 'EMPTY_RESPONSE', error: `AI request failed (HTTP ${res.status})` };
        }
        return res.body;
      } catch (err: any) {
        return { ok: false, code: 'NETWORK_ERROR', error: err?.message || 'Could not reach AI service' };
      }
    },
  },

  channel(topic: string) {
    return new RealtimeChannelShim(topic);
  },

  removeChannel(channel: any) {
    if (channel && typeof channel.unsubscribe === 'function') {
      return channel.unsubscribe();
    }
    return Promise.resolve('ok');
  },
};

export const api = apiClient;
export type FesteventApiClient = typeof apiClient;
