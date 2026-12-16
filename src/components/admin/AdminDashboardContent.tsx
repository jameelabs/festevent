import { coreColor, DEFAULT_CORE_APPEARANCE, resolveCoreColors } from '@/constants/coreTheme';
import { useCoreAppearance } from '@/core/contexts/CoreAppearanceContext';
import { ui } from '@/constants/designSystem';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  RefreshControl,
  ScrollView,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { SsfDashboardSkeleton } from '@/components/ui/SsfSkeleton';
import { useRouter } from 'expo-router';
import Animated, { FadeInUp } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import {
  Award,
  BarChart3,
  Bell,
  Building2,
  Calendar,
  ChevronRight,
  CreditCard,
  FileSpreadsheet,
  Gavel,
  Globe,
  Layers,
  ListFilter,
  LogOut,
  Medal,
  Megaphone,
  PanelsTopLeft,
  RefreshCw,
  Settings,
  Sparkles,
  Trophy,
  UserCheck,
  Users,
} from 'lucide-react-native';

import { useAdminDashboard } from '@/core/hooks/useAdminDashboard';
import { usePageAccess } from '@/core/hooks/usePageAccess';
import { useAuthStore } from '@/core/store/authStore';
import { usePageManagementStore } from '@/core/store/pageManagementStore';
import { PageAccessControl } from '@/components/layout/PageAccessControl';
import { useNotificationsInbox } from '@/core/hooks/useNotificationsInbox';
import { FEATURE_FLAGS } from '@/core/config/features';
import {
  WorkOsBoardHeader,
  WorkOsGroup,
  WorkOsSlideOverDrawer,
  WorkOsStatusCell,
  type WorkOsStatusColor,
} from '@/components/ui/WorkOsBoard';
import { ConfirmActionModal } from '@/components/ui/ConfirmActionModal';

type DashboardIcon = React.ComponentType<{
  color?: string;
  size?: number;
  strokeWidth?: number;
}>;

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
      entering={FadeInUp.duration(360).delay(delay).springify()}
      style={{
        backgroundColor: colors?.surface ?? '#FFFFFF',
        borderWidth: 1,
        borderColor: isDark ? 'rgba(255, 255, 255, 0.10)' : 'rgba(0, 0, 0, 0.06)',
        borderRadius: 16,
        flex: 1,
        minWidth: 155,
        minHeight: 110,
        padding: 16,
        justifyContent: 'space-between',
        ...(Platform.OS === 'web'
          ? ({
              boxShadow: isDark
                ? '0 4px 20px rgba(0, 0, 0, 0.35)'
                : '0 2px 12px rgba(0, 0, 0, 0.04)',
              transition: 'transform 0.22s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.22s ease',
            } as any)
          : {}),
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, flex: 1, minWidth: 0 }}>
          <View style={{ width: 7, height: 7, borderRadius: 3.5, backgroundColor: accentColor }} />
          <Text numberOfLines={1} style={{ fontFamily: 'Outfit_600SemiBold', color: colors?.textMuted ?? '#6E6E73', fontSize: 12.5 }}>{label}</Text>
        </View>
        <View style={{ width: 34, height: 34, borderRadius: 10, backgroundColor: iconBg, alignItems: 'center', justifyContent: 'center' }}>
          <Icon color={iconColor} size={17} strokeWidth={2.1} />
        </View>
      </View>
      <View style={{ marginTop: 10 }}>
        <Text
          style={{
            fontFamily: 'Outfit_700Bold',
            color: colors?.text ?? '#1D1D1F',
            fontSize: 28,
            lineHeight: 32,
            letterSpacing: -0.8,
            ...(Platform.OS === 'web' ? ({ fontVariantNumeric: 'tabular-nums' } as any) : {}),
          }}
        >
          {value}
        </Text>
        <Text numberOfLines={1} style={{ fontFamily: 'Outfit_400Regular', color: colors?.textMuted ?? '#6E6E73', fontSize: 12, marginTop: 3 }}>
          {delta}
        </Text>
      </View>
    </Animated.View>
  );

  if (onPress) {
    return (
      <TouchableOpacity accessibilityRole="button" onPress={onPress} activeOpacity={0.85} style={{ flex: 1, minWidth: 155 }}>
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
    <View style={{ backgroundColor: colors?.surface ?? '#FFFFFF', borderWidth: 1, borderColor: isDark ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.06)', borderRadius: 16, flex: 1, minWidth: 300, minHeight: 230, padding: 18 }}>
      <SectionHeader title={title} />
      <View style={{ flex: 1, borderRadius: 12, borderWidth: 1, borderStyle: 'dashed', borderColor: colors?.borderStrong ?? '#D1D1D6', backgroundColor: colors?.background ?? '#F5F5F7', alignItems: 'center', justifyContent: 'center' }}>
        <BarChart3 color={colors?.textSubtle ?? '#86868B'} size={30} />
        <Text style={{ fontFamily: 'Outfit_500Medium', color: colors?.textMuted ?? '#6E6E73', fontSize: 12.5, marginTop: 8 }}>No metrics recorded yet</Text>
      </View>
    </View>
  );
}

export default function AdminDashboardContent() {
  const appearance = useCoreAppearance();
  const isDark = appearance?.isDark ?? false;
  const dashboardColors = appearance?.colors ?? resolveCoreColors(DEFAULT_CORE_APPEARANCE, false);
  const categoryChartColors = ['#007AFF', '#0C8B69', '#F2A723', '#E85A28', '#0B70B8', '#6E38B8', '#F3B5C2', '#30D158'];
  const { user, role, is_superadmin } = useAuthStore();
  const router = useRouter();
  const { useStats } = useAdminDashboard();
  const { data, isLoading, isRefetching, isError, dataUpdatedAt, refetch } = useStats();
  const { notifications } = useNotificationsInbox();
  const { width } = useWindowDimensions();
  const isDesktop = width >= 1024;
  const isTablet = width >= 768;

  const [searchQuery, setSearchQuery] = useState('');
  const [boardView, setBoardView] = useState<'board' | 'table' | 'insights'>('board');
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

  const refreshing = isRefetching;
  const orgData = data ? { name: data.orgName, type: data.orgType } : null;
  const stats = data
    ? { participants: data.participantsCount, items: data.itemsCount }
    : { participants: 0, items: 0 };

  const orgName = orgData?.name ?? 'Festevent Workspace';
  const orgType = orgData?.type ?? 'Admin';
  const updatedAt = dataUpdatedAt ? formatTime(dataUpdatedAt) : 'Not synced';
  const categoryTotal = data?.categoryGraph?.reduce((sum, item) => sum + item.count, 0) ?? 0;
  const unitTotal = data?.unitGraph?.reduce((sum, item) => sum + item.count, 0) ?? 0;
  const unreadNotificationCount = notifications.filter(
    (notification) => notification.status === 'sent' || notification.status === 'pending'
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
          contentContainerStyle={{ paddingBottom: 40 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={dashboardColors.primary} />}
        >
          <WorkOsBoardHeader
            boardId="festevent-command-board"
            title={orgName}
            description={`Welcome back, ${userName} (${roleLabel}) · Last synced ${updatedAt}`}
            members={[
              userName.slice(0, 2).toUpperCase(),
              'OP',
              'JG',
            ]}
            statusPill={
              <View
                accessibilityRole="text"
                accessibilityLiveRegion="polite"
                style={{
                  paddingHorizontal: 10,
                  paddingVertical: 4,
                  borderRadius: 999,
                  backgroundColor: isError ? dashboardColors.dangerSoft : dashboardColors.successSoft,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <View style={{ width: 6.5, height: 6.5, borderRadius: 4, backgroundColor: isError ? dashboardColors.danger : dashboardColors.success }} />
                <Text style={{ color: isError ? dashboardColors.danger : dashboardColors.success, fontFamily: 'Outfit_600SemiBold', fontSize: 11.5 }}>
                  {isError ? 'Unable to sync' : 'Synced'}
                </Text>
              </View>
            }
            views={[
              { id: 'board', label: 'Overview', icon: 'table' },
              { id: 'table', label: 'Workflows', icon: 'cards' },
              { id: 'insights', label: 'Insights', icon: 'kanban' },
            ]}
            activeView={boardView}
            onViewChange={(v) => setBoardView(v as any)}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            searchPlaceholder="Search boards, workflows, or owners..."
            searchInputId="dashboard-board-search"
            primaryActionLabel="New Participant"
            primaryActionId="dashboard-new-participant-btn"
            onPrimaryAction={() => router.push('/(admin)/participants/add' as any)}
            secondaryActions={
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
                  accessibilityLabel="Refresh board"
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
                  testID="dashboard-logout-btn"
                  accessibilityRole="button"
                  accessibilityLabel="Sign out"
                  onPress={() => setLogoutModalOpen(true)}
                  style={{
                    height: 36,
                    paddingHorizontal: 13,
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
            }
          />

          <View style={{ padding: isDesktop ? 24 : 16, maxWidth: 1580, width: '100%', alignSelf: 'center' }}>
            {/* Top KPI Pulse Cards */}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14, marginBottom: 24 }}>
              <MetricCard
                label="Total Participants"
                value={stats.participants.toLocaleString()}
                delta="Active across festival units"
                accentColor="#007AFF"
                icon={Users}
                iconBg={isDark ? 'rgba(10, 132, 255, 0.16)' : '#E8F2FF'}
                iconColor={isDark ? '#64B5FF' : '#007AFF'}
                delay={60}
                onPress={() => router.push('/(admin)/participants' as any)}
              />
              <MetricCard
                label="Competition Items"
                value={stats.items.toLocaleString()}
                delta="Active program categories"
                accentColor="#F2A723"
                icon={Trophy}
                iconBg={isDark ? 'rgba(242, 167, 35, 0.16)' : '#FEF4DF'}
                iconColor={isDark ? '#FFD60A' : '#B57100'}
                delay={120}
                onPress={() => router.push('/(admin)/participants/programs' as any)}
              />
              <MetricCard
                label="Active Schedules"
                value={(data?.activeSchedulesCount ?? 0).toLocaleString()}
                delta="Scheduled or live on stage"
                accentColor="#0C8B69"
                icon={Calendar}
                iconBg={isDark ? 'rgba(48, 209, 88, 0.16)' : '#E4F6F0'}
                iconColor={isDark ? '#30D158' : '#0C8B69'}
                delay={180}
                onPress={() => router.push('/(admin)/schedule' as any)}
              />
            </View>

            {/* Advanced Mode: Operations, Credentials & Multi-Fest Quick Hub */}
            {dashboardMode === 'advanced' && (
              <View
                style={{
                  backgroundColor: dashboardColors.surface,
                  borderWidth: 1,
                  borderColor: isDark ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.06)',
                  borderRadius: 16,
                  padding: 18,
                  marginBottom: 22,
                  ...(Platform.OS === 'web'
                    ? ({ boxShadow: isDark ? '0 4px 20px rgba(0,0,0,0.35)' : '0 2px 12px rgba(0,0,0,0.04)' } as any)
                    : {}),
                }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14, flexWrap: 'wrap', gap: 8 }}>
                  <View>
                    <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 15, color: dashboardColors.text }}>
                      Festival Operations & Document Suite
                    </Text>
                    <Text style={{ fontFamily: 'Outfit_400Regular', fontSize: 12, color: dashboardColors.textMuted, marginTop: 2 }}>
                      Quick launch for credentials, appeals, clash-free auto-scheduling, exports, sub-fests & custom domains
                    </Text>
                  </View>
                  <View style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: dashboardColors.primarySoft }}>
                    <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 11, color: dashboardColors.primary }}>Advanced Mode</Text>
                  </View>
                </View>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                  {[
                    { id: 'certificates', label: 'QR Certificates', sub: 'Print & verify awards', route: '/(admin)/certificates', icon: Award, tint: '#0C8B69', bg: isDark ? 'rgba(12,139,105,0.18)' : '#E4F6F0' },
                    { id: 'id-cards', label: 'ID Card Generator', sub: 'Candidate & staff passes', route: '/(admin)/id-cards', icon: CreditCard, tint: '#007AFF', bg: isDark ? 'rgba(0,122,255,0.18)' : '#E8F2FF' },
                    { id: 'appeals', label: 'Appeals Center', sub: 'Review team appeals', route: '/(admin)/appeals', icon: Gavel, tint: '#E85A28', bg: isDark ? 'rgba(232,90,40,0.18)' : '#FDEEE8' },
                    { id: 'conflicts', label: 'Auto-Schedule', sub: 'Clash-free timetable', route: '/(admin)/schedule/conflicts', icon: Sparkles, tint: '#6E38B8', bg: isDark ? 'rgba(110,56,184,0.18)' : '#F2EBFA' },
                    { id: 'forms-exports', label: 'Sheets & Forms', sub: 'Excel, CSV & A4 kits', route: '/(admin)/forms-exports', icon: FileSpreadsheet, tint: '#B57100', bg: isDark ? 'rgba(242,167,35,0.18)' : '#FEF4DF' },
                    { id: 'subfests', label: 'Multi-Fest Calendar', sub: 'Sub-fests & editions', route: '/(admin)/settings/calendar', icon: Layers, tint: '#0B70B8', bg: isDark ? 'rgba(11,112,184,0.18)' : '#E6F2FA' },
                    { id: 'domain', label: 'Website & Domain', sub: 'Public pages & links', route: '/(admin)/festival-viewer', icon: Globe, tint: '#0F766E', bg: isDark ? 'rgba(15,118,110,0.18)' : '#E6F7F5' },
                  ].map((tool) => {
                    const ToolIcon = tool.icon;
                    return (
                      <TouchableOpacity
                        key={tool.id}
                        accessibilityRole="button"
                        onPress={() => router.push(tool.route as any)}
                        style={{
                          flexGrow: 1,
                          flexBasis: isTablet ? 190 : 145,
                          padding: 12,
                          borderRadius: 12,
                          borderWidth: 1,
                          borderColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)',
                          backgroundColor: dashboardColors.background,
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 10,
                        }}
                      >
                        <View style={{ width: 34, height: 34, borderRadius: 10, backgroundColor: tool.bg, alignItems: 'center', justifyContent: 'center' }}>
                          <ToolIcon size={16} color={tool.tint} />
                        </View>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text numberOfLines={1} style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 13, color: dashboardColors.text }}>{tool.label}</Text>
                          <Text numberOfLines={1} style={{ fontFamily: 'Outfit_400Regular', fontSize: 11, color: dashboardColors.textMuted }}>{tool.sub}</Text>
                        </View>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            )}

            {/* Operations Board Groups */}
            {boardView !== 'insights' && (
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

            {/* Analytics & Insights Section */}
            {boardView !== 'table' && (dashboardMode === 'advanced' || boardView === 'insights') && (
              <>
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
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 11 }}>
                    <View style={{ width: 34, height: 34, borderRadius: 10, backgroundColor: dashboardColors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
                      <ListFilter color={dashboardColors.primary} size={17} />
                    </View>
                    <View>
                      <Text style={{ fontFamily: 'Outfit_600SemiBold', color: dashboardColors.text, fontSize: 14.5 }}>Festival Insights</Text>
                      <Text style={{ fontFamily: 'Outfit_400Regular', color: dashboardColors.textMuted, fontSize: 12 }}>Distribution across categories & teams</Text>
                    </View>
                  </View>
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
                            height: 28,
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
                </View>

                <View style={{ flexDirection: isDesktop ? 'row' : 'column', gap: 16 }}>
                  {insightView !== 'organisations' && (data?.categoryGraph && data.categoryGraph.length > 0 ? (
                    <Animated.View
                      entering={FadeInUp.duration(400).delay(220).springify()}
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
                      entering={FadeInUp.duration(400).delay(280).springify()}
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
              </>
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
