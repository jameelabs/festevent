import { TEAM_DESKTOP_MIN_WIDTH } from '@/constants/teamLeaderTheme';
import { useTeamTheme, useTeamUi } from '@/core/contexts/TeamLeaderThemeContext';
import { TeamText as Text } from '@/components/team/TeamText';
import React, { useState } from "react";
import { Modal, Platform, Pressable, ScrollView, TouchableOpacity, useWindowDimensions, View } from "react-native";
import { useIsFocused } from "@react-navigation/native";
import { usePathname, useRouter } from "expo-router";
import {
  CalendarDays,
  ClipboardList,
  Gavel,
  Home,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  ScrollText,
  Sun,
  Trophy,
  Users,
  UserCircle,
  HelpCircle,
  BookOpen,
  X,
} from "lucide-react-native";
import { useAuthStore } from "@/core/store/authStore";
import { useTeamLeaderContext } from "@/core/contexts/TeamLeaderContext";
import { useTenantFeatures, type TeamPortalSection } from "@/core/hooks/useTenantFeatures";
import { FesteventLogo } from "@/components/ui/FesteventLogo";
import { applyPortalPwaMetadata } from "@/core/utils/portalPwaMetadata";
import { PwaUpdateNotice } from "@/components/pwa/PwaUpdateNotice";
import { toggleToolTourMode, useToolTourMode } from "@/components/ui/RichTooltip";
import { resolveToolTour } from "@/core/utils/toolTourCatalog";
import { HowToManualView } from "@/components/help/HowToManualView";

type IconType = React.ComponentType<{
  color?: string;
  size?: number;
  strokeWidth?: number;
}>;

type NavItem = {
  label: string;
  shortLabel?: string;
  path: string;
  icon: IconType;
  match: (pathname: string) => boolean;
};

const navItems: NavItem[] = [
  {
    label: "Dashboard",
    shortLabel: "Home",
    path: "/team/dashboard",
    icon: Home,
    match: (path) => path === "/team/dashboard" || path === "/team",
  },
  {
    label: "My Team",
    path: "/team/my-team",
    icon: Users,
    match: (path) => path.includes("/team/my-team"),
  },
  {
    label: "Schedule",
    path: "/team/schedule",
    icon: CalendarDays,
    match: (path) => path.includes("/team/schedule"),
  },
  {
    label: "Results",
    path: "/team/results",
    icon: Trophy,
    match: (path) => path.includes("/team/results"),
  },
  {
    label: "Participants",
    path: "/team/participants",
    icon: ScrollText,
    match: (path) => path.includes("/team/participants"),
  },
  {
    label: "Programs",
    path: "/team/programs",
    icon: ClipboardList,
    match: (path) => path.includes("/team/programs"),
  },
  {
    label: "Appeals",
    path: "/team/appeals",
    icon: Gavel,
    match: (path) => path.includes("/team/appeals"),
  },
  {
    label: "Announcements",
    path: "/team/announcements",
    icon: MessageSquare,
    match: (path) => path.includes("/team/announcements"),
  },
  {
    label: "Team Profile",
    path: "/team/profile",
    icon: UserCircle,
    match: (path) => path.includes("/team/profile"),
  },
];

const PersistentTeamShellContext = React.createContext(false);

export function TeamLeaderAppShell({
  children,
  hideMobileHeader = false,
  mobileEdgeToEdge = false,
  persistentShell = false,
}: {
  children: React.ReactNode;
  hideMobileHeader?: boolean;
  mobileEdgeToEdge?: boolean;
  persistentShell?: boolean;
}) {
  const insidePersistentShell = React.useContext(PersistentTeamShellContext);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [moreOpen, setMoreOpen] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);
  const pathname = usePathname();
  const isFocused = useIsFocused();
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const logoutTeamLeader = useAuthStore((s) => s.logoutTeamLeader);
  const { width } = useWindowDimensions();
  const { context } = useTeamLeaderContext();
  const { settings: tenantFeatures } = useTenantFeatures(context?.parent_tenant_id);
  const tourActive = useToolTourMode();
  const sectionByRoute: Partial<Record<string, TeamPortalSection>> = {
    '/team/my-team': 'my_team', '/team/schedule': 'schedule', '/team/results': 'results',
    '/team/participants': 'participants', '/team/programs': 'programs', '/team/announcements': 'announcements',
    '/team/profile': 'my_team',
  };
  const visibleNavItems = navItems.filter((item) => {
    const section = sectionByRoute[item.path];
    return !section || tenantFeatures.sections.team_leader_portal[section];
  });
  const ui = useTeamUi();
  const { mode, toggleMode } = useTeamTheme();

  React.useEffect(() => {
    if (insidePersistentShell) return;
    const mustUpdateCredentials = user?.app_metadata?.must_change_credentials
      || user?.app_metadata?.must_change_password
      || user?.user_metadata?.must_change_credentials
      || user?.user_metadata?.must_change_password;
    if (mustUpdateCredentials && pathname !== "/team/first-login") {
      router.replace("/team/first-login");
    }
  }, [insidePersistentShell, user, pathname, router]);
  React.useEffect(() => {
    if (insidePersistentShell) return;
    return applyPortalPwaMetadata('team', context?.team_name, context?.festival_team_id);
  }, [insidePersistentShell, context?.team_name, context?.festival_team_id]);
  const portalRootId = Platform.OS === 'web' && isFocused
    ? 'team-leader-portal-active'
    : 'team-leader-portal';

  // Phones keep bottom navigation; medium tablets and desktops use the sidebar.
  const showSidebar = width >= TEAM_DESKTOP_MIN_WIDTH;
  const sidebarWidth = width < 900 ? 232 : 264;
  const glassSurface = Platform.OS === 'web' ? {
    backdropFilter: 'blur(22px) saturate(180%)',
    WebkitBackdropFilter: 'blur(22px) saturate(180%)',
  } as any : {};
  const iconGlassSurface = Platform.OS === 'web' ? {
    backdropFilter: 'blur(16px) saturate(180%)',
    WebkitBackdropFilter: 'blur(16px) saturate(180%)',
  } as any : {};
  const activeNavGlass = Platform.OS === 'web' ? {
    backdropFilter: 'blur(16px) saturate(180%)',
    WebkitBackdropFilter: 'blur(16px) saturate(180%)',
    transition: 'flex 220ms cubic-bezier(0.22, 1, 0.36, 1), background-color 180ms ease, border-color 180ms ease',
  } as any : {};
  const bottomNavBackground = mode === 'dark' ? 'rgba(28,28,30,0.78)' : 'rgba(255,255,255,0.78)';
  const ThemeIcon = mode === 'dark' ? Sun : Moon;
  const themeActionLabel = mode === 'dark' ? 'Switch to light mode' : 'Switch to dark mode';

  if (insidePersistentShell) {
    return (
      <ScrollView
        style={{ flex: 1, backgroundColor: ui.colors.background }}
        showsVerticalScrollIndicator={showSidebar || !mobileEdgeToEdge}
        contentContainerStyle={showSidebar
          ? { padding: width < 900 ? 14 : 22 }
          : { paddingHorizontal: mobileEdgeToEdge ? 0 : 16, paddingTop: mobileEdgeToEdge ? 0 : 4, paddingBottom: 112 }}
      >
        <View nativeID={Platform.OS === 'web' && isFocused ? 'team-portal-page-active' : undefined}>
          {children}
        </View>
      </ScrollView>
    );
  }

  const handleLogout = async () => {
    await logoutTeamLeader();
    router.replace("/team/login");
  };

  const navigate = (path: string) => {
    if (pathname !== path) router.push(path as any);
    setMoreOpen(false);
  };

  // Desktop sidebar (macOS Sequoia translucent sidebar)
  if (showSidebar) {
    return (
      <View nativeID={portalRootId} style={{ flex: 1, flexDirection: "row", backgroundColor: ui.colors.background }}>
        {/* Sidebar */}
        <View
          style={{
            width: sidebarOpen ? sidebarWidth : 70,
            ...glassSurface,
            backgroundColor: ui.colors.sidebar,
            borderRightWidth: 1,
            borderRightColor: ui.colors.border,
            paddingTop: 18,
            paddingBottom: 14,
            ...(Platform.OS === 'web' ? ({ transition: 'width 220ms cubic-bezier(0.22, 1, 0.36, 1)' } as any) : {}),
          }}
        >
          {/* Header */}
          <View style={{ paddingHorizontal: 14, marginBottom: 22 }}>
            {sidebarOpen ? (
              <View>
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                  }}
                >
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 10,
                    }}
                  >
                    <FesteventLogo size={40} borderRadius={11} />
                    <View>
                      <Text
                        style={{
                          color: ui.colors.text,
                          fontSize: 15.5,
                          fontWeight: "700",
                          letterSpacing: -0.3,
                        }}
                        numberOfLines={1}
                      >
                        {context?.team_name || "Team Portal"}
                      </Text>
                      <Text
                        style={{
                          color: ui.colors.textMuted,
                          fontSize: 11,
                          marginTop: 1,
                        }}
                      >
                        Team workspace · JAMEE Labs
                      </Text>
                    </View>
                  </View>
                  <TouchableOpacity
                    onPress={() => setSidebarOpen(false)}
                    accessibilityRole="button"
                    accessibilityLabel="Collapse sidebar"
                    hitSlop={8}
                    {...(Platform.OS === 'web' ? ({ dataSet: { tourTitle: 'Collapse Sidebar', tourDesc: 'Shrinks the team portal rail to icons for wider board space.', tourCategory: 'Layout' } } as any) : {})}
                    style={{ width: 30, height: 30, borderRadius: 9, borderWidth: 1, borderColor: ui.colors.border, backgroundColor: ui.colors.surface, alignItems: 'center', justifyContent: 'center' }}
                  >
                    <PanelLeftClose size={15} color={ui.colors.textMuted} />
                  </TouchableOpacity>
                </View>
              </View>
            ) : (
              <TouchableOpacity
                onPress={() => setSidebarOpen(true)}
                accessibilityRole="button"
                accessibilityLabel="Expand sidebar"
                hitSlop={8}
                {...(Platform.OS === 'web' ? ({ dataSet: { tourTitle: 'Expand Sidebar', tourDesc: 'Reveals full tool labels in the Team Portal navigation sidebar.', tourCategory: 'Layout' } } as any) : {})}
                style={{ alignItems: "center" }}
              >
                <FesteventLogo size={34} borderRadius={10} />
                <PanelLeftOpen
                  size={15}
                  color={ui.colors.textMuted}
                  style={{ marginTop: 10 }}
                />
              </TouchableOpacity>
            )}
          </View>

          {/* Nav items */}
          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 10, paddingBottom: 20 }} showsVerticalScrollIndicator={false}>
            {sidebarOpen && <Text style={{ color: ui.colors.textMuted, fontSize: 10.5, fontWeight: '600', letterSpacing: 0.7, paddingHorizontal: 10, marginBottom: 8 }}>WORKSPACE</Text>}
            {visibleNavItems.map((item) => {
              const active = item.match(pathname);
              const Icon = item.icon;
              const tour = resolveToolTour(item.label);
              return (
                <TouchableOpacity
                  key={item.path}
                  accessibilityRole="button"
                  accessibilityLabel={item.label}
                  accessibilityState={{ selected: active }}
                  onPress={() => navigate(item.path)}
                  {...(Platform.OS === 'web'
                    ? ({
                        dataSet: {
                          tourTitle: tour.title,
                          tourDesc: tour.description,
                          tourCategory: tour.category || 'Team Portal',
                        },
                      } as any)
                    : {})}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    minHeight: 38,
                    paddingVertical: 7,
                    paddingHorizontal: sidebarOpen ? 12 : 0,
                    justifyContent: sidebarOpen ? "flex-start" : "center",
                    backgroundColor: active ? ui.colors.primarySoft : "transparent",
                    marginHorizontal: sidebarOpen ? 0 : 4,
                    borderRadius: 10,
                    marginBottom: 2,
                  }}
                >
                  <Icon
                    size={17}
                    color={active ? ui.colors.primary : ui.colors.textMuted}
                    strokeWidth={active ? 2.2 : 1.85}
                  />
                  {sidebarOpen && (
                    <Text
                      style={{
                        marginLeft: 10,
                        color: active ? ui.colors.primary : ui.colors.text,
                        fontSize: 13,
                        fontWeight: active ? "600" : "500",
                      }}
                    >
                      {item.label}
                    </Text>
                  )}
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {/* Logout */}
          <TouchableOpacity
            onPress={handleLogout}
            accessibilityRole="button"
            accessibilityLabel="Sign out"
            {...(Platform.OS === 'web'
              ? ({
                  dataSet: {
                    tourTitle: 'Sign Out Safely',
                    tourDesc: 'Ends your Team Leader session and returns to the Team login screen.',
                    tourCategory: 'Account',
                  },
                } as any)
              : {})}
            style={{
              flexDirection: "row",
              alignItems: "center",
              paddingVertical: 10,
              paddingHorizontal: sidebarOpen ? 14 : 0,
              justifyContent: sidebarOpen ? "flex-start" : "center",
              marginHorizontal: sidebarOpen ? 12 : 10,
              borderRadius: 12,
              marginTop: 8,
              minHeight: 44,
              backgroundColor: ui.colors.surfaceMuted,
            }}
          >
            <LogOut size={17} color={ui.colors.textMuted} />
            {sidebarOpen && (
              <Text
                style={{
                  marginLeft: 10,
                  color: ui.colors.text,
                  fontSize: 13,
                  fontWeight: '500',
                }}
              >
                Sign out
              </Text>
            )}
          </TouchableOpacity>
        </View>

        {/* Main content */}
        <View style={{ flex: 1, minWidth: 0, backgroundColor: ui.colors.background }}>
          {/* Sticky Frosted Glass Top Bar */}
          <View
            style={{
              minHeight: 72,
              ...glassSurface,
              backgroundColor: ui.colors.surfaceGlass,
              borderBottomWidth: 1,
              borderBottomColor: ui.colors.border,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              paddingHorizontal: width < 900 ? 16 : 28,
              zIndex: 15,
              ...(Platform.OS === 'web' ? ({ position: 'sticky', top: 0 } as any) : {}),
            }}
          >
            <View>
              <Text style={{ fontSize: 10.5, fontWeight: '600', letterSpacing: 0.8, textTransform: 'uppercase', color: ui.colors.primary }}>
                {context?.team_name || 'Team workspace'}
              </Text>
              <Text style={{ fontSize: 22, lineHeight: 28, fontWeight: '700', letterSpacing: -0.5, color: ui.colors.text }}>
                {visibleNavItems.find((item) => item.match(pathname))?.label || 'Team Portal'}
              </Text>
            </View>
            <View
              style={{ flexDirection: "row", alignItems: "center", gap: 10 }}
            >
              <TouchableOpacity
                onPress={() => setManualOpen(true)}
                accessibilityRole="button"
                accessibilityLabel="How To User Manual"
                {...(Platform.OS === 'web'
                  ? ({
                      dataSet: {
                        tourTitle: 'How To Manual & Videos',
                        tourDesc: 'Open the English & Malayalam user guide and video tutorials for Team Leaders.',
                        tourCategory: 'Guide',
                      },
                    } as any)
                  : {})}
                style={{
                  ...iconGlassSurface,
                  height: 38,
                  paddingHorizontal: 12,
                  borderRadius: 19,
                  backgroundColor: ui.colors.surface,
                  borderWidth: 1,
                  borderColor: ui.colors.border,
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 6,
                }}
              >
                <BookOpen size={15} color={ui.colors.primary} />
                <Text style={{ fontSize: 12, fontWeight: "600", color: ui.colors.text }}>How To</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => toggleToolTourMode()}
                accessibilityRole="button"
                accessibilityLabel="Tool Flow Tour"
                accessibilityState={{ selected: tourActive }}
                {...(Platform.OS === 'web'
                  ? ({
                      dataSet: {
                        tourToggle: 'true',
                        tourTitle: 'Tool Flow Tour',
                        tourDesc: 'Launch a step-by-step spotlight walkthrough of the Team Leader workspace.',
                        tourCategory: 'Guide',
                        tourShortcut: '?',
                      },
                    } as any)
                  : {})}
                style={{ ...iconGlassSurface, width: 38, height: 38, borderRadius: 19, backgroundColor: tourActive ? ui.colors.primarySoft : ui.colors.surface, borderWidth: 1, borderColor: tourActive ? ui.colors.primary : ui.colors.border, alignItems: "center", justifyContent: "center" }}
              >
                <HelpCircle size={17} color={tourActive ? ui.colors.primary : ui.colors.textMuted} />
              </TouchableOpacity>
              <TouchableOpacity
                onPress={toggleMode}
                accessibilityRole="button"
                accessibilityLabel={themeActionLabel}
                {...(Platform.OS === 'web'
                  ? ({
                      dataSet: {
                        tourTitle: themeActionLabel,
                        tourDesc: 'Switches Team Leader workspace surfaces between light and dark appearance modes.',
                        tourCategory: 'Preferences',
                      },
                    } as any)
                  : {})}
                style={{ ...iconGlassSurface, width: 38, height: 38, borderRadius: 19, backgroundColor: ui.colors.surface, borderWidth: 1, borderColor: ui.colors.border, alignItems: "center", justifyContent: "center" }}
              >
                <ThemeIcon size={17} color={ui.colors.textMuted} />
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => navigate("/team/profile")}
                accessibilityRole="button"
                accessibilityLabel="Open team profile"
                {...(Platform.OS === 'web'
                  ? ({
                      dataSet: {
                        tourTitle: 'Team Profile & Password',
                        tourDesc: 'Inspect your unit summary, registered limits, and update your Team Leader password.',
                        tourCategory: 'Team Portal',
                      },
                    } as any)
                  : {})}
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: 12,
                  backgroundColor: ui.colors.primarySoft,
                  borderWidth: 1,
                  borderColor: ui.colors.border,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <FesteventLogo size={30} borderRadius={9} />
              </TouchableOpacity>
            </View>
          </View>

          {persistentShell ? (
            <PersistentTeamShellContext.Provider value={true}>
              <View style={{ flex: 1, minHeight: 0 }}>{children}</View>
            </PersistentTeamShellContext.Provider>
          ) : (
            <ScrollView
              style={{ flex: 1, backgroundColor: ui.colors.background }}
              contentContainerStyle={{ padding: width < 900 ? 14 : 20 }}
            >
              {children}
            </ScrollView>
          )}
        </View>
        <PwaUpdateNotice accentColor={ui.colors.primaryStrong} />
        <Modal visible={manualOpen} animationType="slide" onRequestClose={() => setManualOpen(false)}>
          <View style={{ flex: 1, backgroundColor: ui.colors.background }}>
            <HowToManualView
              portal="team"
              tenantId={context?.parent_tenant_id}
              onClose={() => setManualOpen(false)}
            />
          </View>
        </Modal>
      </View>
    );
  }

  // Mobile layout
  return (
    <View nativeID={portalRootId} style={{ flex: 1, backgroundColor: ui.colors.background }}>
      {!hideMobileHeader && (
        <View style={{ backgroundColor: 'transparent', paddingHorizontal: 16, paddingTop: Platform.OS === 'web' ? 'max(12px, env(safe-area-inset-top, 0px))' as any : 12, paddingBottom: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <TouchableOpacity onPress={() => navigate('/team/profile')} accessibilityRole="button" accessibilityLabel={`Open ${context?.team_name || 'team'} profile`}
            {...(Platform.OS === 'web' ? ({ dataSet: { tourTitle: 'Unit Profile & Settings', tourDesc: 'Open your team overview and credentials.', tourCategory: 'Team Portal' } } as any) : {})}
            style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: ui.colors.primaryStrong, alignItems: 'center', justifyContent: 'center' }}>
            <FesteventLogo size={40} borderRadius={20} />
          </TouchableOpacity>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <TouchableOpacity onPress={() => setManualOpen(true)} accessibilityRole="button" accessibilityLabel="How To User Manual"
              {...(Platform.OS === 'web' ? ({ dataSet: { tourTitle: 'How To Manual & Videos', tourDesc: 'Open the English & Malayalam user guide and video tutorials.', tourCategory: 'Guide' } } as any) : {})}
              style={{ ...iconGlassSurface, height: 42, paddingHorizontal: 12, borderRadius: 21, backgroundColor: ui.colors.surfaceGlass, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderWidth: 1, borderColor: ui.colors.border, shadowColor: ui.shadow.shadowColor, shadowOpacity: 0.06, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 1 }}>
              <BookOpen size={16} color={ui.colors.primary} />
              <Text style={{ fontSize: 12, fontWeight: '600', color: ui.colors.text }}>How To</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => toggleToolTourMode()} accessibilityRole="button" accessibilityLabel="Tool Flow Tour" accessibilityState={{ selected: tourActive }}
              {...(Platform.OS === 'web' ? ({ dataSet: { tourToggle: 'true', tourTitle: 'Tool Flow Tour', tourDesc: 'Launch a step-by-step spotlight walkthrough of the Team Leader workspace.', tourCategory: 'Guide', tourShortcut: '?' } } as any) : {})}
              style={{ ...iconGlassSurface, width: 42, height: 42, borderRadius: 21, backgroundColor: tourActive ? ui.colors.primarySoft : ui.colors.surfaceGlass, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: tourActive ? ui.colors.primary : ui.colors.border, shadowColor: ui.shadow.shadowColor, shadowOpacity: 0.06, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 1 }}>
              <HelpCircle size={18} color={tourActive ? ui.colors.primary : ui.colors.textMuted} />
            </TouchableOpacity>
            <TouchableOpacity onPress={toggleMode} accessibilityRole="button" accessibilityLabel={themeActionLabel}
              {...(Platform.OS === 'web' ? ({ dataSet: { tourTitle: themeActionLabel, tourDesc: 'Switches Team Leader workspace between light and dark modes.', tourCategory: 'Preferences' } } as any) : {})}
              style={{ ...iconGlassSurface, width: 42, height: 42, borderRadius: 21, backgroundColor: ui.colors.surfaceGlass, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: ui.colors.border, shadowColor: ui.shadow.shadowColor, shadowOpacity: 0.06, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 1 }}>
              <ThemeIcon size={18} color={ui.colors.textMuted} />
            </TouchableOpacity>
            <TouchableOpacity onPress={() => navigate('/team/announcements')} accessibilityRole="button" accessibilityLabel="Open announcements"
              {...(Platform.OS === 'web' ? ({ dataSet: { tourTitle: 'Open Announcements', tourDesc: 'Check stage notices and bulletins sent by organizers.', tourCategory: 'Comms' } } as any) : {})}
              style={{ ...iconGlassSurface, width: 42, height: 42, borderRadius: 21, backgroundColor: ui.colors.surfaceGlass, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: ui.colors.border, shadowColor: ui.shadow.shadowColor, shadowOpacity: 0.06, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 1 }}>
              <MessageSquare size={19} color={ui.colors.text} />
            </TouchableOpacity>
          </View>
        </View>
      )}
      {/* Mobile content has its own composition and room for the floating navigation. */}
      {persistentShell ? (
        <PersistentTeamShellContext.Provider value={true}>
          <View style={{ flex: 1, minHeight: 0 }}>{children}</View>
        </PersistentTeamShellContext.Provider>
      ) : (
        <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={!mobileEdgeToEdge} contentContainerStyle={{ paddingHorizontal: mobileEdgeToEdge ? 0 : 16, paddingTop: mobileEdgeToEdge ? 0 : 4, paddingBottom: 112 }}>
          {children}
        </ScrollView>
      )}

      {/* Mobile bottom nav */}
      <View
        style={{
          flexDirection: "row",
          ...glassSurface,
          backgroundColor: bottomNavBackground,
          position: 'absolute', bottom: Platform.OS === 'web' ? 'max(14px, env(safe-area-inset-bottom, 0px))' as any : Platform.OS === 'ios' ? 22 : 14, left: 12, right: 12,
          maxWidth: 540, alignSelf: 'center', marginHorizontal: 'auto',
          borderWidth: 1, borderColor: ui.colors.border, borderRadius: 999,
          paddingVertical: 7, paddingHorizontal: 7,
          ...ui.shadow,
        }}
      >
        {[
          ...visibleNavItems.slice(0, 4),
          {
            label: "More",
            shortLabel: "More",
            path: "/team/more",
            icon: Menu,
            match: () => moreOpen,
          },
        ].map((item) => {
          const active = item.match(pathname);
          const Icon = item.icon;
          return (
            <TouchableOpacity
              key={item.path}
              accessibilityRole="button" accessibilityLabel={item.label} accessibilityState={{ selected: active }}
              onPress={() =>
                item.path === "/team/more"
                  ? setMoreOpen(true)
                  : navigate(item.path)
              }
              style={{
                flex: active ? 1.7 : 1,
                flexDirection: 'row', gap: 5, borderRadius: 999,
                ...activeNavGlass,
                backgroundColor: active ? ui.colors.primaryStrong : 'transparent',
                borderWidth: active ? 1 : 0,
                borderColor: active ? 'rgba(255,255,255,0.28)' : 'transparent',
                alignItems: "center", justifyContent: "center", minHeight: 46,
              }}
            >
              <Icon
                size={20}
                color={active ? ui.colors.navSelectedText : ui.colors.textMuted}
              />
              {active ? <Text numberOfLines={1} style={{ fontSize: 10, color: ui.colors.navSelectedText, fontWeight: '700' }}>{item.shortLabel || item.label}</Text> : null}
            </TouchableOpacity>
          );
        })}
      </View>

      <Modal visible={moreOpen} transparent animationType="slide" onRequestClose={() => setMoreOpen(false)}>
        <View style={{ flex: 1, justifyContent: 'flex-end' }}>
          <Pressable accessibilityLabel="Close team menu" onPress={() => setMoreOpen(false)}
            style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: ui.colors.overlay }} />
          <View style={{ ...glassSurface, maxHeight: '88%', backgroundColor: ui.colors.surfaceGlass, borderTopLeftRadius: 24, borderTopRightRadius: 24, overflow: 'hidden' }}>
            <View style={{ width: 58, height: 6, borderRadius: 3, backgroundColor: ui.colors.borderStrong, alignSelf: 'center', marginTop: 14 }} />
            <View style={{ minHeight: 68, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: ui.colors.border }}>
              <View>
                <Text style={{ color: ui.colors.text, fontSize: 20, fontWeight: '700' }}>Team menu</Text>
                <Text style={{ color: ui.colors.textMuted, fontSize: 10 }}>Team Leader Portal</Text>
              </View>
              <TouchableOpacity accessibilityLabel="Close team menu" onPress={() => setMoreOpen(false)}
                style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: ui.colors.surfaceMuted, borderWidth: 1, borderColor: ui.colors.border, alignItems: 'center', justifyContent: 'center' }}>
                <X size={18} color={ui.colors.textMuted} />
              </TouchableOpacity>
            </View>
            <ScrollView contentContainerStyle={{ padding: 16, flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
              {visibleNavItems.slice(4).map((item) => {
                const Icon = item.icon;
                const active = item.match(pathname);
                return <TouchableOpacity key={item.path} onPress={() => navigate(item.path)}
                  style={{ width: '48%', minHeight: 112, borderRadius: 16, borderWidth: 1, borderColor: active ? ui.colors.borderStrong : ui.colors.border, backgroundColor: active ? ui.colors.navActive : ui.colors.surface, alignItems: 'center', justifyContent: 'center', padding: 12 }}>
                  <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: active ? ui.colors.surfaceStrong : ui.colors.surfaceMuted, alignItems: 'center', justifyContent: 'center', marginBottom: 9 }}>
                    <Icon size={20} color={active ? ui.colors.navActiveText : ui.colors.textMuted} />
                  </View>
                  <Text style={{ color: active ? ui.colors.navActiveText : ui.colors.textMuted, fontSize: 12, fontWeight: '700', textAlign: 'center' }}>{item.label}</Text>
                </TouchableOpacity>;
              })}
            </ScrollView>
            <TouchableOpacity onPress={handleLogout} style={{ minHeight: 76, borderTopWidth: 1, borderTopColor: ui.colors.border, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', gap: 11, backgroundColor: ui.colors.background }}>
              <LogOut size={18} color={ui.colors.danger} />
              <Text style={{ color: ui.colors.danger, fontSize: 13, fontWeight: '700' }}>Logout</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
      <PwaUpdateNotice accentColor={ui.colors.primaryStrong} bottomOffset={92} />
      <Modal visible={manualOpen} animationType="slide" onRequestClose={() => setManualOpen(false)}>
        <View style={{ flex: 1, backgroundColor: ui.colors.background }}>
          <HowToManualView
            portal="team"
            tenantId={context?.parent_tenant_id}
            onClose={() => setManualOpen(false)}
          />
        </View>
      </Modal>
    </View>
  );
}
