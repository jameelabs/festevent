import { useEffect, useMemo, useState } from 'react';
import { Platform } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import type { LeaderboardRow, PublicPublishedResultRow } from '../../services/leaderboardService';
import type { PublicLeaderboardSettings } from '../../services/leaderboardSettingsService';
import type {
  PublicCategoryTopScorersGroup,
  PublicIndividualRankingRow,
} from '../utils/publicIndividualRankings';
import { readFreshPublicSnapshot } from '../utils/publicSnapshotFreshness';
import { getApiBaseUrl } from '../config/apiClient';
import { normalizePublicSnapshotPayload } from '../utils/resultEntryHelpers';

export type PublicSnapshot = {
  tenant_id: string;
  festival_id: string | null;
  revision: string | null;
  generated_at: string;
  expires_at: string;
  features: {
    public_page: boolean;
    public_leaderboard: boolean;
    sections: { schedule: boolean; results: boolean; participant_results: boolean; media: boolean };
  };
  settings: PublicLeaderboardSettings | null;
  leaderboard: LeaderboardRow[];
  results: PublicPublishedResultRow[];
  participant_results: PublicPublishedResultRow[];
  individual_rankings?: PublicIndividualRankingRow[];
  category_top_scorers?: PublicCategoryTopScorersGroup[];
  schedules: any[];
};

type PublicVersion = { tenant_id: string; revision: string | null; confirmed_at: number };
const MAX_AGE_MS = 120_000;
const VERSION_POLL_INTERVAL_MS = 90_000;
const VERSION_STALE_TIME_MS = 30_000;
const GC_RETENTION_MS = 10 * 60_000;

class PublicEndpointError extends Error {
  constructor(readonly status: number) {
    super(`Public endpoint returned ${status}`);
    this.name = 'PublicEndpointError';
  }
}

function shouldRetryPublicRequest(failureCount: number, error: unknown): boolean {
  return !(error instanceof PublicEndpointError && error.status === 429) && failureCount < 1;
}

function readCachedBrowserSnapshot(tenantId?: string | null): PublicSnapshot | undefined {
  if (Platform.OS !== 'web' || typeof window === 'undefined' || !tenantId) return undefined;
  try {
    const raw = window.localStorage.getItem(`festevent_pub_snap_v2:${tenantId}:active`)
      ?? window.sessionStorage.getItem(`festevent_pub_snap_v2:${tenantId}:active`);
    if (!raw) return undefined;
    const parsed = JSON.parse(raw) as { data?: PublicSnapshot };
    const snap = normalizePublicSnapshotPayload(parsed?.data as any, tenantId) as PublicSnapshot | null;
    if (!snap || snap.tenant_id?.toLowerCase() !== tenantId.toLowerCase() || !snap.features) return undefined;
    return snap;
  } catch {
    return undefined;
  }
}

function writeCachedBrowserSnapshot(tenantId: string, snapshot: PublicSnapshot) {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return;
  try {
    if (snapshot.revision && snapshot.features?.public_page === true) {
      window.localStorage.setItem(`festevent_pub_snap_v2:${tenantId}:active`, JSON.stringify({ data: snapshot }));
    }
  } catch {
    // ignore storage errors
  }
}

function normalizeRevisionValue(value: unknown): string | null {
  if (value === null || value === undefined || value === '') return null;
  const str = String(value).trim();
  return /^(0|[1-9][0-9]*)$/.test(str) ? str : null;
}

async function fetchJsonWithFallback(urls: string[], signal?: AbortSignal): Promise<Record<string, any>> {
  let lastError: Error | null = null;
  for (const url of urls) {
    try {
      const response = await fetch(url, {
        cache: 'no-store',
        credentials: 'omit',
        headers: { Accept: 'application/json' },
        signal,
      });
      if (!response.ok) {
        if (response.status === 429) {
          throw new PublicEndpointError(response.status);
        }
        lastError = new Error(`Public endpoint returned ${response.status}`);
        continue;
      }
      const contentType = response.headers.get('content-type') || '';
      if (!contentType.includes('json')) {
        lastError = new Error('Non-JSON response from public endpoint');
        continue;
      }
      return (await response.json()) as Record<string, any>;
    } catch (err: any) {
      if (err?.name === 'AbortError') throw err;
      lastError = err instanceof Error ? err : new Error(String(err));
    }
  }
  throw lastError ?? new Error('Public endpoint unavailable');
}

async function fetchPublicVersion(tenantId?: string | null, signal?: AbortSignal): Promise<PublicVersion> {
  const qs = tenantId ? `?tenant_id=${encodeURIComponent(tenantId)}` : '';
  const workerQs = tenantId ? `?tenantId=${encodeURIComponent(tenantId)}` : '';
  const apiBase = getApiBaseUrl();
  const data = await fetchJsonWithFallback(
    [`/api/public-version${qs}`, `${apiBase}/api/public/version${workerQs}`],
    signal,
  );
  const confirmedAt = Date.now();
  const resolvedTenantId = String(data.tenant_id || data.tenantId || tenantId || '').trim();
  const revision = normalizeRevisionValue(data.revision);
  if (!resolvedTenantId) {
    throw new Error('Invalid public version');
  }
  return { tenant_id: resolvedTenantId, revision, confirmed_at: confirmedAt };
}

async function fetchPublicSnapshot(
  tenantId?: string | null,
  expectedRevision?: string | null,
  signal?: AbortSignal,
): Promise<PublicSnapshot> {
  const qs = tenantId ? `?tenant_id=${encodeURIComponent(tenantId)}` : '';
  const workerQs = tenantId ? `?tenantId=${encodeURIComponent(tenantId)}` : '';
  const apiBase = getApiBaseUrl();
  const raw = await fetchJsonWithFallback(
    [`/api/public-snapshot${qs}`, `${apiBase}/api/public/snapshot${workerQs}`],
    signal,
  );
  const normalized = normalizePublicSnapshotPayload(raw, tenantId) as PublicSnapshot | null;
  if (!normalized) {
    throw new Error('Public snapshot payload is invalid');
  }
  const receivedAt = Date.now();
  if (expectedRevision !== undefined && expectedRevision !== null && normalized.revision !== null && normalized.revision !== expectedRevision) {
    // Allow newer revision without throwing an error
    const normalizedRevNum = Number(normalized.revision);
    const expectedRevNum = Number(expectedRevision);
    if (Number.isFinite(normalizedRevNum) && Number.isFinite(expectedRevNum) && normalizedRevNum < expectedRevNum) {
      throw new Error('Public snapshot version is stale');
    }
  }
  const fresh = readFreshPublicSnapshot(normalized, normalized.tenant_id, receivedAt, receivedAt);
  const finalSnap = fresh ?? normalized;
  writeCachedBrowserSnapshot(finalSnap.tenant_id, finalSnap);
  return finalSnap;
}

export function usePublicSnapshot(tenantId?: string | null, enabled = true) {
  const active = Platform.OS === 'web' && enabled;
  const scopeKey = tenantId || 'default';
  const cachedSnap = useMemo(() => (active ? readCachedBrowserSnapshot(tenantId) : undefined), [active, tenantId]);
  const [expiryTick, setExpiryTick] = useState(0);
  const version = useQuery({
    queryKey: ['public-snapshot-version', scopeKey],
    queryFn: ({ signal }) => fetchPublicVersion(tenantId, signal),
    enabled: active,
    initialData: cachedSnap
      ? { tenant_id: cachedSnap.tenant_id, revision: cachedSnap.revision ?? null, confirmed_at: Date.now() }
      : undefined,
    initialDataUpdatedAt: 0,
    staleTime: VERSION_STALE_TIME_MS,
    gcTime: GC_RETENTION_MS,
    refetchInterval: VERSION_POLL_INTERVAL_MS,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    retry: shouldRetryPublicRequest,
  });
  const targetRevision = version.data?.revision;
  const resolvedTenantForFetch = tenantId || version.data?.tenant_id || null;
  const query = useQuery({
    queryKey: ['public-snapshot', resolvedTenantForFetch || 'default', targetRevision ?? 'boot'],
    queryFn: ({ signal }) => fetchPublicSnapshot(resolvedTenantForFetch, targetRevision, signal),
    enabled: active,
    initialData: cachedSnap && (targetRevision === undefined || cachedSnap.revision === targetRevision)
      ? cachedSnap
      : undefined,
    staleTime: Infinity,
    gcTime: GC_RETENTION_MS,
    placeholderData: (previous) => {
      if (!previous) return undefined;
      if (
        resolvedTenantForFetch &&
        previous.tenant_id &&
        previous.tenant_id.toLowerCase() !== resolvedTenantForFetch.toLowerCase()
      ) {
        return undefined;
      }
      return previous;
    },
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: shouldRetryPublicRequest,
  });

  useEffect(() => {
    const baseTime = version.data?.confirmed_at ?? (query.dataUpdatedAt || undefined);
    if (!baseTime) return;
    const delay = baseTime + MAX_AGE_MS - Date.now();
    if (delay <= 0) {
      setExpiryTick((tick) => tick + 1);
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        void version.refetch();
      }
      return;
    }
    const timer = setTimeout(() => {
      setExpiryTick((tick) => tick + 1);
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        void version.refetch();
      }
    }, delay + 1);
    return () => clearTimeout(timer);
  }, [version.data, query.dataUpdatedAt, version]);

  void expiryTick;
  const effectiveTenantId = resolvedTenantForFetch || query.data?.tenant_id || null;
  const matching = !version.data || !query.data?.revision || query.data?.revision === version.data?.revision;
  const effectiveConfirmedAt = version.data?.confirmed_at ?? (query.dataUpdatedAt || undefined);
  const hasLiveConfirmation = version.dataUpdatedAt > 0 || query.dataUpdatedAt > 0;
  const tenantMatchesQueryData = Boolean(
    query.data &&
      (!effectiveTenantId || query.data.tenant_id?.toLowerCase() === effectiveTenantId.toLowerCase()),
  );
  const freshData = readFreshPublicSnapshot(query.data, effectiveTenantId, Date.now(), effectiveConfirmedAt);
  const data = tenantMatchesQueryData
    ? (matching || query.isFetching
        ? (freshData ?? (hasLiveConfirmation && query.data ? query.data : undefined))
        : query.data)
    : undefined;
  const hasError = query.isError && !data;
  return {
    ...query,
    data,
    isLoading: active && !hasError && !data,
    isError: hasError,
    error: query.error ?? version.error,
    isRefetching: version.isFetching || query.isFetching,
    refetch: async () => {
      const ver = await version.refetch();
      if (ver.data) return query.refetch();
      return query.refetch();
    },
  };
}
