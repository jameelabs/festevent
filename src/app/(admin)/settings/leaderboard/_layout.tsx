import { coreColor, coreAlpha } from '@/constants/coreTheme';
import { ui } from "@/constants/designSystem";
import { FesteventLogo } from '@/components/ui/FesteventLogo';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../../../../core/config/apiClient';
import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Slot, useRouter, usePathname } from 'expo-router';
import {
  Activity,
  ArrowLeft,
  BarChart3,
  ClipboardCheck,
  Eye,
  Image,
  Download,
  ListFilter,
  Radio,
  ShieldCheck,
  Trophy,
  UserRound,
  Users,
  X,
  Zap,
} from 'lucide-react-native';
import { useAdminLeaderboard } from '../../../../core/hooks/useAdminLeaderboard';
import { useFestival } from '../../../../core/hooks/useFestival';
import { ItemResultsViewContext, type ItemResultsView } from '@/core/contexts/itemResultsViewContext';
import {
  useGetLeaderboardSettings,
} from '../../../../core/hooks/useLeaderboardSettings';
import { useResultVisibility } from '../../../../core/hooks/useResultVisibility';
import { useAuthStore } from '../../../../core/store/authStore';
import { LeaderboardRow } from '../../../../services/leaderboardService';

const colors = {
  navy: '#1E1B4B',
  blue: '#4F46E5',
  cyan: '#6366F1',
  teal: '#4F46E5',
  green: '#00854D',
  amber: '#D97706',
  bg: '#F6F7FB',
  card: '#FFFFFF',
  border: '#E6E9F0',
  text: '#111827',
  muted: '#6B7280',
  soft: '#EEF2FF',
};

const formatNumber = (value: number) => new Intl.NumberFormat('en-IN').format(value);

const formatDateTime = (value: string | null) => {
  if (!value) return 'Awaiting first publish';
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value));
};

const getDistrictLabel = (row: LeaderboardRow) => {
  if (row.organisation_type?.toLowerCase().includes('district')) return row.organisation_name;
  return 'Festevent District';
};

const Sidebar = ({
  compact,
  onClose,
  activeItem,
}: {
  compact: boolean;
  onClose?: () => void;
  activeItem: 'unit' | 'item' | 'result-tally' | 'individual' | 'poster' | 'media-center' | 'controls';
}) => {
  const router = useRouter();

  return (
    <LinearGradient colors={['#292F4C', '#1D223B']} style={styles.sidebar}>
      <View>
        <View style={styles.brandRow}>
          <View style={styles.logoMark}>
            <FesteventLogo size={42} borderRadius={12} />
          </View>
          {!compact && (
            <View style={{ flex: 1 }}>
              <Text style={styles.brandTitle}>Festevent</Text>
              <Text style={styles.brandYear}>Work OS</Text>
            </View>
          )}
          {onClose && (
            <TouchableOpacity onPress={onClose} style={styles.mobileClose}>
              <X size={18} color={coreColor("#D6F7FF", 'textMuted')} />
            </TouchableOpacity>
          )}
        </View>

        <View style={styles.navBlock}>
          <TouchableOpacity
            onPress={() => {
              router.push('/(admin)/settings/leaderboard/unit-rankings');
              onClose?.();
            }}
            style={[styles.navItem, activeItem === 'unit' && styles.navItemActive, compact && styles.navItemCompact]}
          >
            <BarChart3 size={20} color={ui.colors.onPrimary} />
            {!compact && <Text style={activeItem === 'unit' ? styles.navTextActive : styles.navTextInactive}>Unit Rankings</Text>}
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => {
              router.push('/(admin)/settings/leaderboard/controls');
              onClose?.();
            }}
            style={[styles.navItem, activeItem === 'controls' && styles.navItemActive, compact && styles.navItemCompact]}
          >
            <ShieldCheck size={20} color={ui.colors.onPrimary} />
            {!compact && <Text style={activeItem === 'controls' ? styles.navTextActive : styles.navTextInactive}>Leaderboard Controls</Text>}
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => {
              router.push('/(admin)/settings/leaderboard/item-results');
              onClose?.();
            }}
            style={[styles.navItem, activeItem === 'item' && styles.navItemActive, compact && styles.navItemCompact]}
          >
            <ListFilter size={20} color={ui.colors.onPrimary} />
            {!compact && <Text style={activeItem === 'item' ? styles.navTextActive : styles.navTextInactive}>Item Results</Text>}
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => {
              router.push('/(admin)/settings/leaderboard/result-tally');
              onClose?.();
            }}
            style={[styles.navItem, activeItem === 'result-tally' && styles.navItemActive, compact && styles.navItemCompact]}
          >
            <ClipboardCheck size={20} color={ui.colors.onPrimary} />
            {!compact && <Text style={activeItem === 'result-tally' ? styles.navTextActive : styles.navTextInactive}>Result Tally &amp; Publish</Text>}
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => {
              router.push('/(admin)/settings/leaderboard/individual-rankings');
              onClose?.();
            }}
            style={[styles.navItem, activeItem === 'individual' && styles.navItemActive, compact && styles.navItemCompact]}
          >
            <Users size={20} color={ui.colors.onPrimary} />
            {!compact && <Text style={activeItem === 'individual' ? styles.navTextActive : styles.navTextInactive}>Individual Rankings</Text>}
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => {
              router.push('/(admin)/settings/leaderboard/poster-studio');
              onClose?.();
            }}
            style={[styles.navItem, activeItem === 'poster' && styles.navItemActive, compact && styles.navItemCompact]}
          >
            <Image size={20} color={ui.colors.onPrimary} />
            {!compact && <Text style={activeItem === 'poster' ? styles.navTextActive : styles.navTextInactive}>Poster Studio</Text>}
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => {
              router.push('/(admin)/settings/leaderboard/media-center');
              onClose?.();
            }}
            style={[styles.navItem, activeItem === 'media-center' && styles.navItemActive, compact && styles.navItemCompact]}
          >
            <Download size={20} color={ui.colors.onPrimary} />
            {!compact && <Text style={activeItem === 'media-center' ? styles.navTextActive : styles.navTextInactive}>Media Center</Text>}
          </TouchableOpacity>
        </View>
      </View>

      <View style={[styles.profileBox, compact && styles.profileBoxCompact]}>
        <View style={styles.profileAvatar}>
          <UserRound size={18} color={colors.cyan} />
        </View>
        {!compact && (
          <View style={{ flex: 1 }}>
            <Text style={styles.profileName}>Festival Admin</Text>
            <Text style={styles.profileRole}>Leaderboard Control</Text>
          </View>
        )}
        {!compact && (
          <TouchableOpacity onPress={() => router.push('/(admin)/settings')}>
            <Text style={styles.profileLogout}>Back</Text>
          </TouchableOpacity>
        )}
      </View>
    </LinearGradient>
  );
};

const MetricCard = ({
  cardWidth,
  label,
  value,
  tone,
  icon,
  sub,
  valueColor,
}: {
  cardWidth: number | `${number}%`;
  label: string;
  value: string;
  tone: string;
  icon: React.ReactNode;
  sub?: string;
  valueColor?: string;
}) => (
  <View style={[styles.metricCard, { width: cardWidth, flexBasis: cardWidth }]}>
    <View style={styles.metricTop}>
      <View style={[styles.metricIcon, { backgroundColor: `${tone}14` }]}>{icon}</View>
      <Text style={styles.metricLabel}>{label}</Text>
    </View>
    <Text style={[styles.metricValue, valueColor ? { color: valueColor } : null]} numberOfLines={1}>{value}</Text>
    {sub && <Text style={styles.metricSub}>{sub}</Text>}
  </View>
);

export default function LeaderboardLayout() {
  const [itemResultsView, setItemResultsView] = useState<ItemResultsView>('cards');
  const router = useRouter();
  const pathname = usePathname();
  const { tenant_id, user } = useAuthStore();
  const { width } = useWindowDimensions();
  const isDesktop = width >= 1180;
  const isMobile = width < 760;

  const activeItem = useMemo(() => {
    if (pathname.includes('individual-rankings')) return 'individual';
    if (pathname.includes('result-tally')) return 'result-tally';
    if (pathname.includes('item-results')) return 'item';
    if (pathname.includes('poster-studio')) return 'poster';
    if (pathname.includes('media-center')) return 'media-center';
    if (pathname.includes('controls')) return 'controls';
    return 'unit';
  }, [pathname]);

  // Load active festival ID
  const { useActiveFestival } = useFestival();
  const { data: activeFestival } = useActiveFestival();
  const festivalId = activeFestival?.id;

  // Load database settings
  const { data: settings } = useGetLeaderboardSettings(festivalId);

  const isPublicVisible = settings?.is_public_visible ?? false;
  const { data: leaderboardData = [] } = useAdminLeaderboard(festivalId ? tenant_id : null, festivalId);
  const { results: festivalResults = [] } = useResultVisibility(festivalId ? tenant_id : null, festivalId);
  const coreItemCount = useQuery({
    queryKey: ['festival-results', tenant_id, festivalId, 'core-item-count', user?.id],
    enabled: !!user?.id && !!tenant_id && !!festivalId,
    queryFn: async () => {
      const { data, error } = await apiClient.rpc('admin_core_published_item_count', {
        p_tenant_id: tenant_id, p_festival_id: festivalId,
      });
      if (error) throw error;
      if (typeof data !== 'number' || !Number.isSafeInteger(data) || data < 0) throw new Error('Invalid item count');
      return data;
    },
  });

  const rows = useMemo(() => {
    return leaderboardData.map((row) => ({
      ...row,
      district: getDistrictLabel(row),
    }));
  }, [leaderboardData]);

  const latestUpdate = rows.reduce<string | null>((latest, row) => {
    if (!row.latest_published_at) return latest;
    if (!latest || new Date(row.latest_published_at) > new Date(latest)) return row.latest_published_at;
    return latest;
  }, null);

  const totalPoints = rows.reduce((sum, row) => sum + row.total_points, 0);
  const eventsCounted = rows.reduce((sum, row) => sum + row.result_count, 0);
  const totalWins = rows.reduce((sum, row) => sum + row.first_place_count, 0);

  const publicItemsCount = useMemo(() => {
    const publicItems = new Set<string>();
    festivalResults.forEach(r => {
      const status = String(r.result_status ?? 'published').trim().toLowerCase();
      if (
        r.item_id &&
        r.published === true &&
        r.public_visible === true &&
        (!status || status === 'published')
      ) {
        publicItems.add(r.item_id);
      }
    });
    return publicItems.size;
  }, [festivalResults]);


  const pageTitle = useMemo(() => {
    if (activeItem === 'individual') return 'Individual Rankings';
    if (activeItem === 'result-tally') return 'Result Tally & Publish';
    if (activeItem === 'item') return 'Item Results';
    if (activeItem === 'controls') return 'Leaderboard Controls';
    return 'Unit Rankings';
  }, [activeItem]);

  const contentMaxWidth = isDesktop ? undefined : 980;
  const metricCardWidth = isMobile ? 170 : Math.max(180, Math.min(260, Math.floor((width - 320) / 5)));

  return (
    <View style={styles.page}>
      <View style={[styles.main, (activeItem === 'poster' || activeItem === 'media-center') && { padding: 0, paddingHorizontal: 0, overflow: 'hidden' }]}>
        {activeItem === 'poster' || activeItem === 'media-center' ? (
          <Slot />
        ) : (
          <ScrollView contentContainerStyle={[styles.content, { maxWidth: contentMaxWidth }]}>
            <View style={styles.header}>
            <View style={styles.headerTitleWrap}>
              <TouchableOpacity onPress={() => router.push('/(admin)')} style={styles.menuButton}>
                <ArrowLeft size={21} color={colors.text} />
              </TouchableOpacity>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.eyebrow}>Leaderboard Studio</Text>
                <Text style={styles.pageTitle} numberOfLines={1}>{pageTitle}</Text>
              </View>
            </View>
            <View style={styles.headerActions}>
              {!isMobile && (
                <Text style={styles.updatedText}>Updated {formatDateTime(latestUpdate)}</Text>
              )}
              <TouchableOpacity
                testID="leaderboard-open-public-btn"
                accessibilityRole="button"
                onPress={() => router.push({
                  pathname: '/(public)/leaderboard',
                  params: { tenant_id: tenant_id ?? '' },
                } as any)}
                style={styles.previewButton}
              >
                <Eye size={16} color="#FFFFFF" />
                <Text style={styles.previewButtonText}>{isMobile ? 'Public' : 'Open Live Public Page'}</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Persistent Public Page Health & Studio Navigation Strip */}
          <View style={styles.studioHealthBar}>
            <View style={styles.healthStatusRow}>
              <View style={[styles.healthDot, { backgroundColor: isPublicVisible ? colors.green : colors.amber }]} />
              <Text style={[styles.healthStatusText, { color: isPublicVisible ? colors.green : colors.amber }]}>
                {isPublicVisible ? 'Public Page LIVE' : 'Public Page PAUSED'}
              </Text>
              <Text style={styles.healthMetaDivider}>·</Text>
              <Text style={styles.healthMetaText}>
                {formatNumber(publicItemsCount)} {publicItemsCount === 1 ? 'program' : 'programs'} visible to the public
              </Text>
            </View>
            {!isPublicVisible && (
              <TouchableOpacity
                accessibilityRole="button"
                onPress={() => router.push('/(admin)/settings/leaderboard/controls' as any)}
                style={styles.healthFixLink}
              >
                <Text style={styles.healthFixLinkText}>Turn on Public Visibility in Controls →</Text>
              </TouchableOpacity>
            )}
          </View>

          {/* Canva-Style Quick Studio Tabs (Desktop & Mobile) */}
          <View style={{ marginBottom: 16 }}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingRight: 16 }}>
              {[
                { key: 'result-tally', label: 'Result Tally & Publish', path: '/(admin)/settings/leaderboard/result-tally' },
                { key: 'unit', label: 'Unit Rankings', path: '/(admin)/settings/leaderboard/unit-rankings' },
                { key: 'item', label: 'Item Results', path: '/(admin)/settings/leaderboard/item-results' },
                { key: 'poster', label: 'Poster Studio', path: '/(admin)/settings/leaderboard/poster-studio' },
                { key: 'controls', label: 'Controls', path: '/(admin)/settings/leaderboard/controls' },
                { key: 'individual', label: 'Individual Rankings', path: '/(admin)/settings/leaderboard/individual-rankings' },
                { key: 'media-center', label: 'Media Center', path: '/(admin)/settings/leaderboard/media-center' },
              ].map((tab) => {
                const isActive = activeItem === tab.key;
                return (
                  <TouchableOpacity
                    key={tab.key}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isActive }}
                    onPress={() => router.push(tab.path as any)}
                    style={[styles.studioTab, isActive && styles.studioTabActive]}
                  >
                    <Text style={[styles.studioTabText, isActive && styles.studioTabTextActive]}>{tab.label}</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>

          {isMobile && (
            <Text style={[styles.updatedText, { marginTop: -8, marginBottom: 14 }]}>
              Updated {formatDateTime(latestUpdate)}
            </Text>
          )}

          {!(activeItem === 'item' && itemResultsView === 'table') && activeItem !== 'result-tally' && <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.metricsGrid}
          >
            <MetricCard
              cardWidth={metricCardWidth}
              label="Units Included"
              value={formatNumber(rows.length)}
              sub="Unit ranking only"
              tone={colors.cyan}
              icon={<ShieldCheck size={19} color={colors.cyan} />}
            />
            <MetricCard
              cardWidth={metricCardWidth}
              label="Total Points Distributed"
              value={formatNumber(totalPoints)}
              sub="Published results"
              tone={colors.teal}
              icon={<Zap size={19} color={coreColor(colors.teal, 'primaryText')} />}
            />
            <MetricCard
              cardWidth={metricCardWidth}
              label="Publicly Published"
              value={formatNumber(publicItemsCount)}
              sub="Items on public page"
              tone={ui.colors.danger}
              icon={<Trophy size={19} color={ui.colors.danger} />}
              valueColor={ui.colors.danger}
            />
            <MetricCard
              cardWidth={metricCardWidth}
              label="Leaderboard Status"
              value={isPublicVisible ? 'Active' : 'Paused'}
              sub="Public sync ready"
              tone={colors.green}
              icon={<Radio size={19} color={colors.green} />}
            />
            <MetricCard
              cardWidth={metricCardWidth}
              label="Core-published items"
              value={coreItemCount.data === undefined ? '—' : formatNumber(coreItemCount.data)}
              sub={coreItemCount.isError ? 'Count unavailable' : 'Published from core'}
              tone={colors.cyan}
              icon={<Activity size={19} color={colors.cyan} />}
            />
          </ScrollView>}

          {/* Mobile nav tabs consolidated into responsive studio tabs above */}

            {/* Renders unit-rankings, item-results, individual-rankings */}
            <ItemResultsViewContext.Provider value={{ view: itemResultsView, setView: setItemResultsView }}>
              <Slot />
            </ItemResultsViewContext.Provider>
          </ScrollView>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    backgroundColor: colors.bg,
    flexDirection: 'row',
  },
  sidebar: {
    width: 258,
    minHeight: '100%',
    paddingHorizontal: 18,
    paddingTop: 28,
    paddingBottom: 18,
    justifyContent: 'space-between',
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 34,
  },
  logoMark: {
    width: 46,
    height: 46,
    borderRadius: 14,
    backgroundColor: coreAlpha(coreColor('#16b8d9', 'overlay'), 0.22),
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: coreAlpha(coreColor('#ffffff', 'border'), 0.18),
  },
  brandTitle: {
    color: ui.colors.onPrimary,
    fontFamily: "Outfit_700Bold",
    fontSize: 18,
    lineHeight: 21,
  },
  brandYear: {
    color: coreColor('#9DEBFF', 'textMuted'),
    fontFamily: "Outfit_700Bold",
    fontSize: 11,
    textTransform: 'uppercase',
    letterSpacing: 1.2,
  },
  navBlock: {
    gap: 8,
  },
  navItem: {
    minHeight: 48,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    gap: 12,
  },
  navItemCompact: {
    justifyContent: 'center',
    paddingHorizontal: 0,
  },
  navItemActive: {
    backgroundColor: coreAlpha(coreColor('#16b8d9', 'overlay'), 0.22),
    borderWidth: 1,
    borderColor: coreAlpha(coreColor('#9debff', 'border'), 0.24),
  },
  navTextActive: {
    color: ui.colors.onPrimary,
    fontFamily: "Outfit_700Bold",
    fontSize: 14,
  },
  navTextInactive: {
    color: coreColor('#9DEBFF', 'textMuted'),
    fontFamily: "Outfit_700Bold",
    fontSize: 14,
    opacity: 0.85,
  },
  profileBox: {
    minHeight: 74,
    borderRadius: 18,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: coreAlpha(coreColor('#ffffff', 'overlay'), 0.08),
    borderWidth: 1,
    borderColor: coreAlpha(coreColor('#ffffff', 'border'), 0.12),
  },
  profileBoxCompact: {
    justifyContent: 'center',
  },
  profileAvatar: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: ui.colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileName: {
    color: ui.colors.onPrimary,
    fontFamily: "Outfit_700Bold",
    fontSize: 13,
  },
  profileRole: {
    color: coreColor('#B6EFFF', 'textMuted'),
    fontFamily: "Outfit_400Regular",
    fontSize: 11,
  },
  profileLogout: {
    color: coreColor('#9DEBFF', 'textMuted'),
    fontFamily: "Outfit_700Bold",
    fontSize: 11,
  },
  mobileClose: {
    width: 34,
    height: 34,
    borderRadius: 12,
    backgroundColor: coreAlpha(coreColor('#ffffff', 'overlay'), 0.08),
    alignItems: 'center',
    justifyContent: 'center',
  },
  main: {
    flex: 1,
  },
  content: {
    width: '100%',
    alignSelf: 'center',
    padding: 20,
    paddingBottom: 34,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 16,
    marginBottom: 20,
  },
  headerTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  menuButton: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: ui.colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  eyebrow: {
    color: coreColor(colors.teal, 'primaryText'),
    fontFamily: "Outfit_700Bold",
    fontSize: 11,
    textTransform: 'uppercase',
    letterSpacing: 1.4,
  },
  pageTitle: {
    color: colors.text,
    fontFamily: "Outfit_700Bold",
    fontSize: 24,
    lineHeight: 30,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  livePill: {
    height: 36,
    borderRadius: 18,
    backgroundColor: ui.colors.successSoft,
    borderWidth: 1,
    borderColor: coreColor('#BBF7D0', 'border'),
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.green,
  },
  liveText: {
    color: coreColor('#15803D', 'success'),
    fontFamily: "Outfit_700Bold",
    fontSize: 12,
  },
  updatedText: {
    color: colors.muted,
    fontFamily: "Outfit_400Regular",
    fontSize: 12,
  },
  previewButton: {
    height: 40,
    borderRadius: 12,
    backgroundColor: '#4F46E5',
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  previewButtonText: {
    color: '#FFFFFF',
    fontFamily: "Outfit_700Bold",
    fontSize: 12.5,
  },
  studioHealthBar: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E6E9F0',
    paddingHorizontal: 16,
    paddingVertical: 11,
    marginBottom: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 10,
  },
  healthStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  healthDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
  },
  healthStatusText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 13,
  },
  healthMetaDivider: {
    color: '#9CA3AF',
    fontFamily: 'Outfit_600SemiBold',
  },
  healthMetaText: {
    color: '#4B5563',
    fontFamily: 'Outfit_500Medium',
    fontSize: 12.5,
  },
  healthFixLink: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  healthFixLinkText: {
    color: '#B45309',
    fontFamily: 'Outfit_700Bold',
    fontSize: 12,
  },
  studioTab: {
    height: 38,
    paddingHorizontal: 14,
    borderRadius: 11,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E6E9F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  studioTabActive: {
    backgroundColor: '#4F46E5',
    borderColor: '#4F46E5',
  },
  studioTabText: {
    color: '#374151',
    fontFamily: 'Outfit_600SemiBold',
    fontSize: 12.5,
  },
  studioTabTextActive: {
    color: '#FFFFFF',
  },
  metricsGrid: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 16,
  },
  metricsGridWrap: {
    flexWrap: 'wrap',
  },
  metricsGridMobile: {
    paddingRight: 20,
  },
  metricCard: {
    flexGrow: 0,
    flexShrink: 0,
    minWidth: 180,
    backgroundColor: colors.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  metricTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  metricIcon: {
    width: 26,
    height: 26,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  metricLabel: {
    flex: 1,
    color: colors.muted,
    fontFamily: "Outfit_700Bold",
    fontSize: 11,
    textTransform: 'uppercase',
  },
  metricValue: {
    color: colors.text,
    fontFamily: "Outfit_700Bold",
    fontSize: 20,
    lineHeight: 25,
  },
  metricSub: {
    color: colors.muted,
    fontFamily: "Outfit_400Regular",
    fontSize: 11,
    marginTop: 1,
  },
  mobileNavTab: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
  },
  mobileNavTabActive: {
    backgroundColor: '#4F46E5',
    borderColor: '#4F46E5',
  },
  mobileNavText: {
    color: colors.muted,
    fontFamily: "Outfit_700Bold",
    fontSize: 13,
  },
  mobileNavTextActive: {
    color: '#FFFFFF',
  },
});
