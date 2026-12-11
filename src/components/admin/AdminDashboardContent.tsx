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
  BarChart3,
  Bell,
  Building2,
  Calendar,
  ChevronRight,
  ListFilter,
  Medal,
  Megaphone,
  PanelsTopLeft,
  RefreshCw,
  Settings,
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
  const colors = useCoreAppearance()?.colors;
  const content = (
    <Animated.View
      entering={FadeInUp.duration(360).delay(delay).springify()}
      style={{
        backgroundColor: colors?.surface ?? '#FFFFFF',
        borderWidth: 1,
        borderColor: colors?.border ?? '#E6E9EF',
        borderLeftWidth: 4,
        borderLeftColor: accentColor,
        borderRadius: 8,
        flex: 1,
        minWidth: 195,
        minHeight: 98,
        padding: 15,
        justifyContent: 'space-between',
        ...(Platform.OS === 'web' ? ({ boxShadow: '0 2px 8px rgba(24, 27, 52, 0.04)' } as any) : {}),
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text style={{ fontFamily: 'Outfit_600SemiBold', color: '#676879', fontSize: 12 }}>{label}</Text>
        <View style={{ width: 32, height: 32, borderRadius: 8, backgroundColor: iconBg, alignItems: 'center', justifyContent: 'center' }}>
          <Icon color={iconColor} size={17} strokeWidth={2.2} />
        </View>
      </View>
      <View style={{ marginTop: 6 }}>
        <Text style={{ fontFamily: 'Outfit_700Bold', color: '#181B34', fontSize: 26, lineHeight: 30, letterSpacing: -0.5 }}>{value}</Text>
        <Text numberOfLines={1} style={{ fontFamily: 'Outfit_500Medium', color: '#676879', fontSize: 11, marginTop: 2 }}>
          {delta}
        </Text>
      </View>
    </Animated.View>
  );

  if (onPress) {
    return (
      <TouchableOpacity accessibilityRole="button" onPress={onPress} activeOpacity={0.85} style={{ flex: 1, minWidth: 195 }}>
        {content}
      </TouchableOpacity>
    );
  }
  return content;
}

function SectionHeader({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  const colors = useCoreAppearance()?.colors;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
      <Text style={{ fontFamily: 'Outfit_700Bold', color: '#181B34', fontSize: 15 }}>{title}</Text>
      {action && (
        <TouchableOpacity
          onPress={onAction}
          disabled={!onAction}
          style={{ height: 28, paddingHorizontal: 12, borderRadius: 6, backgroundColor: colors?.primarySoft ?? '#E5F1FD', flexDirection: 'row', alignItems: 'center', gap: 4 }}
        >
          <Text style={{ fontFamily: 'Outfit_700Bold', color: '#0073EA', fontSize: 11 }}>{action}</Text>
          <ChevronRight color="#0073EA" size={13} />
        </TouchableOpacity>
      )}
    </View>
  );
}

function EmptyAnalytics({ title }: { title: string }) {
  const colors = useCoreAppearance()?.colors;
  return (
    <View style={{ backgroundColor: colors?.surface ?? '#FFFFFF', borderWidth: 1, borderColor: colors?.border ?? '#E6E9EF', borderRadius: 8, flex: 1, minWidth: 300, minHeight: 222, padding: 16 }}>
      <SectionHeader title={title} />
      <View style={{ flex: 1, borderRadius: 8, borderWidth: 1, borderStyle: 'dashed', borderColor: '#D0D4E4', backgroundColor: '#FAFBFD', alignItems: 'center', justifyContent: 'center' }}>
        <BarChart3 color="#9699A6" size={32} />
        <Text style={{ fontFamily: 'Outfit_600SemiBold', color: '#676879', fontSize: 12, marginTop: 8 }}>No board metrics recorded yet</Text>
      </View>
    </View>
  );
}

export default function AdminDashboardContent() {
  const appearance = useCoreAppearance();
  const dashboardColors = appearance?.colors ?? resolveCoreColors(DEFAULT_CORE_APPEARANCE, false);
  const categoryChartColors = ['#0073EA', '#00C875', '#FDAB3D', '#E2445C', '#579BFC', '#A25DDC', '#0086C0', '#9CD326'];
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
    { label: 'Active / Live', count: rows.filter((r) => r.statusColor === 'green').length, color: '#00C875' },
    { label: 'Scheduled / Ready', count: rows.filter((r) => r.statusColor === 'blue' || r.statusColor === 'sky' || r.statusColor === 'purple').length, color: '#0073EA' },
    { label: 'Setup / Pending', count: rows.filter((r) => r.statusColor === 'amber').length, color: '#FDAB3D' },
  ];

  if (isLoading && !refreshing) {
    return <SsfDashboardSkeleton />;
  }

  if (!data && isError) {
    return (
      <PageAccessControl pageKey="admin_dashboard">
        <View style={{ padding: 24, alignItems: 'center', justifyContent: 'center', flex: 1, backgroundColor: '#F6F7FB' }}>
          <Text style={{ fontFamily: 'Outfit_700Bold', fontSize: 16, color: '#181B34' }}>Dashboard unavailable</Text>
          <TouchableOpacity
            accessibilityRole="button"
            onPress={onRefresh}
            style={{ marginTop: 12, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 6, backgroundColor: '#0073EA' }}
          >
            <Text style={{ color: '#FFFFFF', fontFamily: 'Outfit_700Bold', fontSize: 13 }}>Retry dashboard</Text>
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
          contentContainerStyle={{ paddingBottom: 32 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#0073EA" />}
        >
          <WorkOsBoardHeader
            boardId="festevent-command-board"
            title={`${orgName} · Operations Board`}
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
                  backgroundColor: isError ? '#FCE8EB' : '#E3F9EE',
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: isError ? '#E2445C' : '#00C875' }} />
                <Text style={{ color: isError ? '#C9324A' : '#00A862', fontFamily: 'Outfit_700Bold', fontSize: 11 }}>
                  {isError ? 'Unable to sync' : 'Synced with Festevent Cloud'}
                </Text>
              </View>
            }
            views={[
              { id: 'board', label: 'Main Board', icon: 'table' },
              { id: 'table', label: 'Workflows Table', icon: 'cards' },
              { id: 'insights', label: 'Insights & Charts', icon: 'kanban' },
            ]}
            activeView={boardView}
            onViewChange={(v) => setBoardView(v as any)}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            searchPlaceholder="Filter boards, workflows, or owners..."
            searchInputId="dashboard-board-search"
            primaryActionLabel="New Participant"
            primaryActionId="dashboard-new-participant-btn"
            onPrimaryAction={() => router.push('/(admin)/participants/add' as any)}
            secondaryActions={
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <TouchableOpacity
                  testID="dashboard-notifications-btn"
                  accessibilityRole="button"
                  accessibilityLabel={`${unreadNotificationCount} unread notifications`}
                  onPress={() => router.push('/notifications' as any)}
                  style={{
                    height: 38,
                    paddingHorizontal: 10,
                    borderRadius: 6,
                    borderWidth: 1,
                    borderColor: '#D0D4E4',
                    backgroundColor: '#FFFFFF',
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 6,
                  }}
                >
                  <Bell size={15} color="#323338" />
                  {unreadNotificationCount > 0 && (
                    <View style={{ minWidth: 18, height: 18, borderRadius: 9, backgroundColor: '#E2445C', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 }}>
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
                    height: 38,
                    paddingHorizontal: 12,
                    borderRadius: 6,
                    borderWidth: 1,
                    borderColor: '#D0D4E4',
                    backgroundColor: '#FFFFFF',
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 6,
                    opacity: isRefetching ? 0.65 : 1,
                  }}
                >
                  {isRefetching ? <ActivityIndicator size="small" color="#0073EA" /> : <RefreshCw size={14} color="#0073EA" />}
                  <Text style={{ color: '#323338', fontFamily: 'Outfit_600SemiBold', fontSize: 12 }}>
                    {isRefetching ? 'Syncing…' : 'Sync'}
                  </Text>
                </TouchableOpacity>
              </View>
            }
          />

          <View style={{ padding: isDesktop ? 24 : 16, maxWidth: 1620, width: '100%', alignSelf: 'center' }}>
            {/* Top KPI Pulse Cards */}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginBottom: 22 }}>
              <MetricCard
                label="Total Participants"
                value={stats.participants.toLocaleString()}
                delta="Active across festival units"
                accentColor="#0073EA"
                icon={Users}
                iconBg="#E5F1FD"
                iconColor="#0073EA"
                delay={60}
                onPress={() => router.push('/(admin)/participants' as any)}
              />
              <MetricCard
                label="Competition Items"
                value={stats.items.toLocaleString()}
                delta="Active program categories"
                accentColor="#FDAB3D"
                icon={Trophy}
                iconBg="#FFF4E5"
                iconColor="#E8951F"
                delay={120}
                onPress={() => router.push('/(admin)/participants/programs' as any)}
              />
              <MetricCard
                label="Active Schedules"
                value={(data?.activeSchedulesCount ?? 0).toLocaleString()}
                delta="Scheduled or live on stage"
                accentColor="#00C875"
                icon={Calendar}
                iconBg="#E3F9EE"
                iconColor="#00A862"
                delay={180}
                onPress={() => router.push('/(admin)/schedule' as any)}
              />
            </View>

            {/* Operations Board Groups */}
            {boardView !== 'insights' && (
              <>
                <WorkOsGroup
                  groupId="group-core-workflows"
                  title="Core Festival Boards"
                  accentColor="#0073EA"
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
                    <View style={{ padding: 20, alignItems: 'center' }}>
                      <Text style={{ color: '#676879', fontFamily: 'Outfit_500Medium', fontSize: 13 }}>No matching boards in this group.</Text>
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
                            paddingHorizontal: 14,
                            paddingVertical: 11,
                            borderTopWidth: idx === 0 ? 0 : 1,
                            borderTopColor: '#E6E9EF',
                            gap: isTablet ? 0 : 8,
                          }}
                        >
                          <View style={{ flex: 2.2, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: isTablet ? 6 : 0, minWidth: 0 }}>
                            <View style={{ width: 32, height: 32, borderRadius: 6, backgroundColor: '#E5F1FD', alignItems: 'center', justifyContent: 'center' }}>
                              <Icon size={16} color="#0073EA" />
                            </View>
                            <View style={{ flex: 1, minWidth: 0 }}>
                              <Text numberOfLines={1} style={{ fontFamily: 'Outfit_700Bold', fontSize: 13.5, color: '#181B34' }}>{row.label}</Text>
                              <Text numberOfLines={1} style={{ fontFamily: 'Outfit_400Regular', fontSize: 11.5, color: '#676879' }}>{row.description}</Text>
                            </View>
                          </View>
                          {isTablet && (
                            <View style={{ flex: 1, paddingHorizontal: 6 }}>
                              <Text numberOfLines={1} style={{ fontFamily: 'Outfit_500Medium', fontSize: 12.5, color: '#323338' }}>{row.owner}</Text>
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
                            <Text numberOfLines={1} style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 12.5, color: '#323338' }}>{row.metricText}</Text>
                          </View>
                          <View style={{ width: isTablet ? 96 : undefined, paddingHorizontal: isTablet ? 6 : 0, alignItems: 'flex-end' }}>
                            <TouchableOpacity
                              accessibilityRole="button"
                              onPress={() => setDrawerItem(row)}
                              style={{ paddingHorizontal: 10, paddingVertical: 6, borderRadius: 6, backgroundColor: '#ECEDF5' }}
                            >
                              <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 11.5, color: '#323338' }}>Details</Text>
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
                  accentColor="#00C875"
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
                    <View style={{ padding: 20, alignItems: 'center' }}>
                      <Text style={{ color: '#676879', fontFamily: 'Outfit_500Medium', fontSize: 13 }}>No matching boards in this group.</Text>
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
                            paddingHorizontal: 14,
                            paddingVertical: 11,
                            borderTopWidth: idx === 0 ? 0 : 1,
                            borderTopColor: '#E6E9EF',
                            gap: isTablet ? 0 : 8,
                          }}
                        >
                          <View style={{ flex: 2.2, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: isTablet ? 6 : 0, minWidth: 0 }}>
                            <View style={{ width: 32, height: 32, borderRadius: 6, backgroundColor: '#E3F9EE', alignItems: 'center', justifyContent: 'center' }}>
                              <Icon size={16} color="#00A862" />
                            </View>
                            <View style={{ flex: 1, minWidth: 0 }}>
                              <Text numberOfLines={1} style={{ fontFamily: 'Outfit_700Bold', fontSize: 13.5, color: '#181B34' }}>{row.label}</Text>
                              <Text numberOfLines={1} style={{ fontFamily: 'Outfit_400Regular', fontSize: 11.5, color: '#676879' }}>{row.description}</Text>
                            </View>
                          </View>
                          {isTablet && (
                            <View style={{ flex: 1, paddingHorizontal: 6 }}>
                              <Text numberOfLines={1} style={{ fontFamily: 'Outfit_500Medium', fontSize: 12.5, color: '#323338' }}>{row.owner}</Text>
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
                            <Text numberOfLines={1} style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 12.5, color: '#323338' }}>{row.metricText}</Text>
                          </View>
                          <View style={{ width: isTablet ? 96 : undefined, paddingHorizontal: isTablet ? 6 : 0, alignItems: 'flex-end' }}>
                            <TouchableOpacity
                              accessibilityRole="button"
                              onPress={() => setDrawerItem(row)}
                              style={{ paddingHorizontal: 10, paddingVertical: 6, borderRadius: 6, backgroundColor: '#ECEDF5' }}
                            >
                              <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 11.5, color: '#323338' }}>Details</Text>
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
            {boardView !== 'table' && (
              <>
                <View
                  style={{
                    backgroundColor: dashboardColors.surface,
                    borderWidth: 1,
                    borderColor: dashboardColors.border,
                    borderRadius: 8,
                    minHeight: 56,
                    paddingHorizontal: 14,
                    paddingVertical: 10,
                    marginBottom: 14,
                    flexDirection: isTablet ? 'row' : 'column',
                    alignItems: isTablet ? 'center' : 'flex-start',
                    justifyContent: 'space-between',
                    gap: 10,
                  }}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <View style={{ width: 32, height: 32, borderRadius: 6, backgroundColor: '#E5F1FD', alignItems: 'center', justifyContent: 'center' }}>
                      <ListFilter color="#0073EA" size={17} />
                    </View>
                    <View>
                      <Text style={{ fontFamily: 'Outfit_700Bold', color: '#181B34', fontSize: 13.5 }}>Festival Insights</Text>
                      <Text style={{ fontFamily: 'Outfit_400Regular', color: '#676879', fontSize: 11 }}>Distribution across categories & teams</Text>
                    </View>
                  </View>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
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
                            height: 30,
                            paddingHorizontal: 12,
                            borderRadius: 6,
                            borderWidth: 1,
                            borderColor: active ? '#0073EA' : '#D0D4E4',
                            backgroundColor: active ? '#E5F1FD' : '#FFFFFF',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          <Text style={{ fontFamily: 'Outfit_700Bold', color: active ? '#0073EA' : '#676879', fontSize: 11.5 }}>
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
                      style={{ backgroundColor: dashboardColors.surface, borderWidth: 1, borderColor: dashboardColors.border, borderRadius: 8, flex: insightView === 'categories' ? 1.45 : 1, minWidth: 0, minHeight: 222, padding: 16 }}
                    >
                      <SectionHeader title="Participants by Category" action="Open Board" onAction={() => router.push('/(admin)/participants' as any)} />
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', flex: 1, gap: 16, paddingTop: 10 }}>
                        <View accessibilityRole="image" accessibilityLabel={`Participants by category: ${categoryTotal} total`} style={{ width: 156, height: 156, alignItems: 'center', justifyContent: 'center' }}>
                          <Svg width={156} height={156} viewBox="0 0 148 148">
                            <Circle cx="74" cy="74" r="58" stroke="#ECEDF5" strokeWidth="16" fill="none" />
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
                                    strokeWidth="16"
                                    fill="none"
                                    strokeDasharray={dash}
                                    strokeDashoffset={-offset}
                                    strokeLinecap="butt"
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
                            <Text style={{ fontFamily: 'Outfit_700Bold', color: '#181B34', fontSize: 24 }}>{categoryTotal.toLocaleString()}</Text>
                            <Text style={{ fontFamily: 'Outfit_400Regular', color: '#676879', fontSize: 11 }}>Participants</Text>
                          </View>
                        </View>

                        <View style={{ flex: 1, minWidth: 150, gap: 9 }}>
                          {data.categoryGraph.slice(0, 7).map((item, index) => {
                            const pct = categoryTotal > 0 ? ((item.count / categoryTotal) * 100).toFixed(1) : '0.0';
                            return (
                              <View key={item.id ?? item.name} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                                <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, minWidth: 0, paddingRight: 6 }}>
                                  <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: categoryChartColors[index % categoryChartColors.length], marginRight: 9 }} />
                                  <Text style={{ fontFamily: 'Outfit_600SemiBold', color: '#323338', fontSize: 12, flexShrink: 1 }} numberOfLines={2}>{item.name}</Text>
                                </View>
                                <Text style={{ fontFamily: 'Outfit_700Bold', color: '#181B34', fontSize: 11 }}>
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
                      style={{ backgroundColor: dashboardColors.surface, borderWidth: 1, borderColor: dashboardColors.border, borderRadius: 8, flex: insightView === 'organisations' ? 1.45 : 1, minWidth: 0, minHeight: 222, padding: 16 }}
                    >
                      <SectionHeader title="Participants by Team" action="Open Board" onAction={() => router.push('/(admin)/organisations' as any)} />
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', flex: 1, gap: 16, paddingTop: 10 }}>
                        <View style={{ width: 156, height: 156, alignItems: 'center', justifyContent: 'center' }}>
                          <Svg width={156} height={156} viewBox="0 0 148 148">
                            <Circle cx="74" cy="74" r="58" stroke="#ECEDF5" strokeWidth="16" fill="none" />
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
                                    strokeWidth="16"
                                    fill="none"
                                    strokeDasharray={dash}
                                    strokeDashoffset={-offset}
                                    strokeLinecap="butt"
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
                            <Text style={{ fontFamily: 'Outfit_700Bold', color: '#181B34', fontSize: 24 }}>{unitTotal.toLocaleString()}</Text>
                            <Text style={{ fontFamily: 'Outfit_400Regular', color: '#676879', fontSize: 11 }}>Total</Text>
                          </View>
                        </View>

                        <View style={{ flex: 1, minWidth: 150, gap: 9 }}>
                          {data.unitGraph.slice(0, 7).map((item, index) => {
                            const pct = unitTotal > 0 ? ((item.count / unitTotal) * 100).toFixed(1) : '0.0';
                            return (
                              <View key={item.id ?? item.name} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                                <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, minWidth: 0, paddingRight: 6 }}>
                                  <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: categoryChartColors[index % categoryChartColors.length], marginRight: 9 }} />
                                  <Text numberOfLines={2} style={{ fontFamily: 'Outfit_600SemiBold', color: '#323338', fontSize: 12, flexShrink: 1 }}>{item.name}</Text>
                                </View>
                                <Text style={{ fontFamily: 'Outfit_700Bold', color: '#181B34', fontSize: 11 }}>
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

            <Text style={{ textAlign: 'center', fontFamily: 'Outfit_400Regular', color: '#676879', fontSize: 12, marginTop: 28, marginBottom: 16 }}>
              © {new Date().getFullYear()} Festevent Work OS · {orgName}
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
            <View style={{ gap: 16 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 12, color: '#676879' }}>STATUS</Text>
                <WorkOsStatusCell label={drawerItem.statusLabel} color={drawerItem.statusColor} />
              </View>
              <View style={{ padding: 14, borderRadius: 8, backgroundColor: '#F6F7FB', borderWidth: 1, borderColor: '#E6E9EF' }}>
                <Text style={{ fontFamily: 'Outfit_700Bold', fontSize: 13, color: '#181B34', marginBottom: 4 }}>Board Summary</Text>
                <Text style={{ fontFamily: 'Outfit_400Regular', fontSize: 13, color: '#323338', lineHeight: 20 }}>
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
                  height: 42,
                  borderRadius: 6,
                  backgroundColor: '#0073EA',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Text style={{ color: '#FFFFFF', fontFamily: 'Outfit_700Bold', fontSize: 13.5 }}>
                  Open {drawerItem.label}
                </Text>
              </TouchableOpacity>
            </View>
          )}
        </WorkOsSlideOverDrawer>
      </View>
    </PageAccessControl>
  );
}
