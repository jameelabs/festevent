import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FEATURE_FLAGS,
  ONBOARDING_OVERRIDE_STORAGE_KEY,
  getOnboardingStatus,
  hydrateOnboardingOverride,
  resetOnboardingOverride,
  setOnboardingEnabled,
  subscribeOnboardingFlag,
  type FeatureStorageLike,
} from '../features';

function createMemoryStorage(initial: Record<string, string> = {}): FeatureStorageLike {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

test('onboarding flag can be activated, deactivated, and reset on the frontend', () => {
  const prevEnv = process.env.EXPO_PUBLIC_ENABLE_ONBOARDING;
  delete process.env.EXPO_PUBLIC_ENABLE_ONBOARDING;

  try {
    const storage = createMemoryStorage();
    resetOnboardingOverride(storage);

    assert.equal(FEATURE_FLAGS.ENABLE_ONBOARDING, false);
    assert.deepEqual(getOnboardingStatus(storage), {
      enabled: false,
      override: null,
      envEnabled: false,
    });

    let notifications = 0;
    const unsubscribe = subscribeOnboardingFlag(() => {
      notifications += 1;
    });

    setOnboardingEnabled(true, storage);
    assert.equal(FEATURE_FLAGS.ENABLE_ONBOARDING, true);
    assert.equal(storage.getItem(ONBOARDING_OVERRIDE_STORAGE_KEY), 'true');
    assert.equal(notifications, 1);
    assert.deepEqual(getOnboardingStatus(storage), {
      enabled: true,
      override: true,
      envEnabled: false,
    });

    setOnboardingEnabled(false, storage);
    assert.equal(FEATURE_FLAGS.ENABLE_ONBOARDING, false);
    assert.equal(storage.getItem(ONBOARDING_OVERRIDE_STORAGE_KEY), 'false');
    assert.equal(notifications, 2);

    resetOnboardingOverride(storage);
    assert.equal(storage.getItem(ONBOARDING_OVERRIDE_STORAGE_KEY), null);
    assert.equal(FEATURE_FLAGS.ENABLE_ONBOARDING, false);
    assert.equal(notifications, 3);

    unsubscribe();
  } finally {
    if (prevEnv === undefined) delete process.env.EXPO_PUBLIC_ENABLE_ONBOARDING;
    else process.env.EXPO_PUBLIC_ENABLE_ONBOARDING = prevEnv;
    resetOnboardingOverride(createMemoryStorage());
  }
});

test('hydrateOnboardingOverride restores persisted frontend activation', () => {
  const storage = createMemoryStorage();
  resetOnboardingOverride(storage);

  assert.equal(hydrateOnboardingOverride('true'), true);
  assert.equal(FEATURE_FLAGS.ENABLE_ONBOARDING, true);

  assert.equal(hydrateOnboardingOverride('false'), false);
  assert.equal(FEATURE_FLAGS.ENABLE_ONBOARDING, false);

  hydrateOnboardingOverride(null);
});
