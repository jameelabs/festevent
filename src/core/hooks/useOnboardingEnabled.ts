import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';
import { Platform } from 'react-native';
import {
  ONBOARDING_OVERRIDE_STORAGE_KEY,
  getOnboardingStatus,
  hydrateOnboardingOverride,
  resetOnboardingOverride,
  setOnboardingEnabled,
  subscribeOnboardingFlag,
} from '../config/features';

let nativeHydrated = false;

export function useOnboardingEnabled() {
  const [status, setStatus] = useState(() => getOnboardingStatus());

  useEffect(() => {
    setStatus(getOnboardingStatus());
    const unsubscribe = subscribeOnboardingFlag(() => {
      setStatus(getOnboardingStatus());
    });

    if (Platform.OS !== 'web' && !nativeHydrated) {
      nativeHydrated = true;
      AsyncStorage.getItem(ONBOARDING_OVERRIDE_STORAGE_KEY)
        .then((raw) => {
          if (raw === 'true' || raw === 'false') {
            hydrateOnboardingOverride(raw);
          }
        })
        .catch(() => {
          // Ignore AsyncStorage read errors
        });
    }

    return unsubscribe;
  }, []);

  const activate = useCallback(() => {
    setOnboardingEnabled(true);
    if (Platform.OS !== 'web') {
      void AsyncStorage.setItem(ONBOARDING_OVERRIDE_STORAGE_KEY, 'true').catch(() => {});
    }
  }, []);

  const deactivate = useCallback(() => {
    setOnboardingEnabled(false);
    if (Platform.OS !== 'web') {
      void AsyncStorage.setItem(ONBOARDING_OVERRIDE_STORAGE_KEY, 'false').catch(() => {});
    }
  }, []);

  const reset = useCallback(() => {
    resetOnboardingOverride();
    if (Platform.OS !== 'web') {
      void AsyncStorage.removeItem(ONBOARDING_OVERRIDE_STORAGE_KEY).catch(() => {});
    }
  }, []);

  const toggle = useCallback(() => {
    if (getOnboardingStatus().enabled) {
      deactivate();
    } else {
      activate();
    }
  }, [activate, deactivate]);

  return {
    ...status,
    activate,
    deactivate,
    toggle,
    reset,
  };
}
