import React, { useState } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
  type ViewStyle,
} from 'react-native';
import {
  ChevronDown,
  ChevronRight,
  Columns3,
  LayoutGrid,
  Plus,
  Search,
  Table2,
  X,
} from 'lucide-react-native';
import { Modal } from '@/components/ui/CoreModal';
import { coreAlpha, coreColor } from '@/constants/coreTheme';
import { useCoreAppearance } from '@/core/contexts/CoreAppearanceContext';
import { resolveToolTour } from '@/core/utils/toolTourCatalog';
import { getResponsiveDrawerWidth } from '@/core/utils/responsiveWidget';

export const WORKOS = {
  canvas: coreColor('#F5F5F7', 'background'),
  surface: coreColor('#FFFFFF', 'surface'),
  surfaceMuted: coreColor('#EFEFF4', 'surfaceMuted'),
  border: coreColor('#E5E5EA', 'border'),
  borderStrong: coreColor('#D1D1D6', 'borderStrong'),
  ink: coreColor('#1D1D1F', 'text'),
  text: coreColor('#1D1D1F', 'text'),
  muted: coreColor('#6E6E73', 'textMuted'),
  subtle: coreColor('#86868B', 'textSubtle'),
  blue: coreColor('#007AFF', 'primary'),
  blueHover: coreColor('#0062CC', 'primaryHover'),
  blueSoft: coreColor('#E8F2FF', 'primarySoft'),
  green: '#0C8B69',
  amber: '#F2A723',
  red: '#E85A28',
  sky: '#0B70B8',
  purple: '#6E38B8',
  slate: '#8E8E93',
} as const;

export type WorkOsStatusColor = 'green' | 'amber' | 'red' | 'blue' | 'sky' | 'purple' | 'slate';

export function getStatusBg(color: WorkOsStatusColor | string): string {
  switch (color) {
    case 'green':
    case 'approved':
    case 'done':
    case 'completed':
    case 'live':
    case 'ongoing':
    case 'published':
    case 'complete':
      return '#0C8B69';
    case 'amber':
    case 'pending':
    case 'working':
    case 'postponed':
    case 'open':
      return '#F2A723';
    case 'red':
    case 'rejected':
    case 'stuck':
    case 'urgent':
    case 'cancelled':
    case 'canceled':
      return '#E85A28';
    case 'blue':
    case 'scheduled':
      return '#007AFF';
    case 'sky':
      return '#0B70B8';
    case 'purple':
    case 'review':
      return '#6E38B8';
    default:
      return '#8E8E93';
  }
}

function getStatusPillTokens(color: WorkOsStatusColor | string, isDark: boolean) {
  const dot = getStatusBg(color);
  switch (dot) {
    case '#0C8B69':
      return {
        dot: isDark ? '#30D158' : '#0C8B69',
        bg: isDark ? 'rgba(48, 209, 88, 0.16)' : 'rgba(12, 139, 105, 0.11)',
        text: isDark ? '#5CE682' : '#086B50',
      };
    case '#F2A723':
      return {
        dot: isDark ? '#FFD60A' : '#D98A0C',
        bg: isDark ? 'rgba(255, 214, 10, 0.16)' : 'rgba(242, 167, 35, 0.15)',
        text: isDark ? '#FFE259' : '#945B00',
      };
    case '#E85A28':
      return {
        dot: isDark ? '#FF6961' : '#E85A28',
        bg: isDark ? 'rgba(255, 105, 97, 0.16)' : 'rgba(232, 90, 40, 0.12)',
        text: isDark ? '#FF8B84' : '#B83D12',
      };
    case '#007AFF':
      return {
        dot: isDark ? '#0A84FF' : '#007AFF',
        bg: isDark ? 'rgba(10, 132, 255, 0.18)' : 'rgba(0, 122, 255, 0.11)',
        text: isDark ? '#64B5FF' : '#0062CC',
      };
    case '#0B70B8':
      return {
        dot: isDark ? '#64D2FF' : '#0B70B8',
        bg: isDark ? 'rgba(100, 210, 255, 0.16)' : 'rgba(11, 112, 184, 0.11)',
        text: isDark ? '#8AE0FF' : '#085790',
      };
    case '#6E38B8':
      return {
        dot: isDark ? '#BF5AF2' : '#6E38B8',
        bg: isDark ? 'rgba(191, 90, 242, 0.16)' : 'rgba(110, 56, 184, 0.11)',
        text: isDark ? '#DA8FFF' : '#572996',
      };
    default:
      return {
        dot: isDark ? '#98989D' : '#8E8E93',
        bg: isDark ? 'rgba(142, 142, 147, 0.18)' : 'rgba(142, 142, 147, 0.13)',
        text: isDark ? '#C7C7CC' : '#58585D',
      };
  }
}

export type WorkOsViewTab = {
  id: string;
  label: string;
  icon?: 'table' | 'kanban' | 'cards';
};

export function WorkOsBoardHeader({
  title,
  description,
  boardId,
  members = ['AD', 'TL', 'JG'],
  views,
  activeView,
  onViewChange,
  searchQuery,
  onSearchChange,
  searchPlaceholder = 'Search items...',
  searchInputId,
  primaryActionLabel,
  primaryActionId,
  primaryActionDescription,
  onPrimaryAction,
  secondaryActions,
  filterBar,
  statusPill,
}: {
  title: string;
  description?: string;
  boardId?: string;
  members?: string[];
  views?: WorkOsViewTab[];
  activeView?: string;
  onViewChange?: (id: string) => void;
  searchQuery?: string;
  onSearchChange?: (q: string) => void;
  searchPlaceholder?: string;
  searchInputId?: string;
  primaryActionLabel?: string;
  primaryActionId?: string;
  primaryActionDescription?: string;
  onPrimaryAction?: () => void;
  secondaryActions?: React.ReactNode;
  filterBar?: React.ReactNode;
  statusPill?: React.ReactNode;
}) {
  const appearance = useCoreAppearance();
  const isDark = appearance?.isDark ?? false;
  const { width } = useWindowDimensions();
  const isPhone = width < 640;
  const avatarColors = ['#007AFF', '#0C8B69', '#F2A723', '#E85A28'];

  return (
    <View
      nativeID={boardId}
      {...(Platform.OS === 'web' ? ({ dataSet: { coreGlass: 'navigation' } } as any) : {})}
      style={[
        {
          backgroundColor: isDark ? 'rgba(28, 28, 30, 0.80)' : 'rgba(255, 255, 255, 0.78)',
          borderBottomWidth: 1,
          borderBottomColor: isDark ? 'rgba(255, 255, 255, 0.10)' : 'rgba(0, 0, 0, 0.06)',
          paddingHorizontal: isPhone ? 14 : 24,
          paddingTop: isPhone ? 14 : 18,
          paddingBottom: 14,
          zIndex: 15,
        },
        Platform.OS === 'web'
          ? ({
              position: 'sticky',
              top: 0,
              backdropFilter: 'blur(22px) saturate(180%)',
              WebkitBackdropFilter: 'blur(22px) saturate(180%)',
              boxShadow: isDark
                ? '0 1px 0 rgba(255, 255, 255, 0.06)'
                : '0 2px 14px rgba(0, 0, 0, 0.03)',
            } as any)
          : undefined,
      ]}
    >
      {/* Top Row: Apple Large Title + Avatar Stack + Actions */}
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
        <View style={{ flex: 1, minWidth: isPhone ? 180 : 220 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            {Platform.OS === 'web' ? (
              <h1
                style={{
                  margin: 0,
                  fontFamily: '-apple-system, BlinkMacSystemFont, "SF Pro Display", "Plus Jakarta Sans", sans-serif',
                  fontSize: isPhone ? 21 : 26,
                  fontWeight: 700,
                  letterSpacing: '-0.028em',
                  color: isDark ? '#F5F5F7' : '#1D1D1F',
                  lineHeight: isPhone ? '26px' : '32px',
                }}
              >
                {title}
              </h1>
            ) : (
              <Text
                accessibilityRole="header"
                style={{
                  fontFamily: 'Outfit_700Bold',
                  fontSize: isPhone ? 20 : 24,
                  letterSpacing: -0.6,
                  color: WORKOS.ink,
                }}
              >
                {title}
              </Text>
            )}
            {statusPill}
          </View>
          {description ? (
            <Text
              style={{
                fontFamily: 'Outfit_400Regular',
                fontSize: isPhone ? 12 : 13,
                color: WORKOS.muted,
                marginTop: 4,
              }}
            >
              {description}
            </Text>
          ) : null}
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          {/* Member Avatar Stack */}
          {members.length > 0 && (
            <View style={{ flexDirection: 'row', alignItems: 'center', marginRight: 2 }}>
              {members.slice(0, 4).map((initials, idx) => (
                <View
                  key={`${initials}-${idx}`}
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: 14,
                    backgroundColor: avatarColors[idx % avatarColors.length],
                    borderWidth: 2,
                    borderColor: isDark ? '#1C1C1E' : '#FFFFFF',
                    alignItems: 'center',
                    justifyContent: 'center',
                    marginLeft: idx === 0 ? 0 : -8,
                  }}
                >
                  <Text style={{ color: '#FFFFFF', fontSize: 10, fontFamily: 'Outfit_700Bold' }}>
                    {initials}
                  </Text>
                </View>
              ))}
            </View>
          )}
          {secondaryActions}
          {primaryActionLabel && onPrimaryAction ? (() => {
            const actionTour = resolveToolTour(primaryActionLabel, primaryActionDescription);
            return (
              <TouchableOpacity
                testID={primaryActionId}
                accessibilityRole="button"
                accessibilityLabel={primaryActionLabel}
                onPress={onPrimaryAction}
                activeOpacity={0.86}
                {...(Platform.OS === 'web'
                  ? ({
                      className: 'apple-pressable',
                      dataSet: {
                        tourTitle: actionTour.title,
                        tourDesc: primaryActionDescription || actionTour.description,
                        tourCategory: actionTour.category || 'Action',
                      },
                    } as any)
                  : {})}
                style={{
                  height: 36,
                  paddingHorizontal: 15,
                  borderRadius: 999,
                  backgroundColor: WORKOS.blue,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                  ...(Platform.OS === 'web'
                    ? ({ boxShadow: '0 2px 8px rgba(0, 122, 255, 0.24)' } as any)
                    : {}),
                }}
              >
                <Plus size={15} color="#FFFFFF" strokeWidth={2.5} />
                <Text style={{ color: '#FFFFFF', fontFamily: 'Outfit_600SemiBold', fontSize: 13 }}>
                  {primaryActionLabel}
                </Text>
              </TouchableOpacity>
            );
          })() : null}
        </View>
      </View>

      {/* Toolbar Row: iOS Segmented Control + Search Pill + Filters */}
      {((views && views.length > 0 && onViewChange) || onSearchChange || filterBar) ? (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            gap: 10,
            marginTop: 14,
          }}
        >
          {/* iOS Segmented Control */}
          {views && views.length > 0 && onViewChange ? (
            <View
              accessibilityRole="tablist"
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                backgroundColor: isDark ? 'rgba(118, 118, 128, 0.24)' : 'rgba(118, 118, 128, 0.12)',
                borderRadius: 12,
                padding: 3,
                gap: 2,
              }}
            >
              {views.map((view) => {
                const active = activeView === view.id;
                const Icon =
                  view.icon === 'kanban' ? Columns3 : view.icon === 'cards' ? LayoutGrid : Table2;
                const viewTour = resolveToolTour(view.label);
                return (
                  <TouchableOpacity
                    key={view.id}
                    testID={`view-tab-${view.id}`}
                    accessibilityRole="tab"
                    accessibilityLabel={`${view.label} view`}
                    accessibilityState={{ selected: active }}
                    onPress={() => onViewChange(view.id)}
                    activeOpacity={0.85}
                    {...(Platform.OS === 'web'
                      ? ({
                          dataSet: {
                            tourTitle: viewTour.title,
                            tourDesc: viewTour.description,
                            tourCategory: viewTour.category || 'View Mode',
                            ...(viewTour.shortcut ? { tourShortcut: viewTour.shortcut } : {}),
                          },
                        } as any)
                      : {})}
                    style={[
                      {
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 6,
                        paddingHorizontal: 13,
                        height: 30,
                        borderRadius: 9,
                        backgroundColor: active ? (isDark ? '#3A3A3C' : '#FFFFFF') : 'transparent',
                      },
                      active && Platform.OS === 'web'
                        ? ({
                            boxShadow: isDark
                              ? '0 1px 4px rgba(0, 0, 0, 0.45)'
                              : '0 1px 4px rgba(0, 0, 0, 0.12), 0 0 0 0.5px rgba(0, 0, 0, 0.04)',
                            transition: 'all 0.2s cubic-bezier(0.22, 1, 0.36, 1)',
                          } as any)
                        : active
                          ? { shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, elevation: 2 }
                          : undefined,
                    ]}
                  >
                    <Icon size={13.5} color={active ? (isDark ? '#F5F5F7' : '#1D1D1F') : (isDark ? '#AEAEB2' : '#6E6E73')} />
                    <Text
                      style={{
                        fontFamily: active ? 'Outfit_600SemiBold' : 'Outfit_500Medium',
                        fontSize: 12.5,
                        color: active ? (isDark ? '#F5F5F7' : '#1D1D1F') : (isDark ? '#AEAEB2' : '#6E6E73'),
                      }}
                    >
                      {view.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          ) : null}

          {/* Search + Filter Controls */}
          {(onSearchChange || filterBar) ? (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 8,
                flex: 1,
                justifyContent: !isPhone && views?.length ? 'flex-end' : 'flex-start',
                minWidth: isPhone ? '100%' : 200,
              }}
            >
              {onSearchChange ? (
                <View
                  style={{
                    height: 36,
                    minWidth: isPhone ? 0 : 180,
                    flex: 1,
                    maxWidth: isPhone ? '100%' : 320,
                    borderRadius: 12,
                    borderWidth: 1,
                    borderColor: isDark ? 'rgba(255, 255, 255, 0.10)' : 'rgba(0, 0, 0, 0.06)',
                    backgroundColor: isDark ? 'rgba(118, 118, 128, 0.18)' : 'rgba(118, 118, 128, 0.09)',
                    flexDirection: 'row',
                    alignItems: 'center',
                    paddingHorizontal: 11,
                    gap: 7,
                  }}
                >
                  <Search size={14.5} color={isDark ? '#AEAEB2' : '#6E6E73'} />
                  <TextInput
                    nativeID={searchInputId}
                    value={searchQuery}
                    onChangeText={onSearchChange}
                    placeholder={searchPlaceholder}
                    placeholderTextColor={isDark ? '#8E8E93' : '#86868B'}
                    style={{
                      flex: 1,
                      height: 34,
                      fontSize: 13,
                      color: isDark ? '#F5F5F7' : '#1D1D1F',
                      outlineStyle: 'none' as any,
                    }}
                  />
                  {searchQuery ? (
                    <TouchableOpacity
                      accessibilityRole="button"
                      accessibilityLabel="Clear search"
                      onPress={() => onSearchChange('')}
                      style={{
                        width: 18,
                        height: 18,
                        borderRadius: 9,
                        backgroundColor: isDark ? 'rgba(255,255,255,0.16)' : 'rgba(0,0,0,0.12)',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <X size={11} color={isDark ? '#F5F5F7' : '#1D1D1F'} />
                    </TouchableOpacity>
                  ) : Platform.OS === 'web' ? (
                    <View
                      style={{
                        paddingHorizontal: 6,
                        paddingVertical: 2,
                        borderRadius: 6,
                        backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.75)',
                        borderWidth: 1,
                        borderColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)',
                      }}
                    >
                      <Text style={{ fontSize: 10, fontFamily: 'Outfit_600SemiBold', color: isDark ? '#AEAEB2' : '#6E6E73' }}>
                        ⌘K
                      </Text>
                    </View>
                  ) : null}
                </View>
              ) : null}
              {filterBar}
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

export function WorkOsStatusCell({
  label,
  color,
  onPress,
  id,
  minWidth = 104,
  style,
}: {
  label: string;
  color: WorkOsStatusColor | string;
  onPress?: () => void;
  id?: string;
  minWidth?: number;
  style?: ViewStyle;
}) {
  const appearance = useCoreAppearance();
  const isDark = appearance?.isDark ?? false;
  const pill = getStatusPillTokens(color, isDark);

  const content = (
    <View
      nativeID={id}
      {...(Platform.OS === 'web' ? ({ className: 'workos-status-cell' } as any) : {})}
      style={[
        {
          minWidth,
          height: 30,
          paddingHorizontal: 11,
          backgroundColor: pill.bg,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 6,
          borderRadius: 999,
        },
        style,
      ]}
    >
      <View style={{ width: 6.5, height: 6.5, borderRadius: 4, backgroundColor: pill.dot }} />
      <Text
        numberOfLines={1}
        style={{
          color: pill.text,
          fontFamily: 'Outfit_600SemiBold',
          fontSize: 12,
          letterSpacing: 0.1,
          textAlign: 'center',
        }}
      >
        {label}
      </Text>
    </View>
  );

  if (onPress) {
    return (
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={`Status ${label}`}
        onPress={onPress}
        activeOpacity={0.82}
      >
        {content}
      </TouchableOpacity>
    );
  }
  return content;
}

export type StatusDistributionSegment = {
  label: string;
  count: number;
  color: string;
};

export function WorkOsSummaryBar({
  segments,
  total,
}: {
  segments: StatusDistributionSegment[];
  total: number;
}) {
  const appearance = useCoreAppearance();
  const isDark = appearance?.isDark ?? false;
  const { width } = useWindowDimensions();
  const isPhone = width < 640;
  if (total <= 0) return null;
  const nonZero = segments.filter((s) => s.count > 0);
  return (
    <View
      style={{
        flexDirection: isPhone ? 'column' : 'row',
        alignItems: isPhone ? 'stretch' : 'center',
        gap: isPhone ? 8 : 12,
        paddingHorizontal: isPhone ? 12 : 16,
        paddingVertical: 11,
        backgroundColor: isDark ? 'rgba(255, 255, 255, 0.025)' : 'rgba(245, 245, 247, 0.65)',
        borderTopWidth: 1,
        borderTopColor: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.06)',
      }}
    >
      <View
        accessibilityRole="progressbar"
        style={{
          flex: isPhone ? undefined : 1,
          width: isPhone ? '100%' : undefined,
          height: 7,
          borderRadius: 999,
          overflow: 'hidden',
          flexDirection: 'row',
          backgroundColor: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.06)',
          gap: 1.5,
        }}
      >
        {nonZero.map((seg) => (
          <View
            key={seg.label}
            style={{
              flex: seg.count / total,
              backgroundColor: seg.color,
              height: '100%',
              borderRadius: 999,
            }}
          />
        ))}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        {nonZero.map((seg) => (
          <View key={seg.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: seg.color }} />
            <Text
              style={{
                fontSize: 11.5,
                color: WORKOS.muted,
                fontFamily: 'Outfit_500Medium',
                ...(Platform.OS === 'web' ? ({ fontVariantNumeric: 'tabular-nums' } as any) : {}),
              }}
            >
              {seg.label} <Text style={{ fontFamily: 'Outfit_700Bold', color: WORKOS.ink }}>{seg.count}</Text>
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

export function WorkOsGroup({
  title,
  accentColor = '#007AFF',
  count,
  columns,
  children,
  summarySegments,
  defaultCollapsed = false,
  groupId,
}: {
  title: string;
  accentColor?: string;
  count?: number;
  columns?: { label: string; flex?: number; width?: number; align?: 'left' | 'center' | 'right' }[];
  children: React.ReactNode;
  summarySegments?: StatusDistributionSegment[];
  defaultCollapsed?: boolean;
  groupId?: string;
}) {
  const appearance = useCoreAppearance();
  const isDark = appearance?.isDark ?? false;
  const [collapsed, setCollapsed] = useState(defaultCollapsed);
  const totalCount =
    summarySegments?.reduce((acc, s) => acc + s.count, 0) ?? count ?? 0;

  return (
    <View nativeID={groupId} style={{ marginBottom: 24 }}>
      {/* Apple Section Disclosure Header */}
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityState={{ expanded: !collapsed }}
        onPress={() => setCollapsed((c) => !c)}
        activeOpacity={0.75}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          paddingVertical: 8,
          paddingHorizontal: 4,
          marginBottom: 4,
        }}
      >
        {collapsed ? (
          <ChevronRight size={16} color={WORKOS.muted} strokeWidth={2.3} />
        ) : (
          <ChevronDown size={16} color={WORKOS.muted} strokeWidth={2.3} />
        )}
        <View style={{ width: 9, height: 9, borderRadius: 4.5, backgroundColor: accentColor }} />
        <Text
          style={{
            fontFamily: 'Outfit_600SemiBold',
            fontSize: 16,
            letterSpacing: -0.2,
            color: WORKOS.ink,
          }}
        >
          {title}
        </Text>
        {typeof count === 'number' ? (
          <View
            style={{
              paddingHorizontal: 8,
              paddingVertical: 2,
              borderRadius: 999,
              backgroundColor: isDark ? 'rgba(255, 255, 255, 0.10)' : 'rgba(118, 118, 128, 0.12)',
            }}
          >
            <Text
              style={{
                fontSize: 11,
                fontFamily: 'Outfit_600SemiBold',
                color: WORKOS.muted,
                ...(Platform.OS === 'web' ? ({ fontVariantNumeric: 'tabular-nums' } as any) : {}),
              }}
            >
              {count}
            </Text>
          </View>
        ) : null}
      </TouchableOpacity>

      {/* Inset Grouped Card Container */}
      {!collapsed && (
        <View
          style={{
            backgroundColor: WORKOS.surface,
            borderRadius: 16,
            borderWidth: 1,
            borderColor: isDark ? 'rgba(255, 255, 255, 0.10)' : 'rgba(0, 0, 0, 0.06)',
            overflow: 'hidden',
            ...(Platform.OS === 'web'
              ? ({
                  boxShadow: isDark
                    ? '0 4px 20px rgba(0, 0, 0, 0.35)'
                    : '0 2px 12px rgba(0, 0, 0, 0.04)',
                } as any)
              : {
                  shadowColor: '#000',
                  shadowOpacity: 0.04,
                  shadowRadius: 12,
                  shadowOffset: { width: 0, height: 2 },
                  elevation: 2,
                }),
          }}
        >
          {/* Quiet Muted Uppercase Column Header */}
          {columns && columns.length > 0 && (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                backgroundColor: isDark ? 'rgba(255, 255, 255, 0.02)' : 'rgba(245, 245, 247, 0.55)',
                borderBottomWidth: 1,
                borderBottomColor: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.06)',
                paddingHorizontal: 16,
                minHeight: 36,
              }}
            >
              {columns.map((col, idx) => (
                <View
                  key={`${col.label}-${idx}`}
                  style={{
                    flex: col.width ? undefined : col.flex ?? 1,
                    width: col.width,
                    paddingHorizontal: 6,
                    alignItems:
                      col.align === 'center'
                        ? 'center'
                        : col.align === 'right'
                          ? 'flex-end'
                          : 'flex-start',
                  }}
                >
                  <Text
                    numberOfLines={1}
                    style={{
                      fontSize: 11,
                      fontFamily: 'Outfit_600SemiBold',
                      color: WORKOS.muted,
                      textTransform: 'uppercase',
                      letterSpacing: 0.6,
                    }}
                  >
                    {col.label}
                  </Text>
                </View>
              ))}
            </View>
          )}

          {/* Rows */}
          <View>{children}</View>

          {/* Summary Footer Distribution Bar */}
          {summarySegments && totalCount > 0 ? (
            <WorkOsSummaryBar segments={summarySegments} total={totalCount} />
          ) : null}
        </View>
      )}
    </View>
  );
}

export function WorkOsSlideOverDrawer({
  visible,
  title,
  subtitle,
  onClose,
  children,
}: {
  visible: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const appearance = useCoreAppearance();
  const isDark = appearance?.isDark ?? false;
  const { width } = useWindowDimensions();
  const isPhone = width < 640;
  const drawerWidth = getResponsiveDrawerWidth(width);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, flexDirection: 'row', justifyContent: 'flex-end' }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close details drawer"
          onPress={onClose}
          style={{
            position: 'absolute',
            top: 0,
            right: 0,
            bottom: 0,
            left: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.28)',
            ...(Platform.OS === 'web'
              ? ({ backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)' } as any)
              : {}),
          }}
        />
        <View
          accessibilityViewIsModal
          {...(Platform.OS === 'web' ? ({ dataSet: { coreGlass: 'sheet' } } as any) : {})}
          style={{
            width: drawerWidth,
            maxWidth: '100%',
            height: '100%',
            backgroundColor: isDark ? 'rgba(28, 28, 30, 0.94)' : 'rgba(255, 255, 255, 0.94)',
            borderLeftWidth: isPhone ? 0 : 1,
            borderLeftColor: isDark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(0, 0, 0, 0.08)',
            borderTopLeftRadius: isPhone ? 0 : 20,
            borderBottomLeftRadius: isPhone ? 0 : 20,
            overflow: 'hidden',
            ...(Platform.OS === 'web'
              ? ({
                  backdropFilter: 'blur(24px) saturate(180%)',
                  WebkitBackdropFilter: 'blur(24px) saturate(180%)',
                  boxShadow: '-12px 0 40px rgba(0, 0, 0, 0.16)',
                } as any)
              : {}),
          }}
        >
          <View
            style={{
              paddingHorizontal: isPhone ? 16 : 24,
              paddingVertical: isPhone ? 14 : 18,
              borderBottomWidth: 1,
              borderBottomColor: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.06)',
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
            }}
          >
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text
                numberOfLines={1}
                style={{
                  fontFamily: 'Outfit_700Bold',
                  fontSize: isPhone ? 17 : 19,
                  letterSpacing: -0.3,
                  color: WORKOS.ink,
                }}
              >
                {title}
              </Text>
              {subtitle ? (
                <Text
                  numberOfLines={1}
                  style={{ fontFamily: 'Outfit_400Regular', fontSize: 12.5, color: WORKOS.muted, marginTop: 2 }}
                >
                  {subtitle}
                </Text>
              ) : null}
            </View>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Close drawer"
              onPress={onClose}
              style={{
                width: 36,
                height: 36,
                borderRadius: 18,
                backgroundColor: isDark ? 'rgba(255, 255, 255, 0.10)' : 'rgba(118, 118, 128, 0.12)',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <X size={16} color={WORKOS.ink} />
            </TouchableOpacity>
          </View>
          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: isPhone ? 16 : 24 }}>
            {children}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
