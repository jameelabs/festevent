import { teamUi } from '@/constants/teamLeaderTheme';
import {
  DarkTheme,
  DefaultTheme,
  ThemeProvider,
} from "@react-navigation/native";
import { Slot, Stack, usePathname, useRouter, useSegments } from "expo-router";
import { StatusBar } from "expo-status-bar";
import "react-native-reanimated";
import "../global.css";
import { ActivityIndicator, AppState, Platform, Pressable, Text, View } from "react-native";

import { useColorScheme } from "@/hooks/use-color-scheme";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  useFonts,
  Poppins_400Regular,
  Poppins_500Medium,
  Poppins_600SemiBold,
  Poppins_700Bold,
  Poppins_900Black,
} from "@expo-google-fonts/poppins";
import {
  Montserrat_300Light,
  Montserrat_700Bold,
} from "@expo-google-fonts/montserrat";
import { useEffect, useRef, useState } from "react";
import * as SplashScreen from "expo-splash-screen";
import { useProtectedRoute } from "../core/hooks/useProtectedRoute";
import { useAuthStore } from "../core/store/authStore";
import { apiClient } from "../core/config/apiClient";
import { NotificationProvider } from "../core/contexts/NotificationContext";
import { NotificationToast } from "../components/ui/NotificationToast";
import { GlobalRichTooltipOverlay } from "../components/ui/RichTooltip";
import { PwaUpdateNotice } from "../components/pwa/PwaUpdateNotice";
import { PwaNetworkStatus } from "../components/pwa/PwaNetworkStatus";
import { FesteventLoadingScreen } from "../components/loading-ui/FesteventLoadingScreen";
import { ButtonThemeSurface } from '@/components/ui/ButtonThemeSurface';
import { capturePageView } from '@/core/analytics/posthog';

// Removed top-level preventAutoHideAsync, moving it inside component

const LOADING_BG = "#F5F5F7";

function AppLoadingScreen() {
  const pathname = usePathname();
  const router = useRouter();
  const teamRoute = pathname.startsWith('/team');
  const teamSessionStatus = useAuthStore((state) => state.teamSessionStatus);
  const teamSessionError = useAuthStore((state) => state.teamSessionError);
  const checkSession = useAuthStore((state) => state.checkSession);
  const logoutTeamLeader = useAuthStore((state) => state.logoutTeamLeader);
  const [logoutError, setLogoutError] = useState('');
  const segments = useSegments();
  const isPublicRoute = segments[0] === '(public)' || segments[0] === 'candidate' || segments[0] === 'verify';

  if (teamRoute && teamSessionStatus === 'error') {
    return (
      <View style={{ flex: 1, backgroundColor: teamUi.colors.background, justifyContent: 'center', alignItems: 'center', padding: 24 }}>
        <View style={{ width: '100%', maxWidth: 420, padding: 20, borderRadius: 16, borderWidth: 1, borderColor: teamUi.colors.border, backgroundColor: teamUi.colors.surface }}>
          <Text style={{ color: teamUi.colors.text, fontSize: 17, fontWeight: '800' }}>Team Leader session</Text>
          <Text accessibilityRole="alert" style={{ color: teamUi.colors.textMuted, fontSize: 13, lineHeight: 20, marginTop: 8 }}>{teamSessionError}</Text>
          {logoutError ? <Text accessibilityRole="alert" style={{ color: teamUi.colors.danger, fontSize: 12, marginTop: 8 }}>{logoutError}</Text> : null}
          <Pressable accessibilityRole="button" onPress={() => checkSession({ teamLeaderRoute: true })}
            style={{ minHeight: 44, marginTop: 18, borderRadius: 999, backgroundColor: teamUi.colors.primary, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: teamUi.colors.onPrimary, fontSize: 13, fontWeight: '700' }}>Retry</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={async () => {
            setLogoutError('');
            try {
              await logoutTeamLeader();
              router.replace('/team/login');
            } catch (error: any) {
              setLogoutError(error?.message || 'Could not sign out. Please try again.');
            }
          }} style={{ minHeight: 44, marginTop: 8, borderRadius: 999, borderWidth: 1, borderColor: teamUi.colors.border, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: teamUi.colors.text, fontSize: 13, fontWeight: '700' }}>Sign out on this device</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  if (!isPublicRoute) return <FesteventLoadingScreen />;

  // Keep the public portal's existing loader separate from the admin portal loader.
  return (
    <View style={{ flex: 1, backgroundColor: LOADING_BG, justifyContent: "center", alignItems: "center" }}>
      <ActivityIndicator size="large" color="#007AFF" />
    </View>
  );
}

function LayoutContent() {
  const blockProtectedCoreRoute = useProtectedRoute();
  const pathname = usePathname();
  const segments = useSegments();
  const analyticsRoute = segments.join('/');

  useEffect(() => {
    if (Platform.OS === 'web' && !blockProtectedCoreRoute) {
      capturePageView(analyticsRoute);
    }
  }, [analyticsRoute, blockProtectedCoreRoute]);

  useEffect(() => {
    if (Platform.OS !== "web" || typeof document === "undefined") return;
    const manifestPath = pathname === "/team-leaders"
      ? "/team-management-manifest.json"
      : pathname === "/team" || pathname.startsWith("/team/")
        ? "/team-manifest.json"
        : pathname.startsWith("/stage-management/venue/")
          ? `/portal-manifest?portal=stage&identity=${encodeURIComponent(pathname.split('/')[3] || '')}`
        : "/manifest.json";
    const portal = pathname === "/team-leaders"
      ? "team-management"
      : pathname === "/team" || pathname.startsWith("/team/")
        ? "team"
      : pathname.startsWith("/stage-management/venue/") ? "stage" : "admin";
    const links = Array.from(document.querySelectorAll<HTMLLinkElement>('link[rel~="manifest"]'));
    if (links.length === 0) {
      const link = document.createElement("link");
      link.rel = "manifest";
      link.href = manifestPath;
      document.head.appendChild(link);
      return;
    }
    links.forEach((link) => {
      if (link.dataset.portalPwa === portal) return;
      link.href = manifestPath;
      delete link.dataset.portalPwa;
    });
  }, [pathname]);

  if (blockProtectedCoreRoute) return <AppLoadingScreen />;
  return (
    <>
      <ButtonThemeSurface><Slot /></ButtonThemeSurface>
      {pathname.startsWith('/stage-management/venue/') ? <PwaUpdateNotice /> : null}
      <PwaNetworkStatus />
    </>
  );
}

export const unstable_settings = {
  anchor: "(public)",
};

const queryClient = new QueryClient();

export default function RootLayout() {
  const colorScheme = useColorScheme();
  const pathname = usePathname();
  const teamPortalAtStartup = useRef(pathname.startsWith('/team/')).current;
  const checkSession = useAuthStore((state) => state.checkSession);
  const initialized = useAuthStore((state) => state.initialized);

  const [fontsLoaded, fontError] = useFonts(
    Platform.OS === "web"
      ? {}
      : {
          Poppins_400Regular,
          Poppins_500Medium,
          Poppins_600SemiBold,
          Poppins_700Bold,
          Poppins_900Black,
          Montserrat_300Light,
          Montserrat_700Bold,
          CooperBlack: require("../../fonts/CooperBlack-Std.otf"),
          Outfit: require("../../public/fonts/Outfit_400Regular.ttf"),
          Outfit_400Regular: require("../../public/fonts/Outfit_400Regular.ttf"),
          Outfit_500Medium: require("../../public/fonts/Outfit_500Medium.ttf"),
          Outfit_600SemiBold: require("../../public/fonts/Outfit_600SemiBold.ttf"),
          Outfit_700Bold: require("../../public/fonts/Outfit_700Bold.ttf"),
        },
  );

  useEffect(() => {
    SplashScreen.preventAutoHideAsync().catch(() => {});

    const { data: { subscription } } = apiClient.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') {
        queryClient.clear();
        useAuthStore.getState().setUser(null, null, null, false);
        return;
      }

      if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
        if (event === 'SIGNED_IN' && useAuthStore.getState().user?.id !== session?.user?.id) {
          // Festevent D1 also emits SIGNED_IN for an existing session on tab focus.
          // Clear private cached responses only when the account actually changes.
          queryClient.clear();
        }
        // Run profile/session reads after the auth callback has returned.
        setTimeout(() => {
          void useAuthStore.getState().checkSession({ teamLeaderRoute: teamPortalAtStartup });
        }, 0);
      }
    });

    checkSession({ teamLeaderRoute: teamPortalAtStartup });
    return () => subscription.unsubscribe();
  }, [checkSession, teamPortalAtStartup]);

  useEffect(() => {
    if (!teamPortalAtStartup) return;
    const retryIfRecovering = () => {
      if (useAuthStore.getState().teamSessionStatus === 'error') {
        checkSession({ teamLeaderRoute: true });
      }
    };
    if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof document !== 'undefined') {
      window.addEventListener('online', retryIfRecovering);
      document.addEventListener('visibilitychange', retryIfRecovering);
    }
    const appStateListener = AppState.addEventListener('change', (state) => {
      if (state === 'active') retryIfRecovering();
    });
    return () => {
      if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof document !== 'undefined') {
        window.removeEventListener('online', retryIfRecovering);
        document.removeEventListener('visibilitychange', retryIfRecovering);
      }
      appStateListener.remove();
    };
  }, [checkSession, teamPortalAtStartup]);

  useEffect(() => {
    if ((fontsLoaded || fontError) && initialized) {
      SplashScreen.hideAsync();
      if (Platform.OS === "web" && typeof document !== "undefined") {
        document.documentElement.removeAttribute("data-private-loading");
      }
    }
  }, [fontsLoaded, fontError, initialized]);

  const isAnonPublicCandidateWeb = Platform.OS === 'web'
    && (pathname === '/candidate-search' || pathname.startsWith('/candidate/') || pathname === '/verify')
    && typeof window !== 'undefined'
    && (() => {
      try {
        return !Object.keys(window.localStorage).some((k) => k.startsWith('sb-') && k.endsWith('-auth-token'));
      } catch {
        return false;
      }
    })();

  if (!isAnonPublicCandidateWeb && ((!fontsLoaded && !fontError) || !initialized)) {
    return <AppLoadingScreen />;
  }

  const CustomLightTheme = {
    ...DefaultTheme,
    colors: {
      ...DefaultTheme.colors,
      background: "#F6F7FB",
      card: "#FFFFFF",
      border: "#E6E9EF",
      primary: "#0073EA",
      text: "#181B34",
    },
  };

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider value={CustomLightTheme}>
        <NotificationProvider>
          <NotificationToast />
          <GlobalRichTooltipOverlay />
          <LayoutContent />
          <StatusBar style="dark" />
        </NotificationProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

