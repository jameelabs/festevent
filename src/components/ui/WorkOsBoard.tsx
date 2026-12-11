import React, { useState } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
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
import { coreColor } from '@/constants/coreTheme';

export const WORKOS = {
  canvas: coreColor('#F6F7FB', 'background'),
  surface: coreColor('#FFFFFF', 'surface'),
  surfaceMuted: coreColor('#ECEDF5', 'surfaceMuted'),
  border: coreColor('#E6E9EF', 'border'),
  borderStrong: coreColor('#D0D4E4', 'borderStrong'),
  ink: coreColor('#181B34', 'text'),
  text: '#323338',
  muted: coreColor('#676879', 'textMuted'),
  subtle: coreColor('#9699A6', 'textSubtle'),
  blue: coreColor('#0073EA', 'primary'),
  blueHover: coreColor('#0060B9', 'primaryHover'),
  blueSoft: coreColor('#E5F1FD', 'primarySoft'),
  green: '#00C875',
  amber: '#FDAB3D',
  red: '#E2445C',
  sky: '#579BFC',
  purple: '#A25DDC',
  slate: '#C4C4C4',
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
      return '#00C875';
    case 'amber':
    case 'pending':
    case 'working':
    case 'postponed':
    case 'open':
      return '#FDAB3D';
    case 'red':
    case 'rejected':
    case 'stuck':
    case 'urgent':
    case 'cancelled':
    case 'canceled':
      return '#E2445C';
    case 'blue':
    case 'scheduled':
      return '#0073EA';
    case 'sky':
      return '#579BFC';
    case 'purple':
    case 'review':
      return '#A25DDC';
    default:
      return '#C4C4C4';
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
  onPrimaryAction?: () => void;
  secondaryActions?: React.ReactNode;
  filterBar?: React.ReactNode;
  statusPill?: React.ReactNode;
}) {
  const avatarColors = ['#0073EA', '#00C875', '#FDAB3D', '#A25DDC'];

  return (
    <View
      nativeID={boardId}
      style={[
        {
          backgroundColor: WORKOS.surface,
          borderBottomWidth: 1,
          borderBottomColor: WORKOS.border,
          paddingHorizontal: 24,
          paddingTop: 18,
          paddingBottom: 12,
          zIndex: 15,
        },
        Platform.OS === 'web'
          ? ({ position: 'sticky', top: 0, boxShadow: '0 2px 10px rgba(24, 27, 52, 0.04)' } as any)
          : undefined,
      ]}
    >
      {/* Top Row: H1 Title + Member Avatars + Actions */}
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <View style={{ flex: 1, minWidth: 220 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            {Platform.OS === 'web' ? (
              <h1
                style={{
                  margin: 0,
                  fontFamily: "'Poppins', 'Figtree', sans-serif",
                  fontSize: 24,
                  fontWeight: 700,
                  letterSpacing: -0.4,
                  color: '#181B34',
                  lineHeight: '30px',
                }}
              >
                {title}
              </h1>
            ) : (
              <Text
                accessibilityRole="header"
                style={{
                  fontFamily: 'Outfit_700Bold',
                  fontSize: 22,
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
                fontSize: 13,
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
            <View style={{ flexDirection: 'row', alignItems: 'center', marginRight: 4 }}>
              {members.slice(0, 4).map((initials, idx) => (
                <View
                  key={`${initials}-${idx}`}
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: 14,
                    backgroundColor: avatarColors[idx % avatarColors.length],
                    borderWidth: 2,
                    borderColor: '#FFFFFF',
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
          {primaryActionLabel && onPrimaryAction ? (
            <TouchableOpacity
              testID={primaryActionId}
              accessibilityRole="button"
              accessibilityLabel={primaryActionLabel}
              onPress={onPrimaryAction}
              activeOpacity={0.86}
              style={{
                height: 38,
                paddingHorizontal: 14,
                borderRadius: 6,
                backgroundColor: WORKOS.blue,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
              }}
            >
              <Plus size={16} color="#FFFFFF" strokeWidth={2.5} />
              <Text style={{ color: '#FFFFFF', fontFamily: 'Outfit_700Bold', fontSize: 13 }}>
                {primaryActionLabel}
              </Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </View>

      {/* View Switcher Tabs */}
      {views && views.length > 0 && onViewChange ? (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 4,
            marginTop: 14,
            borderBottomWidth: 1,
            borderBottomColor: WORKOS.border,
          }}
        >
          {views.map((view) => {
            const active = activeView === view.id;
            const Icon =
              view.icon === 'kanban' ? Columns3 : view.icon === 'cards' ? LayoutGrid : Table2;
            return (
              <TouchableOpacity
                key={view.id}
                testID={`view-tab-${view.id}`}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                onPress={() => onViewChange(view.id)}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                  paddingHorizontal: 12,
                  paddingVertical: 9,
                  borderBottomWidth: 2,
                  borderBottomColor: active ? '#0073EA' : 'transparent',
                }}
              >
                <Icon size={14} color={active ? '#0073EA' : '#676879'} />
                <Text
                  style={{
                    fontFamily: active ? 'Outfit_700Bold' : 'Outfit_500Medium',
                    fontSize: 13,
                    color: active ? '#0073EA' : '#676879',
                  }}
                >
                  {view.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      ) : null}

      {/* Search + Filter Controls Toolbar */}
      {(onSearchChange || filterBar) ? (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 8,
            marginTop: 12,
          }}
        >
          {onSearchChange ? (
            <View
              style={{
                height: 36,
                minWidth: 210,
                flex: 1,
                maxWidth: 320,
                borderRadius: 6,
                borderWidth: 1,
                borderColor: WORKOS.borderStrong,
                backgroundColor: WORKOS.surface,
                flexDirection: 'row',
                alignItems: 'center',
                paddingHorizontal: 10,
                gap: 7,
              }}
            >
              <Search size={15} color="#676879" />
              <TextInput
                nativeID={searchInputId}
                value={searchQuery}
                onChangeText={onSearchChange}
                placeholder={searchPlaceholder}
                placeholderTextColor="#9699A6"
                style={{
                  flex: 1,
                  height: 34,
                  fontSize: 13,
                  color: '#181B34',
                  outlineStyle: 'none' as any,
                }}
              />
              {searchQuery ? (
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel="Clear search"
                  onPress={() => onSearchChange('')}
                >
                  <X size={14} color="#676879" />
                </TouchableOpacity>
              ) : null}
            </View>
          ) : null}
          {filterBar}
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
  minWidth = 116,
  style,
}: {
  label: string;
  color: WorkOsStatusColor | string;
  onPress?: () => void;
  id?: string;
  minWidth?: number;
  style?: ViewStyle;
}) {
  const bg = getStatusBg(color);
  const content = (
    <View
      nativeID={id}
      {...(Platform.OS === 'web' ? ({ className: 'workos-status-cell' } as any) : {})}
      style={[
        {
          minWidth,
          height: 34,
          paddingHorizontal: 10,
          backgroundColor: bg,
          alignItems: 'center',
          justifyContent: 'center',
          borderRadius: 4,
        },
        style,
      ]}
    >
      <Text
        numberOfLines={1}
        style={{
          color: '#FFFFFF',
          fontFamily: 'Outfit_700Bold',
          fontSize: 12,
          letterSpacing: 0.2,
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
        activeOpacity={0.85}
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
  if (total <= 0) return null;
  const nonZero = segments.filter((s) => s.count > 0);
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingHorizontal: 14,
        paddingVertical: 10,
        backgroundColor: '#FAFBFD',
        borderTopWidth: 1,
        borderTopColor: '#E6E9EF',
      }}
    >
      <View
        accessibilityRole="progressbar"
        style={{
          flex: 1,
          height: 10,
          borderRadius: 5,
          overflow: 'hidden',
          flexDirection: 'row',
          backgroundColor: '#ECEDF5',
        }}
      >
        {nonZero.map((seg) => (
          <View
            key={seg.label}
            style={{
              flex: seg.count / total,
              backgroundColor: seg.color,
              height: '100%',
            }}
          />
        ))}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        {nonZero.map((seg) => (
          <View key={seg.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: seg.color }} />
            <Text style={{ fontSize: 11, color: '#676879', fontFamily: 'Outfit_600SemiBold' }}>
              {seg.label} {seg.count}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

export function WorkOsGroup({
  title,
  accentColor = '#0073EA',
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
  const [collapsed, setCollapsed] = useState(defaultCollapsed);
  const totalCount =
    summarySegments?.reduce((acc, s) => acc + s.count, 0) ?? count ?? 0;

  return (
    <View nativeID={groupId} style={{ marginBottom: 22 }}>
      {/* Group Title Header */}
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityState={{ expanded: !collapsed }}
        onPress={() => setCollapsed((c) => !c)}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          paddingVertical: 8,
          paddingHorizontal: 4,
        }}
      >
        {collapsed ? (
          <ChevronRight size={17} color={accentColor} strokeWidth={2.5} />
        ) : (
          <ChevronDown size={17} color={accentColor} strokeWidth={2.5} />
        )}
        <Text
          style={{
            fontFamily: 'Outfit_700Bold',
            fontSize: 16,
            color: accentColor,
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
              backgroundColor: '#ECEDF5',
            }}
          >
            <Text style={{ fontSize: 11, fontFamily: 'Outfit_700Bold', color: '#676879' }}>
              {count}
            </Text>
          </View>
        ) : null}
      </TouchableOpacity>

      {!collapsed && (
        <View
          style={{
            backgroundColor: WORKOS.surface,
            borderRadius: 8,
            borderWidth: 1,
            borderColor: WORKOS.border,
            borderLeftWidth: 5,
            borderLeftColor: accentColor,
            overflow: 'hidden',
          }}
        >
          {/* Sticky Table Column Header */}
          {columns && columns.length > 0 && (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                backgroundColor: '#FAFBFD',
                borderBottomWidth: 1,
                borderBottomColor: WORKOS.border,
                paddingHorizontal: 14,
                minHeight: 38,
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
                      fontSize: 11.5,
                      fontFamily: 'Outfit_700Bold',
                      color: '#676879',
                      textTransform: 'uppercase',
                      letterSpacing: 0.4,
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
            backgroundColor: 'rgba(24, 27, 52, 0.36)',
          }}
        />
        <View
          accessibilityViewIsModal
          style={{
            width: '100%',
            maxWidth: 480,
            height: '100%',
            backgroundColor: '#FFFFFF',
            borderLeftWidth: 1,
            borderLeftColor: '#E6E9EF',
            ...(Platform.OS === 'web'
              ? ({ boxShadow: '-8px 0 32px rgba(24, 27, 52, 0.14)' } as any)
              : {}),
          }}
        >
          <View
            style={{
              paddingHorizontal: 20,
              paddingVertical: 16,
              borderBottomWidth: 1,
              borderBottomColor: '#E6E9EF',
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
            }}
          >
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text
                numberOfLines={1}
                style={{ fontFamily: 'Outfit_700Bold', fontSize: 18, color: '#181B34' }}
              >
                {title}
              </Text>
              {subtitle ? (
                <Text
                  numberOfLines={1}
                  style={{ fontFamily: 'Outfit_400Regular', fontSize: 12, color: '#676879', marginTop: 2 }}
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
                width: 34,
                height: 34,
                borderRadius: 6,
                backgroundColor: '#ECEDF5',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <X size={18} color="#323338" />
            </TouchableOpacity>
          </View>
          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 20 }}>
            {children}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
