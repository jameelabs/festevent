// Central feature-flag configuration.
//
// EXPO_PUBLIC_ENABLE_ONBOARDING controls the tenant/child organisation
// onboarding and credential-reset surfaces (superadmin "Onboard" / "Reset",
// unit admin "Add New" / "Reset").
//
// SAFE DEFAULT: false. Enable via build env (`EXPO_PUBLIC_ENABLE_ONBOARDING=true`)
// or activate at runtime from the frontend controls.
// Communication Center is temporarily hidden/disabled. Re-enable by setting:
//   EXPO_PUBLIC_ENABLE_COMMUNICATION_CENTER=true

export const ONBOARDING_OVERRIDE_STORAGE_KEY = 'festevent_enable_onboarding_override_v1';

export interface FeatureStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function getDefaultStorage(): FeatureStorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Ignore storage access restrictions (e.g., private browsing / SSR)
  }
  return null;
}

export function getEnvOnboardingEnabled(): boolean {
  return (process.env.EXPO_PUBLIC_ENABLE_ONBOARDING || 'false') === 'true';
}

function readOverrideFromStorage(storage: FeatureStorageLike | null): boolean | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(ONBOARDING_OVERRIDE_STORAGE_KEY);
    if (raw === 'true') return true;
    if (raw === 'false') return false;
  } catch {
    // Ignore read failures
  }
  return null;
}

let hasLoadedInitialOverride = false;
let onboardingOverride: boolean | null = null;
const onboardingListeners = new Set<() => void>();

function ensureOverrideLoaded(storage: FeatureStorageLike | null = getDefaultStorage()): void {
  if (hasLoadedInitialOverride) return;
  onboardingOverride = readOverrideFromStorage(storage);
  hasLoadedInitialOverride = true;
}

function notifyOnboardingListeners(): void {
  onboardingListeners.forEach((listener) => {
    try {
      listener();
    } catch {
      // Never let a listener failure break other subscribers
    }
  });
}

export function isOnboardingEnabled(storage?: FeatureStorageLike | null): boolean {
  ensureOverrideLoaded(storage);
  return onboardingOverride !== null ? onboardingOverride : getEnvOnboardingEnabled();
}

export function getOnboardingStatus(storage?: FeatureStorageLike | null): {
  enabled: boolean;
  override: boolean | null;
  envEnabled: boolean;
} {
  ensureOverrideLoaded(storage);
  const envEnabled = getEnvOnboardingEnabled();
  return {
    enabled: onboardingOverride !== null ? onboardingOverride : envEnabled,
    override: onboardingOverride,
    envEnabled,
  };
}

export function setOnboardingEnabled(
  enabled: boolean,
  storage: FeatureStorageLike | null = getDefaultStorage(),
): boolean {
  hasLoadedInitialOverride = true;
  onboardingOverride = Boolean(enabled);
  if (storage) {
    try {
      storage.setItem(ONBOARDING_OVERRIDE_STORAGE_KEY, onboardingOverride ? 'true' : 'false');
    } catch {
      // Keep in-memory state even if storage write fails
    }
  }
  notifyOnboardingListeners();
  return onboardingOverride;
}

export function resetOnboardingOverride(
  storage: FeatureStorageLike | null = getDefaultStorage(),
): boolean {
  hasLoadedInitialOverride = true;
  onboardingOverride = null;
  if (storage) {
    try {
      storage.removeItem(ONBOARDING_OVERRIDE_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  }
  notifyOnboardingListeners();
  return getEnvOnboardingEnabled();
}

export function hydrateOnboardingOverride(rawValue: string | null): boolean {
  hasLoadedInitialOverride = true;
  if (rawValue === 'true') onboardingOverride = true;
  else if (rawValue === 'false') onboardingOverride = false;
  else onboardingOverride = null;
  notifyOnboardingListeners();
  return isOnboardingEnabled();
}

export function subscribeOnboardingFlag(listener: () => void): () => void {
  onboardingListeners.add(listener);
  return () => {
    onboardingListeners.delete(listener);
  };
}

export const FEATURE_FLAGS = {
  get ENABLE_ONBOARDING(): boolean {
    return isOnboardingEnabled();
  },
  ENABLE_COMMUNICATION_CENTER:
    (process.env.EXPO_PUBLIC_ENABLE_COMMUNICATION_CENTER || 'false') === 'true',
};
