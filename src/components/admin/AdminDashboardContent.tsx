import { DEFAULT_CORE_APPEARANCE, resolveCoreColors } from '@/constants/coreTheme';
import { useCoreAppearance } from '@/core/contexts/CoreAppearanceContext';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { SsfDashboardSkeleton } from '@/components/ui/SsfSkeleton';
import { useRouter } from 'expo-router';
import Animated, { FadeInUp } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import {
  ArrowRight,
  Award,
  BadgePlus,
  BarChart3,
  Bell,
  BookOpen,
  Building2,
  Calculator,
  Calendar,
  CalendarDays,
  ChevronRight,
  ClipboardList,
  CreditCard,
  Eye,
  FileSpreadsheet,
  Gavel,
  Globe2,
  Image,
  Images,
  KeyRound,
  LayoutDashboard,
  ListChecks,
  ListFilter,
  ListMusic,
  LogOut,
  Medal,
  Megaphone,
  Mic,
  Palette,
  PanelsTopLeft,
  Plus,
  Printer,
  RefreshCw,
  Scale,
  Search,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Tag,
  Trophy,
  UserCheck,
  UserRoundCog,
  Users,
  X,
} from 'lucide-react-native';

import { useAdminDashboard } from '@/core/hooks/useAdminDashboard';
import { usePageAccess } from '@/core/hooks/usePageAccess';
import { useTenantFeatures } from '@/core/hooks/useTenantFeatures';
import { useAuthStore } from '@/core/store/authStore';
import { usePageManagementStore } from '@/core/store/pageManagementStore';
import { PageAccessControl } from '@/components/layout/PageAccessControl';
import { useNotificationsInbox } from '@/core/hooks/useNotificationsInbox';
import { FEATURE_FLAGS } from '@/core/config/features';
import {
  WorkOsGroup,
  WorkOsSlideOverDrawer,
  WorkOsStatusCell,
  type WorkOsStatusColor,
} from '@/components/ui/WorkOsBoard';
import { ConfirmActionModal } from '@/components/ui/ConfirmActionModal';
import {
  CANVA_HOME_CATEGORIES,
  filterAdminMenuTools,
  getCanvaQuickLaunchTools,
  getVisibleAdminMenuTools,
  groupAdminToolsByCategory,
  type AdminMenuIconKey,
  type AdminMenuTool,
  type CanvaHomeCategoryId,
} from '@/core/utils/adminMenuCatalog';
import { getToolsModeGridSpec } from '@/core/utils/responsiveWidget';

type DashboardIcon = React.ComponentType<{
  color?: string;
  size?: number;
  strokeWidth?: number;
}>;

const MENU_ICON_MAP: Record<AdminMenuIconKey, DashboardIcon> = {
  'layout-dashboard': LayoutDashboard,
  users: Users,
  'list-music': ListMusic,
  'list-checks': ListChecks,
  'calendar-days': CalendarDays,
  sparkles: Sparkles,
  'panels-top-left': PanelsTopLeft,
  'building-2': Building2,
  'file-spreadsheet': FileSpreadsheet,
  megaphone: Megaphone,
  'user-check': UserCheck,
  scale: Scale,
  'globe-2': Globe2,
  'user-round-cog': UserRoundCog,
  mic: Mic,
  eye: Eye,
  trophy: Trophy,
  'bar-chart-3': BarChart3,
  'sliders-horizontal': SlidersHorizontal,
  'clipboard-list': ClipboardList,
  medal: Medal,
  image: Image,
  images: Images,
  gavel: Gavel,
  'badge-plus': BadgePlus,
  settings: Settings,
  calendar: Calendar,
  tag: Tag,
  calculator: Calculator,
  palette: Palette,
  'key-round': KeyRound,
  printer: Printer,
  award: Award,
  'credit-card': CreditCard,
  'book-open': BookOpen,
};

type WorkflowRow = {
  id: string;
  label: string;
  group: 'core' | 'stage';
  owner: string;
  statusLabel: string;
  statusColor: WorkOsStatusColor;
  metricText: string;
  description: string;
  icon: DashboardIcon;
  visible: boolean;
  route: string;
};

type MetricCardProps = {
  label: string;
  value: string;
  delta: string;
  accentColor: string;
  icon: DashboardIcon;
  iconBg: string;
  iconColor: string;
  delay: number;
  onPress?: () => void;
};

type InsightView = 'overview' | 'categories' | 'organisations';
type HomeViewTab = 'tools' | 'boards' | 'insights';

function formatTime(value: number | string | Date = Date.now()) {
  return new Date(value).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function MetricCard({ label, value, delta, accentColor, icon: Icon, iconBg, iconColor, delay, onPress }: MetricCardProps) {
  const appearance = useCoreAppearance();
  const colors = appearance?.colors;
  const isDark = appearance?.isDark ?? false;
  const content = (
    <Animated.View
      entering={FadeInUp.duration(340).delay(delay).springify()}
      style={{
        backgroundColor: colors?.surface ?? '#FFFFFF',
        borderWidth: 1,
        borderColor: isDark ? 'rgba(255, 255, 255, 0.10)' : 'rgba(0, 0, 0, 0.07)',
        borderRadius: 16,
        flex: 1,
        width: '100%',
        minWidth: Platform.OS === 'web' ? 0 : 165,
        minHeight: 100,
        padding: 16,
        justifyContent: 'space-between',
        ...(Platform.OS === 'web'
          ? ({
              boxShadow: isDark
                ? '0 4px 18px rgba(0, 0, 0, 0.30)'
                : '0 2px 10px rgba(0, 0, 0, 0.04)',
              transition: 'transform 0.2s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.2s ease',
            } as any)
          : {}),
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, flex: 1, minWidth: 0 }}>
          <View style={{ width: 7, height: 7, borderRadius: 3.5, backgroundColor: accentColor }} />
          <Text numberOfLines={1} style={{ fontFamily: 'Outfit_600SemiBold', color: colors?.textMuted ?? '#6E6E73', fontSize: 12.5 }}>{label}</Text>
        </View>
        <View style={{ width: 32, height: 32, borderRadius: 10, backgroundColor: iconBg, alignItems: 'center', justifyContent: 'center' }}>
          <Icon color={iconColor} size={16} strokeWidth={2.1} />
        </View>
      </View>
      <View style={{ marginTop: 8 }}>
        <Text
          style={{
            fontFamily: 'Outfit_700Bold',
            color: colors?.text ?? '#1D1D1F',
            fontSize: 26,
            lineHeight: 30,
            letterSpacing: -0.7,
            ...(Platform.OS === 'web' ? ({ fontVariantNumeric: 'tabular-nums' } as any) : {}),
          }}
        >
          {value}
        </Text>
        <Text numberOfLines={1} style={{ fontFamily: 'Outfit_400Regular', color: colors?.textMuted ?? '#6E6E73', fontSize: 12, marginTop: 2 }}>
          {delta}
        </Text>
      </View>
    </Animated.View>
  );

  if (onPress) {
    return (
      <TouchableOpacity
        accessibilityRole="button"
        onPress={onPress}
        activeOpacity={0.86}
        style={{ flex: 1, width: '100%', minWidth: Platform.OS === 'web' ? 0 : 165 }}
      >
        {content}
      </TouchableOpacity>
    );
  }
  return content;
}

function SectionHeader({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  const colors = useCoreAppearance()?.colors;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
      <Text style={{ fontFamily: 'Outfit_600SemiBold', color: colors?.text ?? '#1D1D1F', fontSize: 16, letterSpacing: -0.2 }}>{title}</Text>
      {action && (
        <TouchableOpacity
          onPress={onAction}
          disabled={!onAction}
          style={{ height: 28, paddingHorizontal: 12, borderRadius: 999, backgroundColor: colors?.primarySoft ?? '#E8F2FF', flexDirection: 'row', alignItems: 'center', gap: 3 }}
        >
          <Text style={{ fontFamily: 'Outfit_600SemiBold', color: colors?.primaryText ?? '#007AFF', fontSize: 11.5 }}>{action}</Text>
          <ChevronRight color={colors?.primaryText ?? '#007AFF'} size={13} />
        </TouchableOpacity>
      )}
    </View>
  );
}

function EmptyAnalytics({ title }: { title: string }) {
  const appearance = useCoreAppearance();
  const colors = appearance?.colors;
  const isDark = appearance?.isDark ?? false;
  return (
    <View style={{ backgroundColor: colors?.surface ?? '#FFFFFF', borderWidth: 1, borderColor: isDark ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.06)', borderRadius: 16, flex: 1, minWidth: 0, width: '100%', minHeight: 230, padding: 18 }}>
      <SectionHeader title={title} />
      <View style={{ flex: 1, borderRadius: 12, borderWidth: 1, borderStyle: 'dashed', borderColor: colors?.borderStrong ?? '#D1D1D6', backgroundColor: colors?.background ?? '#F5F5F7', alignItems: 'center', justifyContent: 'center' }}>
        <BarChart3 color={colors?.textSubtle ?? '#86868B'} size={30} />
        <Text style={{ fontFamily: 'Outfit_500Medium', color: colors?.textMuted ?? '#6E6E73', fontSize: 12.5, marginTop: 8 }}>No metrics recorded yet</Text>
      </View>
    </View>
  );
}

function CanvaToolCard({
  tool,
  isDark,
  colors,
  onPress,
  cardWidth,
  compact,
}: {
  tool: AdminMenuTool;
  isDark: boolean;
  colors: ReturnType<typeof resolveCoreColors>;
  onPress: () => void;
  cardWidth: string;
  compact?: boolean;
}) {
  const Icon = MENU_ICON_MAP[tool.iconKey] ?? LayoutDashboard;
  return (
    <Pressable
      testID={`canva-tool-card-${tool.id}`}
      accessibilityRole="button"
      accessibilityLabel={`${tool.label} — ${tool.subtitle}`}
      onPress={onPress}
      style={({ hovered }: any) => ({
        width: (Platform.OS === 'web' ? '100%' : cardWidth) as any,
        minWidth: 0,
        minHeight: compact ? 102 : 114,
        borderRadius: 16,
        padding: compact ? 14 : 16,
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: hovered
          ? tool.accentColor
          : isDark
            ? 'rgba(255, 255, 255, 0.10)'
            : 'rgba(15, 23, 42, 0.08)',
        justifyContent: 'space-between',
        ...(Platform.OS === 'web'
          ? ({
              boxShadow: hovered
                ? isDark
                  ? '0 10px 26px rgba(0, 0, 0, 0.42)'
                  : '0 8px 24px rgba(15, 23, 42, 0.08)'
                : isDark
                  ? '0 2px 10px rgba(0, 0, 0, 0.25)'
                  : '0 1px 4px rgba(15, 23, 42, 0.04)',
              transform: hovered ? [{ translateY: -2 }] : undefined,
              transition: 'transform 180ms ease, box-shadow 180ms ease, border-color 180ms ease',
              cursor: 'pointer',
            } as any)
          : {}),
      })}
    >
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
        <View
          style={{
            width: 42,
            height: 42,
            borderRadius: 12,
            backgroundColor: isDark ? tool.darkBg : tool.softBg,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Icon size={20} color={tool.accentColor} strokeWidth={2.05} />
        </View>
        <ArrowRight size={15} color={colors.textSubtle} />
      </View>

      <View style={{ marginTop: 12 }}>
        <Text
          numberOfLines={1}
          style={{
            fontFamily: 'Outfit_600SemiBold',
            fontSize: 14.5,
            color: colors.text,
            letterSpacing: -0.2,
          }}
        >
          {tool.label}
        </Text>
        <Text
          numberOfLines={2}
          style={{
            fontFamily: 'Outfit_400Regular',
            fontSize: 12,
            lineHeight: 16.5,
            color: colors.textMuted,
            marginTop: 3,
          }}
        >
          {tool.subtitle}
        </Text>
      </View>
    </Pressable>
  );
}

export default function AdminDashboardContent() {
  const appearance = useCoreAppearance();
  const isDark = appearance?.isDark ?? false;
  const dashboardColors = appearance?.colors ?? resolveCoreColors(DEFAULT_CORE_APPEARANCE, false);
  const categoryChartColors = ['#007AFF', '#0C8B69', '#F2A723', '#E85A28', '#0B70B8', '#6E38B8', '#F3B5C2', '#30D158'];
  const { user, role, is_superadmin, tenant_id } = useAuthStore();
  const router = useRouter();
  const { useStats } = useAdminDashboard();
  const { data, isLoading, isRefetching, isError, dataUpdatedAt, refetch } = useStats();
  const { settings: tenantFeatures } = useTenantFeatures(tenant_id);
  const { notifications } = useNotificationsInbox();
  const { width } = useWindowDimensions();
  const isPhone = width < 640;
  const isWideDesktop = width >= 1280;
  const isDesktop = width >= 1024;
  const isTablet = width >= 768;
  const toolsGridSpec = getToolsModeGridSpec(width);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<CanvaHomeCategoryId>('all');
  const [homeView, setHomeView] = useState<HomeViewTab>('tools');
  const [insightView, setInsightView] = useState<InsightView>('overview');
  const [drawerItem, setDrawerItem] = useState<WorkflowRow | null>(null);
  const [logoutModalOpen, setLogoutModalOpen] = useState(false);
  const logout = useAuthStore((state) => state.logout);
  const [dashboardMode, setDashboardMode] = useState<'simple' | 'advanced'>(() => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      try {
        const saved = window.localStorage.getItem('admin-dashboard-mode-v1');
        if (saved === 'simple' || saved === 'advanced') return saved;
      } catch {
        // Ignore storage errors
      }
    }
    return 'advanced';
  });

  const handleDashboardModeChange = (mode: 'simple' | 'advanced') => {
    setDashboardMode(mode);
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      try {
        window.localStorage.setItem('admin-dashboard-mode-v1', mode);
      } catch {
        // Ignore storage errors
      }
    }
  };

  const syncRegistry = usePageManagementStore((state) => state.syncRegistry);
  const fetchPages = usePageManagementStore((state) => state.fetchPages);

  useEffect(() => {
    const initPageRegistry = async () => {
      await syncRegistry();
      await fetchPages();
    };
    initPageRegistry();
  }, [syncRegistry, fetchPages]);

  const { isVisible: pVisible } = usePageAccess('admin_participants');
  const { isVisible: sVisible } = usePageAccess('admin_schedule');
  const { isVisible: oVisible } = usePageAccess('admin_organisations');
  const { isVisible: setVisible } = usePageAccess('system_settings');
  const { isVisible: cVisible } = usePageAccess('admin_communication');
  const { isVisible: jVisible } = usePageAccess('admin_judges');
  const { isVisible: lVisible } = usePageAccess('admin_leaderboard');

  const visibleMenuTools = useMemo(
    () =>
      getVisibleAdminMenuTools({
        modules: tenantFeatures.modules,
        communicationEnabled: FEATURE_FLAGS.ENABLE_COMMUNICATION_CENTER,
      }),
    [tenantFeatures.modules],
  );

  const quickLaunchTools = useMemo(
    () => getCanvaQuickLaunchTools(visibleMenuTools),
    [visibleMenuTools],
  );

  const filteredMenuTools = useMemo(
    () =>
      filterAdminMenuTools(visibleMenuTools, {
        category: selectedCategory,
        query: searchQuery,
      }),
    [visibleMenuTools, selectedCategory, searchQuery],
  );

  const groupedMenuTools = useMemo(
    () => groupAdminToolsByCategory(filteredMenuTools),
    [filteredMenuTools],
  );

  const refreshing = isRefetching;
  const orgData = data ? { name: data.orgName, type: data.orgType } : null;
  const stats = data
    ? {
        participants: Number(data.participantsCount ?? 0),
        items: Number(data.itemsCount ?? 0),
      }
    : { participants: 0, items: 0 };

  const orgName = orgData?.name ?? 'Festevent Workspace';
  const updatedAt = dataUpdatedAt ? formatTime(dataUpdatedAt) : 'Not synced';
  const categoryTotal = data?.categoryGraph?.reduce((sum, item) => sum + item.count, 0) ?? 0;
  const unitTotal = data?.unitGraph?.reduce((sum, item) => sum + item.count, 0) ?? 0;
  const unreadNotificationCount = notifications.filter(
    (notification) => notification.status === 'sent' || notification.status === 'pending',
  ).length;
  const userName =
    user?.user_metadata?.full_name ||
    user?.email?.split('@')[0] ||
    'Admin';
  const roleLabel = is_superadmin
    ? 'Super Admin'
    : role
      ? role.charAt(0).toUpperCase() + role.slice(1)
      : 'Admin';

  const onRefresh = () => {
    if (!isRefetching) void refetch();
  };

  const toolCardWidth = isWideDesktop
    ? '23.8%'
    : isDesktop
      ? '31.9%'
      : isTablet
        ? '48.5%'
        : '100%';

  const workflows: WorkflowRow[] = [
    {
      id: 'participants',
      label: 'Participants Board',
      group: 'core',
      owner: 'Registration Ops',
      statusLabel: stats.participants > 0 ? 'Active' : 'Pending',
      statusColor: stats.participants > 0 ? 'green' : 'amber',
      metricText: `${stats.participants.toLocaleString()} registered`,
      description: 'Manage participant verification, chest numbers, categories, and bulk imports.',
      icon: Users,
      visible: pVisible,
      route: '/(admin)/participants',
    },
    {
      id: 'programs',
      label: 'Programs & Entries',
      group: 'core',
      owner: 'Program Desk',
      statusLabel: stats.items > 0 ? 'Ready' : 'Setup',
      statusColor: stats.items > 0 ? 'blue' : 'amber',
      metricText: `${stats.items.toLocaleString()} festival items`,
      description: 'Review individual & group entries, program completion, and substitution queue.',
      icon: Trophy,
      visible: pVisible,
      route: '/(admin)/participants/programs',
    },
    {
      id: 'competitions',
      label: 'Competitions & Activation',
      group: 'core',
      owner: 'Program Desk',
      statusLabel: stats.items > 0 ? 'Active' : 'Setup',
      statusColor: stats.items > 0 ? 'green' : 'amber',
      metricText: `${stats.items.toLocaleString()} added items`,
      description: 'Inspect all added competitions, enable official handbook events, or create custom competitions.',
      icon: ListChecks,
      visible: setVisible,
      route: '/(admin)/settings/items',
    },
    {
      id: 'teams',
      label: 'Teams & Organisations',
      group: 'core',
      owner: 'Unit Leads',
      statusLabel: 'Active',
      statusColor: 'green',
      metricText: `${data?.unitGraph?.length ?? 0} active units`,
      description: 'Provision unit accounts, manage team leader credentials, and inspect progress.',
      icon: Building2,
      visible: oVisible,
      route: '/(admin)/organisations',
    },
    {
      id: 'settings',
      label: 'Festival Settings & Rules',
      group: 'core',
      owner: userName,
      statusLabel: 'Configured',
      statusColor: 'sky',
      metricText: 'Calendar & Scoring',
      description: 'Configure festival calendar, grading points, scoring rules, and workspace appearance.',
      icon: Settings,
      visible: setVisible,
      route: '/(admin)/settings/calendar',
    },
    {
      id: 'schedules',
      label: 'Schedules & Venues',
      group: 'stage',
      owner: 'Stage Ops',
      statusLabel: (data?.activeSchedulesCount ?? 0) > 0 ? 'Live' : 'Scheduled',
      statusColor: (data?.activeSchedulesCount ?? 0) > 0 ? 'green' : 'blue',
      metricText: `${(data?.activeSchedulesCount ?? 0).toLocaleString()} active slots`,
      description: 'Coordinate venues, stage timelines, check-in, code letters, and live results.',
      icon: Calendar,
      visible: sVisible,
      route: '/(admin)/schedule',
    },
    {
      id: 'stage',
      label: 'Stage Management Portal',
      group: 'stage',
      owner: 'Floor Team',
      statusLabel: 'Live',
      statusColor: 'green',
      metricText: 'Real-time check-in',
      description: 'Run venue check-in, code-letter draws, and topic displays on stage.',
      icon: PanelsTopLeft,
      visible: sVisible,
      route: '/stage-management',
    },
    {
      id: 'judges',
      label: 'Judge Management & Portal',
      group: 'stage',
      owner: 'Adjudication',
      statusLabel: 'Ready',
      statusColor: 'purple',
      metricText: 'Tokens & Approvals',
      description: 'Assign judge panels, issue secure evaluation tokens, and review mark sheets.',
      icon: UserCheck,
      visible: jVisible,
      route: '/(admin)/judges',
    },
    {
      id: 'leaderboard',
      label: 'Leaderboard & Poster Studio',
      group: 'stage',
      owner: 'Media Desk',
      statusLabel: 'Published',
      statusColor: 'green',
      metricText: 'Standings & Media',
      description: 'Publish unit standings, item results, and automated winner posters.',
      icon: Medal,
      visible: lVisible,
      route: '/(admin)/settings/leaderboard/unit-rankings',
    },
    {
      id: 'communication',
      label: 'Communication Center',
      group: 'stage',
      owner: 'Broadcast',
      statusLabel: 'Ready',
      statusColor: 'sky',
      metricText: `${unreadNotificationCount} alerts`,
      description: 'Send push announcements and real-time updates to teams and candidates.',
      icon: Megaphone,
      visible: cVisible && FEATURE_FLAGS.ENABLE_COMMUNICATION_CENTER,
      route: '/(admin)/communication',
    },
  ];

  const visibleWorkflows = workflows.filter((w) => {
    if (!w.visible) return false;
    if (!searchQuery.trim()) return true;
    const q = searchQuery.trim().toLowerCase();
    return (
      w.label.toLowerCase().includes(q) ||
      w.owner.toLowerCase().includes(q) ||
      w.description.toLowerCase().includes(q)
    );
  });

  const coreGroupRows = visibleWorkflows.filter((w) => w.group === 'core');
  const stageGroupRows = visibleWorkflows.filter((w) => w.group === 'stage');

  const countSegments = (rows: WorkflowRow[]) => [
    { label: 'Active / Live', count: rows.filter((r) => r.statusColor === 'green').length, color: '#0C8B69' },
    { label: 'Scheduled / Ready', count: rows.filter((r) => r.statusColor === 'blue' || r.statusColor === 'sky' || r.statusColor === 'purple').length, color: '#007AFF' },
    { label: 'Setup / Pending', count: rows.filter((r) => r.statusColor === 'amber').length, color: '#F2A723' },
  ];

  if (isLoading && !refreshing) {
    return <SsfDashboardSkeleton />;
  }

  if (!data && isError) {
    return (
      <PageAccessControl pageKey="admin_dashboard">
        <View style={{ padding: 24, alignItems: 'center', justifyContent: 'center', flex: 1, backgroundColor: dashboardColors.background }}>
          <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 17, color: dashboardColors.text }}>Dashboard unavailable</Text>
          <TouchableOpacity
            accessibilityRole="button"
            onPress={onRefresh}
            style={{ marginTop: 14, paddingHorizontal: 18, paddingVertical: 10, borderRadius: 999, backgroundColor: dashboardColors.primary }}
          >
            <Text style={{ color: '#FFFFFF', fontFamily: 'Outfit_600SemiBold', fontSize: 13 }}>Retry dashboard</Text>
          </TouchableOpacity>
        </View>
      </PageAccessControl>
    );
  }

  return (
    <PageAccessControl pageKey="admin_dashboard">
      <View style={{ flex: 1, backgroundColor: dashboardColors.background }}>
        <ScrollView
          style={{ flex: 1, backgroundColor: dashboardColors.background }}
          contentContainerStyle={{ paddingBottom: 48 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={dashboardColors.primary} />}
        >
          <View
            style={{
              paddingHorizontal: toolsGridSpec.containerPaddingX,
              paddingTop: isDesktop ? 22 : isPhone ? 12 : 16,
              maxWidth: toolsGridSpec.containerMaxWidth,
              width: '100%',
              alignSelf: 'center',
            }}
          >
            {/* Top Workspace Header Row */}
            <View
              style={{
                flexDirection: isTablet ? 'row' : 'column',
                alignItems: isTablet ? 'center' : 'stretch',
                justifyContent: 'space-between',
                gap: 12,
                marginBottom: isPhone ? 14 : 18,
              }}
            >
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text
                  numberOfLines={1}
                  style={{
                    fontFamily: 'Outfit_700Bold',
                    fontSize: 20,
                    color: dashboardColors.text,
                    letterSpacing: -0.4,
                  }}
                >
                  {orgName}
                </Text>
                <Text
                  numberOfLines={1}
                  style={{
                    fontFamily: 'Outfit_400Regular',
                    fontSize: 12.5,
                    color: dashboardColors.textMuted,
                    marginTop: 2,
                  }}
                >
                  Welcome back, {userName} ({roleLabel}) · {isError ? 'Sync issue' : `Updated ${updatedAt}`}
                </Text>
              </View>

              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <View
                  accessibilityRole="tablist"
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    backgroundColor: isDark ? 'rgba(118,118,128,0.24)' : 'rgba(118,118,128,0.12)',
                    borderRadius: 999,
                    padding: 3,
                    gap: 2,
                  }}
                >
                  {(['simple', 'advanced'] as const).map((mode) => {
                    const active = dashboardMode === mode;
                    return (
                      <TouchableOpacity
                        key={mode}
                        testID={`dashboard-mode-${mode}`}
                        accessibilityRole="tab"
                        accessibilityState={{ selected: active }}
                        onPress={() => handleDashboardModeChange(mode)}
                        style={{
                          height: 30,
                          paddingHorizontal: 11,
                          borderRadius: 999,
                          backgroundColor: active ? (isDark ? '#3A3A3C' : '#FFFFFF') : 'transparent',
                          alignItems: 'center',
                          justifyContent: 'center',
                          ...(active && Platform.OS === 'web'
                            ? ({ boxShadow: '0 1px 4px rgba(0,0,0,0.12)' } as any)
                            : {}),
                        }}
                      >
                        <Text
                          style={{
                            fontFamily: active ? 'Outfit_600SemiBold' : 'Outfit_500Medium',
                            fontSize: 12,
                            color: active ? dashboardColors.text : dashboardColors.textMuted,
                          }}
                        >
                          {mode === 'simple' ? 'Simple' : 'Advanced'}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <TouchableOpacity
                  testID="dashboard-notifications-btn"
                  accessibilityRole="button"
                  accessibilityLabel={`${unreadNotificationCount} unread notifications`}
                  onPress={() => router.push('/notifications' as any)}
                  style={{
                    height: 36,
                    paddingHorizontal: 11,
                    borderRadius: 999,
                    borderWidth: 1,
                    borderColor: isDark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.08)',
                    backgroundColor: dashboardColors.surface,
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 6,
                  }}
                >
                  <Bell size={15} color={dashboardColors.text} />
                  {unreadNotificationCount > 0 && (
                    <View style={{ minWidth: 18, height: 18, borderRadius: 9, backgroundColor: '#E85A28', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 }}>
                      <Text style={{ color: '#FFFFFF', fontSize: 10, fontFamily: 'Outfit_700Bold' }}>
                        {unreadNotificationCount > 99 ? '99+' : unreadNotificationCount}
                      </Text>
                    </View>
                  )}
                </TouchableOpacity>

                <TouchableOpacity
                  testID="dashboard-refresh-btn"
                  accessibilityRole="button"
                  accessibilityLabel="Refresh dashboard"
                  disabled={isRefetching}
                  onPress={onRefresh}
                  style={{
                    height: 36,
                    paddingHorizontal: 13,
                    borderRadius: 999,
                    borderWidth: 1,
                    borderColor: isDark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.08)',
                    backgroundColor: dashboardColors.surface,
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 6,
                    opacity: isRefetching ? 0.65 : 1,
                  }}
                >
                  {isRefetching ? <ActivityIndicator size="small" color={dashboardColors.primary} /> : <RefreshCw size={14} color={dashboardColors.primary} />}
                  <Text style={{ color: dashboardColors.text, fontFamily: 'Outfit_600SemiBold', fontSize: 12.5 }}>
                    {isRefetching ? 'Syncing…' : 'Sync'}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  testID="dashboard-new-participant-btn"
                  accessibilityRole="button"
                  onPress={() => router.push('/(admin)/participants/add' as any)}
                  style={{
                    height: 36,
                    paddingHorizontal: 14,
                    borderRadius: 999,
                    backgroundColor: dashboardColors.primary,
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 6,
                  }}
                >
                  <Plus size={15} color="#FFFFFF" strokeWidth={2.4} />
                  <Text style={{ color: '#FFFFFF', fontFamily: 'Outfit_600SemiBold', fontSize: 12.5 }}>
                    New Participant
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  testID="dashboard-logout-btn"
                  accessibilityRole="button"
                  accessibilityLabel="Sign out"
                  onPress={() => setLogoutModalOpen(true)}
                  style={{
                    height: 36,
                    paddingHorizontal: 12,
                    borderRadius: 999,
                    borderWidth: 1,
                    borderColor: isDark ? 'rgba(248,113,113,0.35)' : '#FECACA',
                    backgroundColor: isDark ? 'rgba(220,38,38,0.16)' : '#FEF2F2',
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 6,
                  }}
                >
                  <LogOut size={14} color={isDark ? '#FCA5A5' : '#DC2626'} />
                  <Text style={{ color: isDark ? '#FCA5A5' : '#DC2626', fontFamily: 'Outfit_600SemiBold', fontSize: 12.5 }}>
                    Logout
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Canva-Style Hero Workspace Banner: Headline + Centered Search + Quick-Launch Icon Row */}
            <View
              testID="canva-home-hero"
              style={{
                borderRadius: isPhone ? 18 : 24,
                paddingHorizontal: toolsGridSpec.heroPaddingX,
                paddingTop: toolsGridSpec.heroPaddingY,
                paddingBottom: Math.max(16, toolsGridSpec.heroPaddingY - 2),
                marginBottom: isPhone ? 16 : 22,
                borderWidth: 1,
                borderColor: isDark ? 'rgba(255, 255, 255, 0.10)' : '#E2E6F3',
                backgroundColor: isDark ? '#182234' : '#EEF2FF',
                ...(Platform.OS === 'web'
                  ? ({
                      backgroundImage: isDark
                        ? 'linear-gradient(135deg, #162238 0%, #231A3A 52%, #132A29 100%)'
                        : 'linear-gradient(135deg, #EEF2FF 0%, #F5F3FF 52%, #ECFDF5 100%)',
                      boxShadow: isDark
                        ? '0 10px 30px rgba(0, 0, 0, 0.30)'
                        : '0 6px 24px rgba(79, 70, 229, 0.06)',
                    } as any)
                  : {}),
              }}
            >
              <Text
                style={{
                  textAlign: 'center',
                  fontFamily: 'Outfit_700Bold',
                  fontSize: isPhone ? 21 : isDesktop ? 30 : 25,
                  lineHeight: isPhone ? 27 : isDesktop ? 36 : 31,
                  letterSpacing: -0.6,
                  color: dashboardColors.text,
                }}
              >
                What will you manage today?
              </Text>
              <Text
                style={{
                  textAlign: 'center',
                  fontFamily: 'Outfit_400Regular',
                  fontSize: isPhone ? 12.5 : 13.5,
                  color: dashboardColors.textMuted,
                  marginTop: 6,
                }}
              >
                Launch any festival tool, board, or printout right from your home workspace.
              </Text>

              {/* Centered Canva-Style Search Bar */}
              <View
                style={{
                  maxWidth: 680,
                  width: '100%',
                  alignSelf: 'center',
                  marginTop: isPhone ? 14 : 18,
                  height: isPhone ? 44 : 48,
                  borderRadius: 14,
                  backgroundColor: dashboardColors.surface,
                  borderWidth: 1,
                  borderColor: isDark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(15, 23, 42, 0.10)',
                  flexDirection: 'row',
                  alignItems: 'center',
                  paddingHorizontal: 14,
                  gap: 10,
                  ...(Platform.OS === 'web'
                    ? ({ boxShadow: isDark ? '0 6px 20px rgba(0,0,0,0.35)' : '0 4px 16px rgba(15,23,42,0.06)' } as any)
                    : {}),
                }}
              >
                <Search size={18} color={dashboardColors.textMuted} />
                <TextInput
                  testID="canva-home-search"
                  value={searchQuery}
                  onChangeText={setSearchQuery}
                  placeholder={
                    isPhone
                      ? 'Search tools, competitions, schedules...'
                      : 'Search tools: competitions, participants, schedules, posters, certificates...'
                  }
                  placeholderTextColor={dashboardColors.textSubtle}
                  style={{
                    flex: 1,
                    minWidth: 0,
                    fontFamily: 'Outfit_400Regular',
                    fontSize: isPhone ? 13.5 : 14,
                    color: dashboardColors.text,
                    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : {}),
                  }}
                />
                {searchQuery.trim().length > 0 && (
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel="Clear search"
                    onPress={() => setSearchQuery('')}
                    style={{
                      width: 26,
                      height: 26,
                      borderRadius: 13,
                      backgroundColor: dashboardColors.surfaceMuted,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <X size={14} color={dashboardColors.textMuted} />
                  </TouchableOpacity>
                )}
              </View>

              {/* Canva-Style Quick-Launch Icon Row */}
              {toolsGridSpec.useWrappedQuickLaunch ? (
                <View
                  style={{
                    marginTop: 22,
                    flexDirection: 'row',
                    flexWrap: 'wrap',
                    justifyContent: 'center',
                    gap: 8,
                  }}
                >
                  {quickLaunchTools.map((tool) => {
                    const Icon = MENU_ICON_MAP[tool.iconKey] ?? LayoutDashboard;
                    return (
                      <Pressable
                        key={tool.id}
                        testID={`canva-quick-${tool.id}`}
                        accessibilityRole="button"
                        accessibilityLabel={`Open ${tool.label}`}
                        onPress={() => router.push(tool.path as any)}
                        style={({ hovered }: any) => ({
                          width: toolsGridSpec.quickTileWidth,
                          alignItems: 'center',
                          ...(Platform.OS === 'web'
                            ? ({
                                transform: hovered ? [{ translateY: -3 }] : undefined,
                                transition: 'transform 160ms ease',
                                cursor: 'pointer',
                              } as any)
                            : {}),
                        })}
                      >
                        <View
                          style={{
                            width: toolsGridSpec.quickIconSize,
                            height: toolsGridSpec.quickIconSize,
                            borderRadius: 15,
                            backgroundColor: isDark ? tool.darkBg : '#FFFFFF',
                            borderWidth: 1,
                            borderColor: isDark ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.06)',
                            alignItems: 'center',
                            justifyContent: 'center',
                            ...(Platform.OS === 'web'
                              ? ({
                                  boxShadow: isDark
                                    ? '0 4px 12px rgba(0,0,0,0.32)'
                                    : '0 4px 12px rgba(15,23,42,0.06)',
                                } as any)
                              : {}),
                          }}
                        >
                          <Icon size={21} color={tool.accentColor} strokeWidth={2.05} />
                        </View>
                        <Text
                          numberOfLines={1}
                          style={{
                            marginTop: 6,
                            fontFamily: 'Outfit_500Medium',
                            fontSize: 11.5,
                            color: dashboardColors.text,
                            textAlign: 'center',
                          }}
                        >
                          {tool.shortLabel}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              ) : (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  style={{ marginTop: 18 }}
                  contentContainerStyle={{
                    gap: 10,
                    paddingHorizontal: 2,
                    paddingVertical: 2,
                  }}
                >
                  {quickLaunchTools.map((tool) => {
                    const Icon = MENU_ICON_MAP[tool.iconKey] ?? LayoutDashboard;
                    return (
                      <Pressable
                        key={tool.id}
                        testID={`canva-quick-${tool.id}`}
                        accessibilityRole="button"
                        accessibilityLabel={`Open ${tool.label}`}
                        onPress={() => router.push(tool.path as any)}
                        style={{ width: toolsGridSpec.quickTileWidth, alignItems: 'center' }}
                      >
                        <View
                          style={{
                            width: toolsGridSpec.quickIconSize,
                            height: toolsGridSpec.quickIconSize,
                            borderRadius: 14,
                            backgroundColor: isDark ? tool.darkBg : '#FFFFFF',
                            borderWidth: 1,
                            borderColor: isDark ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.06)',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          <Icon size={20} color={tool.accentColor} strokeWidth={2.05} />
                        </View>
                        <Text
                          numberOfLines={1}
                          style={{
                            marginTop: 6,
                            fontFamily: 'Outfit_500Medium',
                            fontSize: 11,
                            color: dashboardColors.text,
                            textAlign: 'center',
                          }}
                        >
                          {tool.shortLabel}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              )}
            </View>

            {/* Bright Studio Publishing Pipeline Strip */}
            <View
              testID="canva-publishing-pipeline"
              style={{
                backgroundColor: dashboardColors.surface,
                borderWidth: 1,
                borderColor: isDark ? 'rgba(255,255,255,0.10)' : '#E6E9F0',
                borderRadius: 18,
                padding: isPhone ? 14 : 18,
                marginBottom: isPhone ? 16 : 20,
                gap: 12,
              }}
            >
              <View style={{ flexDirection: isPhone ? 'column' : 'row', alignItems: isPhone ? 'flex-start' : 'center', justifyContent: 'space-between', gap: 10 }}>
                <View>
                  <Text style={{ fontFamily: 'Outfit_700Bold', fontSize: 15, color: dashboardColors.text }}>
                    Festival Result &amp; Publishing Flow
                  </Text>
                  <Text style={{ fontFamily: 'Outfit_400Regular', fontSize: 12.5, color: dashboardColors.textMuted, marginTop: 2 }}>
                    Follow these 4 studio steps from judge scoring to the live public page.
                  </Text>
                </View>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  <TouchableOpacity
                    accessibilityRole="button"
                    onPress={() => router.push('/(admin)/settings/leaderboard/poster-studio' as any)}
                    style={{
                      height: 36,
                      paddingHorizontal: 13,
                      borderRadius: 10,
                      borderWidth: 1,
                      borderColor: '#C7D2FE',
                      backgroundColor: '#EEF2FF',
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 6,
                    }}
                  >
                    <Image size={14} color="#4F46E5" />
                    <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 12.5, color: '#4F46E5' }}>
                      Poster Studio
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    testID="home-open-public-page-btn"
                    accessibilityRole="button"
                    onPress={() =>
                      router.push({
                        pathname: '/(public)/leaderboard',
                        params: { tenant_id: tenantId ?? '' },
                      } as any)
                    }
                    style={{
                      height: 36,
                      paddingHorizontal: 14,
                      borderRadius: 10,
                      backgroundColor: '#4F46E5',
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 6,
                    }}
                  >
                    <Globe2 size={14} color="#FFFFFF" />
                    <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 12.5, color: '#FFFFFF' }}>
                      Open Live Public Page
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>

              <View
                style={
                  Platform.OS === 'web'
                    ? ({
                        display: 'grid',
                        gridTemplateColumns: isPhone ? '1fr' : 'repeat(4, minmax(0, 1fr))',
                        gap: 10,
                      } as any)
                    : { flexDirection: 'row', flexWrap: 'wrap', gap: 10 }
                }
              >
                {[
                  {
                    step: '1',
                    title: 'Schedule & Judges',
                    desc: `${stats.schedules} scheduled events`,
                    accent: '#4F46E5',
                    softBg: '#EEF2FF',
                    route: '/(admin)/schedule',
                  },
                  {
                    step: '2',
                    title: 'Confirm Judge Marks',
                    desc: 'Open Results on any event',
                    accent: '#7C3AED',
                    softBg: '#F5F3FF',
                    route: '/(admin)/schedule',
                  },
                  {
                    step: '3',
                    title: 'Tally & Publish Area',
                    desc: 'Preview points & go live',
                    accent: '#059669',
                    softBg: '#ECFDF5',
                    route: '/(admin)/settings/leaderboard/result-tally',
                  },
                  {
                    step: '4',
                    title: 'Live Public Standings',
                    desc: 'Check published rankings',
                    accent: '#0EA5E9',
                    softBg: '#F0F9FF',
                    route: '/(admin)/settings/leaderboard/controls',
                  },
                ].map((item) => (
                  <TouchableOpacity
                    key={item.step}
                    accessibilityRole="button"
                    onPress={() => router.push(item.route as any)}
                    style={{
                      backgroundColor: isDark ? 'rgba(255,255,255,0.03)' : '#F8FAFC',
                      borderWidth: 1,
                      borderColor: isDark ? 'rgba(255,255,255,0.08)' : '#E6E9F0',
                      borderRadius: 13,
                      padding: 12,
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 10,
                    }}
                  >
                    <View
                      style={{
                        width: 28,
                        height: 28,
                        borderRadius: 9,
                        backgroundColor: item.softBg,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Text style={{ fontFamily: 'Outfit_700Bold', fontSize: 12.5, color: item.accent }}>
                        {item.step}
                      </Text>
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text numberOfLines={1} style={{ fontFamily: 'Outfit_700Bold', fontSize: 13, color: dashboardColors.text }}>
                        {item.title}
                      </Text>
                      <Text numberOfLines={1} style={{ fontFamily: 'Outfit_400Regular', fontSize: 11.5, color: dashboardColors.textMuted }}>
                        {item.desc}
                      </Text>
                    </View>
                    <ArrowRight size={14} color={item.accent} />
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            {/* Live KPI Pulse Strip */}
            <View
              style={
                Platform.OS === 'web'
                  ? ({
                      display: 'grid',
                      gridTemplateColumns: isPhone ? '1fr' : 'repeat(auto-fit, minmax(220px, 1fr))',
                      gap: toolsGridSpec.gap,
                      marginBottom: isPhone ? 18 : 22,
                    } as any)
                  : { flexDirection: 'row', flexWrap: 'wrap', gap: toolsGridSpec.gap, marginBottom: isPhone ? 18 : 22 }
              }
            >
              <MetricCard
                label="Total Participants"
                value={stats.participants.toLocaleString()}
                delta="Registered across units"
                accentColor="#007AFF"
                icon={Users}
                iconBg={isDark ? 'rgba(10, 132, 255, 0.16)' : '#E8F2FF'}
                iconColor={isDark ? '#64B5FF' : '#007AFF'}
                delay={40}
                onPress={() => router.push('/(admin)/participants' as any)}
              />
              <MetricCard
                label="Added Competitions"
                value={stats.items.toLocaleString()}
                delta="Active festival items"
                accentColor="#0F766E"
                icon={ListChecks}
                iconBg={isDark ? 'rgba(20, 184, 166, 0.16)' : '#E6F7F5'}
                iconColor={isDark ? '#2DD4BF' : '#0F766E'}
                delay={90}
                onPress={() => router.push('/(admin)/settings/items' as any)}
              />
              <MetricCard
                label="Active Schedules"
                value={(data?.activeSchedulesCount ?? 0).toLocaleString()}
                delta="Scheduled or live on stage"
                accentColor="#E85A28"
                icon={Calendar}
                iconBg={isDark ? 'rgba(232, 90, 40, 0.18)' : '#FDEEE8'}
                iconColor={isDark ? '#FB923C' : '#E85A28'}
                delay={140}
                onPress={() => router.push('/(admin)/schedule' as any)}
              />
            </View>

            {/* Primary View Switcher: Tools Home vs Boards vs Insights */}
            <View
              style={{
                flexDirection: isTablet ? 'row' : 'column',
                alignItems: isTablet ? 'center' : 'stretch',
                justifyContent: 'space-between',
                gap: 12,
                marginBottom: 18,
              }}
            >
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={{ flexGrow: 0, maxWidth: '100%' }}
                contentContainerStyle={{ alignItems: 'center' }}
              >
                <View
                  accessibilityRole="tablist"
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    backgroundColor: isDark ? 'rgba(118,118,128,0.22)' : 'rgba(118,118,128,0.11)',
                    borderRadius: 12,
                    padding: 3,
                    gap: 2,
                  }}
                >
                  {([
                    { id: 'tools', label: 'All Menu Tools' },
                    { id: 'boards', label: 'Operations Boards' },
                    { id: 'insights', label: 'Insights' },
                  ] as const).map((tab) => {
                    const active = homeView === tab.id;
                    return (
                      <TouchableOpacity
                        key={tab.id}
                        testID={`home-view-tab-${tab.id}`}
                        accessibilityRole="tab"
                        accessibilityState={{ selected: active }}
                        onPress={() => setHomeView(tab.id)}
                        style={{
                          height: isPhone ? 36 : 32,
                          paddingHorizontal: isPhone ? 12 : 14,
                          borderRadius: 9,
                          backgroundColor: active ? (isDark ? '#3A3A3C' : '#FFFFFF') : 'transparent',
                          alignItems: 'center',
                          justifyContent: 'center',
                          ...(active && Platform.OS === 'web'
                            ? ({ boxShadow: '0 1px 4px rgba(0,0,0,0.12)' } as any)
                            : {}),
                        }}
                      >
                        <Text
                          style={{
                            fontFamily: active ? 'Outfit_600SemiBold' : 'Outfit_500Medium',
                            fontSize: 12.5,
                            color: active ? dashboardColors.text : dashboardColors.textMuted,
                          }}
                        >
                          {tab.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </ScrollView>

              {/* Category Filter Strip for Canva Tools Home */}
              {homeView === 'tools' && (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  style={{ maxWidth: '100%' }}
                  contentContainerStyle={{ gap: 6, paddingVertical: 2 }}
                >
                  {CANVA_HOME_CATEGORIES.map((category) => {
                    const active = selectedCategory === category.id;
                    return (
                      <TouchableOpacity
                        key={category.id}
                        testID={`canva-cat-${category.id}`}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                        onPress={() => setSelectedCategory(category.id)}
                        style={{
                          height: isPhone ? 36 : 34,
                          paddingHorizontal: isPhone ? 12 : 14,
                          borderRadius: 10,
                          borderWidth: 1,
                          borderColor: active
                            ? dashboardColors.primary
                            : isDark
                              ? 'rgba(255,255,255,0.12)'
                              : 'rgba(15,23,42,0.10)',
                          backgroundColor: active ? dashboardColors.primarySoft : dashboardColors.surface,
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <Text
                          style={{
                            fontFamily: active ? 'Outfit_600SemiBold' : 'Outfit_500Medium',
                            fontSize: 12.5,
                            color: active ? dashboardColors.primaryText : dashboardColors.textMuted,
                          }}
                        >
                          {category.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              )}
            </View>

            {/* VIEW 1: CANVA-STYLE MENU TOOLS CATALOG */}
            {homeView === 'tools' && (
              <View testID="canva-tools-grid-section">
                {filteredMenuTools.length === 0 ? (
                  <View
                    style={{
                      backgroundColor: dashboardColors.surface,
                      borderWidth: 1,
                      borderColor: isDark ? 'rgba(255,255,255,0.10)' : 'rgba(15,23,42,0.08)',
                      borderRadius: 18,
                      paddingVertical: 44,
                      paddingHorizontal: 20,
                      alignItems: 'center',
                      marginBottom: 24,
                    }}
                  >
                    <Search size={28} color={dashboardColors.textSubtle} />
                    <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 16, color: dashboardColors.text, marginTop: 12 }}>
                      No matching tools found
                    </Text>
                    <Text style={{ fontFamily: 'Outfit_400Regular', fontSize: 13, color: dashboardColors.textMuted, marginTop: 4 }}>
                      Try another keyword or reset the category filter to view all menu tools.
                    </Text>
                    <TouchableOpacity
                      accessibilityRole="button"
                      onPress={() => {
                        setSearchQuery('');
                        setSelectedCategory('all');
                      }}
                      style={{
                        marginTop: 16,
                        paddingHorizontal: 16,
                        paddingVertical: 9,
                        borderRadius: 10,
                        backgroundColor: dashboardColors.primary,
                      }}
                    >
                      <Text style={{ color: '#FFFFFF', fontFamily: 'Outfit_600SemiBold', fontSize: 12.5 }}>
                        Show All Tools
                      </Text>
                    </TouchableOpacity>
                  </View>
                ) : selectedCategory === 'all' && !searchQuery.trim() ? (
                  groupedMenuTools.map((group) => (
                    <View key={group.category} style={{ marginBottom: 26 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                        <Text
                          style={{
                            fontFamily: 'Outfit_700Bold',
                            fontSize: 16.5,
                            color: dashboardColors.text,
                            letterSpacing: -0.25,
                          }}
                        >
                          {group.label}
                        </Text>
                        <Text
                          style={{
                            fontFamily: 'Outfit_500Medium',
                            fontSize: 12,
                            color: dashboardColors.textMuted,
                            ...(Platform.OS === 'web' ? ({ fontVariantNumeric: 'tabular-nums' } as any) : {}),
                          }}
                        >
                          {group.tools.length} {group.tools.length === 1 ? 'tool' : 'tools'}
                        </Text>
                      </View>
                      <View
                        style={
                          Platform.OS === 'web'
                            ? ({
                                display: 'grid',
                                gridTemplateColumns: `repeat(auto-fill, minmax(min(100%, ${toolsGridSpec.minCardWidth}px), 1fr))`,
                                gap: toolsGridSpec.gap,
                              } as any)
                            : { flexDirection: 'row', flexWrap: 'wrap', gap: toolsGridSpec.gap }
                        }
                      >
                        {group.tools.map((tool) => (
                          <CanvaToolCard
                            key={tool.id}
                            tool={tool}
                            isDark={isDark}
                            colors={dashboardColors}
                            cardWidth={toolCardWidth}
                            compact={isPhone}
                            onPress={() => router.push(tool.path as any)}
                          />
                        ))}
                      </View>
                    </View>
                  ))
                ) : (
                  <View style={{ marginBottom: 26 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                      <Text style={{ fontFamily: 'Outfit_700Bold', fontSize: 16.5, color: dashboardColors.text }}>
                        {searchQuery.trim()
                          ? `Search results for "${searchQuery.trim()}"`
                          : CANVA_HOME_CATEGORIES.find((c) => c.id === selectedCategory)?.label ?? 'Tools'}
                      </Text>
                      <Text
                        style={{
                          fontFamily: 'Outfit_500Medium',
                          fontSize: 12,
                          color: dashboardColors.textMuted,
                          ...(Platform.OS === 'web' ? ({ fontVariantNumeric: 'tabular-nums' } as any) : {}),
                        }}
                      >
                        {filteredMenuTools.length} {filteredMenuTools.length === 1 ? 'tool' : 'tools'}
                      </Text>
                    </View>
                    <View
                      style={
                        Platform.OS === 'web'
                          ? ({
                              display: 'grid',
                              gridTemplateColumns: `repeat(auto-fill, minmax(min(100%, ${toolsGridSpec.minCardWidth}px), 1fr))`,
                              gap: toolsGridSpec.gap,
                            } as any)
                          : { flexDirection: 'row', flexWrap: 'wrap', gap: toolsGridSpec.gap }
                      }
                    >
                      {filteredMenuTools.map((tool) => (
                        <CanvaToolCard
                          key={tool.id}
                          tool={tool}
                          isDark={isDark}
                          colors={dashboardColors}
                          cardWidth={toolCardWidth}
                          compact={isPhone}
                          onPress={() => router.push(tool.path as any)}
                        />
                      ))}
                    </View>
                  </View>
                )}
              </View>
            )}

            {/* VIEW 2: OPERATIONS BOARDS */}
            {homeView === 'boards' && (
              <>
                <WorkOsGroup
                  groupId="group-core-workflows"
                  title="Core Festival Boards"
                  accentColor="#007AFF"
                  count={coreGroupRows.length}
                  columns={isTablet ? [
                    { label: 'Board / Workflow', flex: 2.2 },
                    { label: 'Owner', flex: 1 },
                    { label: 'Status', width: 126, align: 'center' },
                    { label: 'Pulse', flex: 1.1 },
                    { label: 'Action', width: 96, align: 'right' },
                  ] : undefined}
                  summarySegments={countSegments(coreGroupRows)}
                >
                  {coreGroupRows.length === 0 ? (
                    <View style={{ padding: 24, alignItems: 'center' }}>
                      <Text style={{ color: dashboardColors.textMuted, fontFamily: 'Outfit_500Medium', fontSize: 13 }}>No matching boards in this group.</Text>
                    </View>
                  ) : (
                    coreGroupRows.map((row, idx) => {
                      const Icon = row.icon;
                      return (
                        <TouchableOpacity
                          key={row.id}
                          testID={`dashboard-row-${row.id}`}
                          accessibilityRole="button"
                          onPress={() => router.push(row.route as any)}
                          {...(Platform.OS === 'web' ? ({ className: 'workos-row' } as any) : {})}
                          style={{
                            flexDirection: isTablet ? 'row' : 'column',
                            alignItems: isTablet ? 'center' : 'flex-start',
                            paddingHorizontal: 16,
                            paddingVertical: 13,
                            minHeight: 58,
                            borderTopWidth: idx === 0 ? 0 : 1,
                            borderTopColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)',
                            gap: isTablet ? 0 : 8,
                          }}
                        >
                          <View style={{ flex: 2.2, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: isTablet ? 6 : 0, minWidth: 0 }}>
                            <View style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: isDark ? 'rgba(10, 132, 255, 0.16)' : '#E8F2FF', alignItems: 'center', justifyContent: 'center' }}>
                              <Icon size={17} color={isDark ? '#64B5FF' : '#007AFF'} />
                            </View>
                            <View style={{ flex: 1, minWidth: 0 }}>
                              <Text numberOfLines={1} style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 14, color: dashboardColors.text }}>{row.label}</Text>
                              <Text numberOfLines={1} style={{ fontFamily: 'Outfit_400Regular', fontSize: 12, color: dashboardColors.textMuted, marginTop: 1 }}>{row.description}</Text>
                            </View>
                          </View>
                          {isTablet && (
                            <View style={{ flex: 1, paddingHorizontal: 6 }}>
                              <Text numberOfLines={1} style={{ fontFamily: 'Outfit_500Medium', fontSize: 13, color: dashboardColors.textMuted }}>{row.owner}</Text>
                            </View>
                          )}
                          <View style={{ width: isTablet ? 126 : undefined, paddingHorizontal: isTablet ? 6 : 0, alignItems: isTablet ? 'center' : 'flex-start' }}>
                            <WorkOsStatusCell
                              label={row.statusLabel}
                              color={row.statusColor}
                              onPress={() => setDrawerItem(row)}
                            />
                          </View>
                          <View style={{ flex: 1.1, paddingHorizontal: isTablet ? 6 : 0 }}>
                            <Text
                              numberOfLines={1}
                              style={{
                                fontFamily: 'Outfit_600SemiBold',
                                fontSize: 13,
                                color: dashboardColors.text,
                                ...(Platform.OS === 'web' ? ({ fontVariantNumeric: 'tabular-nums' } as any) : {}),
                              }}
                            >
                              {row.metricText}
                            </Text>
                          </View>
                          <View style={{ width: isTablet ? 96 : undefined, paddingHorizontal: isTablet ? 6 : 0, alignItems: 'flex-end' }}>
                            <TouchableOpacity
                              accessibilityRole="button"
                              onPress={() => setDrawerItem(row)}
                              style={{ paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: dashboardColors.surfaceMuted }}
                            >
                              <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 11.5, color: dashboardColors.text }}>Details</Text>
                            </TouchableOpacity>
                          </View>
                        </TouchableOpacity>
                      );
                    })
                  )}
                </WorkOsGroup>

                <WorkOsGroup
                  groupId="group-stage-operations"
                  title="Stage, Judging & Results"
                  accentColor="#0C8B69"
                  count={stageGroupRows.length}
                  columns={isTablet ? [
                    { label: 'Board / Workflow', flex: 2.2 },
                    { label: 'Owner', flex: 1 },
                    { label: 'Status', width: 126, align: 'center' },
                    { label: 'Pulse', flex: 1.1 },
                    { label: 'Action', width: 96, align: 'right' },
                  ] : undefined}
                  summarySegments={countSegments(stageGroupRows)}
                >
                  {stageGroupRows.length === 0 ? (
                    <View style={{ padding: 24, alignItems: 'center' }}>
                      <Text style={{ color: dashboardColors.textMuted, fontFamily: 'Outfit_500Medium', fontSize: 13 }}>No matching boards in this group.</Text>
                    </View>
                  ) : (
                    stageGroupRows.map((row, idx) => {
                      const Icon = row.icon;
                      return (
                        <TouchableOpacity
                          key={row.id}
                          testID={`dashboard-row-${row.id}`}
                          accessibilityRole="button"
                          onPress={() => router.push(row.route as any)}
                          {...(Platform.OS === 'web' ? ({ className: 'workos-row' } as any) : {})}
                          style={{
                            flexDirection: isTablet ? 'row' : 'column',
                            alignItems: isTablet ? 'center' : 'flex-start',
                            paddingHorizontal: 16,
                            paddingVertical: 13,
                            minHeight: 58,
                            borderTopWidth: idx === 0 ? 0 : 1,
                            borderTopColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)',
                            gap: isTablet ? 0 : 8,
                          }}
                        >
                          <View style={{ flex: 2.2, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: isTablet ? 6 : 0, minWidth: 0 }}>
                            <View style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: isDark ? 'rgba(48, 209, 88, 0.16)' : '#E4F6F0', alignItems: 'center', justifyContent: 'center' }}>
                              <Icon size={17} color={isDark ? '#30D158' : '#0C8B69'} />
                            </View>
                            <View style={{ flex: 1, minWidth: 0 }}>
                              <Text numberOfLines={1} style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 14, color: dashboardColors.text }}>{row.label}</Text>
                              <Text numberOfLines={1} style={{ fontFamily: 'Outfit_400Regular', fontSize: 12, color: dashboardColors.textMuted, marginTop: 1 }}>{row.description}</Text>
                            </View>
                          </View>
                          {isTablet && (
                            <View style={{ flex: 1, paddingHorizontal: 6 }}>
                              <Text numberOfLines={1} style={{ fontFamily: 'Outfit_500Medium', fontSize: 13, color: dashboardColors.textMuted }}>{row.owner}</Text>
                            </View>
                          )}
                          <View style={{ width: isTablet ? 126 : undefined, paddingHorizontal: isTablet ? 6 : 0, alignItems: isTablet ? 'center' : 'flex-start' }}>
                            <WorkOsStatusCell
                              label={row.statusLabel}
                              color={row.statusColor}
                              onPress={() => setDrawerItem(row)}
                            />
                          </View>
                          <View style={{ flex: 1.1, paddingHorizontal: isTablet ? 6 : 0 }}>
                            <Text
                              numberOfLines={1}
                              style={{
                                fontFamily: 'Outfit_600SemiBold',
                                fontSize: 13,
                                color: dashboardColors.text,
                                ...(Platform.OS === 'web' ? ({ fontVariantNumeric: 'tabular-nums' } as any) : {}),
                              }}
                            >
                              {row.metricText}
                            </Text>
                          </View>
                          <View style={{ width: isTablet ? 96 : undefined, paddingHorizontal: isTablet ? 6 : 0, alignItems: 'flex-end' }}>
                            <TouchableOpacity
                              accessibilityRole="button"
                              onPress={() => setDrawerItem(row)}
                              style={{ paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: dashboardColors.surfaceMuted }}
                            >
                              <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 11.5, color: dashboardColors.text }}>Details</Text>
                            </TouchableOpacity>
                          </View>
                        </TouchableOpacity>
                      );
                    })
                  )}
                </WorkOsGroup>
              </>
            )}

            {/* VIEW 3 & ADVANCED MODE: ANALYTICS & INSIGHTS */}
            {(homeView === 'insights' || (homeView === 'tools' && dashboardMode === 'advanced')) && (
              <View style={{ marginTop: homeView === 'tools' ? 8 : 0 }}>
                <View
                  style={{
                    backgroundColor: dashboardColors.surface,
                    borderWidth: 1,
                    borderColor: isDark ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.06)',
                    borderRadius: 16,
                    minHeight: 60,
                    paddingHorizontal: 18,
                    paddingVertical: 12,
                    marginBottom: 16,
                    flexDirection: isTablet ? 'row' : 'column',
                    alignItems: isTablet ? 'center' : 'flex-start',
                    justifyContent: 'space-between',
                    gap: 12,
                    ...(Platform.OS === 'web'
                      ? ({ boxShadow: isDark ? '0 4px 20px rgba(0,0,0,0.35)' : '0 2px 12px rgba(0,0,0,0.04)' } as any)
                      : {}),
                  }}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 11, flex: 1, minWidth: 0 }}>
                    <View style={{ width: 34, height: 34, borderRadius: 10, backgroundColor: dashboardColors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
                      <ListFilter color={dashboardColors.primary} size={17} />
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={{ fontFamily: 'Outfit_600SemiBold', color: dashboardColors.text, fontSize: 14.5 }}>Festival Insights</Text>
                      <Text style={{ fontFamily: 'Outfit_400Regular', color: dashboardColors.textMuted, fontSize: 12 }}>Distribution across categories & teams</Text>
                    </View>
                  </View>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, maxWidth: '100%' }}>
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        backgroundColor: isDark ? 'rgba(118,118,128,0.24)' : 'rgba(118,118,128,0.12)',
                        borderRadius: 11,
                        padding: 3,
                        gap: 2,
                      }}
                    >
                      {([
                        { id: 'overview', label: 'Overview' },
                        { id: 'categories', label: 'Categories' },
                        { id: 'organisations', label: 'Teams' },
                      ] as const).map((chip) => {
                        const active = insightView === chip.id;
                        return (
                          <TouchableOpacity
                            key={chip.id}
                            onPress={() => setInsightView(chip.id)}
                            style={{
                              height: isPhone ? 32 : 28,
                              paddingHorizontal: 13,
                              borderRadius: 8.5,
                              backgroundColor: active ? (isDark ? '#3A3A3C' : '#FFFFFF') : 'transparent',
                              alignItems: 'center',
                              justifyContent: 'center',
                              ...(active && Platform.OS === 'web'
                                ? ({ boxShadow: '0 1px 4px rgba(0, 0, 0, 0.12)' } as any)
                                : {}),
                            }}
                          >
                            <Text style={{ fontFamily: active ? 'Outfit_600SemiBold' : 'Outfit_500Medium', color: active ? dashboardColors.text : dashboardColors.textMuted, fontSize: 12 }}>
                              {chip.label}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </ScrollView>
                </View>

                <View style={{ flexDirection: isDesktop ? 'row' : 'column', gap: 16 }}>
                  {insightView !== 'organisations' && (data?.categoryGraph && data.categoryGraph.length > 0 ? (
                    <Animated.View
                      entering={FadeInUp.duration(360).delay(120).springify()}
                      style={{
                        backgroundColor: dashboardColors.surface,
                        borderWidth: 1,
                        borderColor: isDark ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.06)',
                        borderRadius: 16,
                        flex: insightView === 'categories' ? 1.45 : 1,
                        minWidth: 0,
                        minHeight: 230,
                        padding: 18,
                        ...(Platform.OS === 'web'
                          ? ({ boxShadow: isDark ? '0 4px 20px rgba(0,0,0,0.35)' : '0 2px 12px rgba(0,0,0,0.04)' } as any)
                          : {}),
                      }}
                    >
                      <SectionHeader title="Participants by Category" action="Open Board" onAction={() => router.push('/(admin)/participants' as any)} />
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', flex: 1, gap: 18, paddingTop: 8 }}>
                        <View accessibilityRole="image" accessibilityLabel={`Participants by category: ${categoryTotal} total`} style={{ width: 156, height: 156, alignItems: 'center', justifyContent: 'center' }}>
                          <Svg width={156} height={156} viewBox="0 0 148 148">
                            <Circle cx="74" cy="74" r="58" stroke={dashboardColors.surfaceMuted} strokeWidth="15" fill="none" />
                            {(() => {
                              const radius = 58;
                              const circumference = 2 * Math.PI * radius;
                              let offset = 0;
                              return data.categoryGraph.map((item, index) => {
                                const segment = categoryTotal > 0 ? item.count / categoryTotal : 0;
                                const length = segment * circumference;
                                const gap = data.categoryGraph.length > 1 && length > 6 ? 3 : 0;
                                const dash = `${Math.max(0, length - gap)} ${circumference}`;
                                const circle = (
                                  <Circle
                                    key={item.id ?? item.name}
                                    cx="74"
                                    cy="74"
                                    r={radius}
                                    stroke={categoryChartColors[index % categoryChartColors.length]}
                                    strokeWidth="15"
                                    fill="none"
                                    strokeDasharray={dash}
                                    strokeDashoffset={-offset}
                                    strokeLinecap="round"
                                    rotation="-90"
                                    origin="74, 74"
                                  />
                                );
                                offset += segment * circumference;
                                return circle;
                              });
                            })()}
                          </Svg>
                          <View style={{ position: 'absolute', alignItems: 'center' }}>
                            <Text style={{ fontFamily: 'Outfit_700Bold', color: dashboardColors.text, fontSize: 24, ...(Platform.OS === 'web' ? ({ fontVariantNumeric: 'tabular-nums' } as any) : {}) }}>{categoryTotal.toLocaleString()}</Text>
                            <Text style={{ fontFamily: 'Outfit_400Regular', color: dashboardColors.textMuted, fontSize: 11 }}>Participants</Text>
                          </View>
                        </View>

                        <View style={{ flex: 1, minWidth: 160, gap: 10 }}>
                          {data.categoryGraph.slice(0, 7).map((item, index) => {
                            const pct = categoryTotal > 0 ? ((item.count / categoryTotal) * 100).toFixed(1) : '0.0';
                            return (
                              <View key={item.id ?? item.name} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                                <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, minWidth: 0, paddingRight: 8 }}>
                                  <View style={{ width: 9, height: 9, borderRadius: 4.5, backgroundColor: categoryChartColors[index % categoryChartColors.length], marginRight: 9 }} />
                                  <Text style={{ fontFamily: 'Outfit_500Medium', color: dashboardColors.text, fontSize: 12.5, flexShrink: 1 }} numberOfLines={2}>{item.name}</Text>
                                </View>
                                <Text style={{ fontFamily: 'Outfit_600SemiBold', color: dashboardColors.textMuted, fontSize: 12, ...(Platform.OS === 'web' ? ({ fontVariantNumeric: 'tabular-nums' } as any) : {}) }}>
                                  {item.count} ({pct}%)
                                </Text>
                              </View>
                            );
                          })}
                        </View>
                      </View>
                    </Animated.View>
                  ) : (
                    <EmptyAnalytics title="Participants by Category" />
                  ))}

                  {insightView !== 'categories' && (data?.unitGraph && data.unitGraph.length > 0 ? (
                    <Animated.View
                      entering={FadeInUp.duration(360).delay(180).springify()}
                      style={{
                        backgroundColor: dashboardColors.surface,
                        borderWidth: 1,
                        borderColor: isDark ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.06)',
                        borderRadius: 16,
                        flex: insightView === 'organisations' ? 1.45 : 1,
                        minWidth: 0,
                        minHeight: 230,
                        padding: 18,
                        ...(Platform.OS === 'web'
                          ? ({ boxShadow: isDark ? '0 4px 20px rgba(0,0,0,0.35)' : '0 2px 12px rgba(0,0,0,0.04)' } as any)
                          : {}),
                      }}
                    >
                      <SectionHeader title="Participants by Team" action="Open Board" onAction={() => router.push('/(admin)/organisations' as any)} />
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', flex: 1, gap: 18, paddingTop: 8 }}>
                        <View style={{ width: 156, height: 156, alignItems: 'center', justifyContent: 'center' }}>
                          <Svg width={156} height={156} viewBox="0 0 148 148">
                            <Circle cx="74" cy="74" r="58" stroke={dashboardColors.surfaceMuted} strokeWidth="15" fill="none" />
                            {(() => {
                              const radius = 58;
                              const circumference = 2 * Math.PI * radius;
                              let offset = 0;
                              return data.unitGraph.slice(0, 7).map((item, index) => {
                                const segment = unitTotal > 0 ? item.count / unitTotal : 0;
                                const length = segment * circumference;
                                const gap = data.unitGraph.length > 1 && length > 6 ? 3 : 0;
                                const dash = `${Math.max(0, length - gap)} ${circumference}`;
                                const circle = (
                                  <Circle
                                    key={item.id ?? item.name}
                                    cx="74"
                                    cy="74"
                                    r={radius}
                                    stroke={categoryChartColors[index % categoryChartColors.length]}
                                    strokeWidth="15"
                                    fill="none"
                                    strokeDasharray={dash}
                                    strokeDashoffset={-offset}
                                    strokeLinecap="round"
                                    rotation="-90"
                                    origin="74, 74"
                                  />
                                );
                                offset += segment * circumference;
                                return circle;
                              });
                            })()}
                          </Svg>
                          <View style={{ position: 'absolute', alignItems: 'center' }}>
                            <Text style={{ fontFamily: 'Outfit_700Bold', color: dashboardColors.text, fontSize: 24, ...(Platform.OS === 'web' ? ({ fontVariantNumeric: 'tabular-nums' } as any) : {}) }}>{unitTotal.toLocaleString()}</Text>
                            <Text style={{ fontFamily: 'Outfit_400Regular', color: dashboardColors.textMuted, fontSize: 11 }}>Total</Text>
                          </View>
                        </View>

                        <View style={{ flex: 1, minWidth: 160, gap: 10 }}>
                          {data.unitGraph.slice(0, 7).map((item, index) => {
                            const pct = unitTotal > 0 ? ((item.count / unitTotal) * 100).toFixed(1) : '0.0';
                            return (
                              <View key={item.id ?? item.name} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                                <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, minWidth: 0, paddingRight: 8 }}>
                                  <View style={{ width: 9, height: 9, borderRadius: 4.5, backgroundColor: categoryChartColors[index % categoryChartColors.length], marginRight: 9 }} />
                                  <Text numberOfLines={2} style={{ fontFamily: 'Outfit_500Medium', color: dashboardColors.text, fontSize: 12.5, flexShrink: 1 }}>{item.name}</Text>
                                </View>
                                <Text style={{ fontFamily: 'Outfit_600SemiBold', color: dashboardColors.textMuted, fontSize: 12, ...(Platform.OS === 'web' ? ({ fontVariantNumeric: 'tabular-nums' } as any) : {}) }}>
                                  {item.count} ({pct}%)
                                </Text>
                              </View>
                            );
                          })}
                        </View>
                      </View>
                    </Animated.View>
                  ) : (
                    <EmptyAnalytics title="Participants by Team" />
                  ))}
                </View>
              </View>
            )}

            <Text style={{ textAlign: 'center', fontFamily: 'Outfit_400Regular', color: dashboardColors.textMuted, fontSize: 12, marginTop: 32, marginBottom: 16 }}>
              © {new Date().getFullYear()} Festevent · {orgName}
            </Text>
          </View>
        </ScrollView>

        <WorkOsSlideOverDrawer
          visible={!!drawerItem}
          title={drawerItem?.label ?? ''}
          subtitle={drawerItem ? `Owner: ${drawerItem.owner} · ${drawerItem.metricText}` : undefined}
          onClose={() => setDrawerItem(null)}
        >
          {drawerItem && (
            <View style={{ gap: 18 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 11, letterSpacing: 0.6, textTransform: 'uppercase', color: dashboardColors.textMuted }}>Status</Text>
                <WorkOsStatusCell label={drawerItem.statusLabel} color={drawerItem.statusColor} />
              </View>
              <View style={{ padding: 16, borderRadius: 14, backgroundColor: dashboardColors.background, borderWidth: 1, borderColor: dashboardColors.border }}>
                <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 13.5, color: dashboardColors.text, marginBottom: 5 }}>Board Summary</Text>
                <Text style={{ fontFamily: 'Outfit_400Regular', fontSize: 13.5, color: dashboardColors.textMuted, lineHeight: 20 }}>
                  {drawerItem.description}
                </Text>
              </View>
              <TouchableOpacity
                accessibilityRole="button"
                onPress={() => {
                  const route = drawerItem.route;
                  setDrawerItem(null);
                  router.push(route as any);
                }}
                style={{
                  height: 44,
                  borderRadius: 999,
                  backgroundColor: dashboardColors.primary,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Text style={{ color: '#FFFFFF', fontFamily: 'Outfit_600SemiBold', fontSize: 14 }}>
                  Open {drawerItem.label}
                </Text>
              </TouchableOpacity>
            </View>
          )}
        </WorkOsSlideOverDrawer>

        <ConfirmActionModal
          visible={logoutModalOpen}
          title="Sign out?"
          message="Are you sure you want to sign out of your Festevent Admin workspace?"
          confirmLabel="Sign Out"
          tone="danger"
          onCancel={() => setLogoutModalOpen(false)}
          onConfirm={async () => {
            setLogoutModalOpen(false);
            await logout();
            router.replace('/(auth)/login' as any);
          }}
        />
      </View>
    </PageAccessControl>
  );
}
