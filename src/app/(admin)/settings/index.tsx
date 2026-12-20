import React, { useMemo, useState } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import {
  ArrowRight,
  Calculator,
  Calendar,
  KeyRound,
  ListMusic,
  Palette,
  Scale,
  Search,
  Sparkles,
  Tag,
  Trophy,
  Users,
  X,
} from 'lucide-react-native';
import { useFestival } from '@/core/hooks/useFestival';
import { useFestivalCategories } from '@/core/hooks/useFestivalCategories';
import { useGetLeaderboardSettings } from '@/core/hooks/useLeaderboardSettings';

type SettingsStudioItem = {
  id: string;
  title: string;
  subtitle: string;
  group: 'Festival Setup' | 'Scoring & Programs' | 'Publishing & Brand';
  route: string;
  accent: string;
  softBg: string;
  meta: string;
  icon: React.ComponentType<{ size?: number; color?: string; strokeWidth?: number }>;
};

export default function SettingsStudioHub() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const isPhone = width < 720;
  const isDesktop = width >= 1120;
  const [query, setQuery] = useState('');
  const [selectedGroup, setSelectedGroup] = useState<'All' | SettingsStudioItem['group']>('All');

  const { useActiveFestival, useItems } = useFestival();
  const { data: festival } = useActiveFestival();
  const { data: items = [] } = useItems(festival?.id);
  const { data: categories = [] } = useFestivalCategories(festival?.id, true);
  const { data: leaderboardSettings } = useGetLeaderboardSettings(festival?.id);

  const cards = useMemo<SettingsStudioItem[]>(() => {
    const festivalLabel = festival?.custom_name
      ? `${festival.custom_name}${festival.festival_year ? ` · ${festival.festival_year}` : ''}`
      : 'Configure active festival dates & details';
    const liveStatus = leaderboardSettings?.is_public_visible
      ? 'Public page is live'
      : 'Public page is currently paused';

    return [
      {
        id: 'calendar',
        title: 'Festival Calendar',
        subtitle: 'Active edition, dates, level, and festival schedule window.',
        group: 'Festival Setup',
        route: '/(admin)/settings/calendar',
        accent: '#4F46E5',
        softBg: '#EEF2FF',
        meta: festivalLabel,
        icon: Calendar,
      },
      {
        id: 'categories',
        title: 'Categories',
        subtitle: 'Manage Sub Junior, Junior, Senior, and custom competition divisions.',
        group: 'Festival Setup',
        route: '/(admin)/settings/categories',
        accent: '#0EA5E9',
        softBg: '#F0F9FF',
        meta: `${categories.length} active categories`,
        icon: Tag,
      },
      {
        id: 'items',
        title: 'Items & Programs',
        subtitle: 'Create and organize on-stage, off-stage, individual, and group events.',
        group: 'Scoring & Programs',
        route: '/(admin)/settings/items',
        accent: '#7C3AED',
        softBg: '#F5F3FF',
        meta: `${items.length} configured programs`,
        icon: ListMusic,
      },
      {
        id: 'points',
        title: 'Points & Grading',
        subtitle: 'Set 1st/2nd/3rd place points and A+/A/B/C grade thresholds.',
        group: 'Scoring & Programs',
        route: '/(admin)/settings/points',
        accent: '#059669',
        softBg: '#ECFDF5',
        meta: 'Automatic grade & rank calculation',
        icon: Calculator,
      },
      {
        id: 'scoring-rules',
        title: 'Scoring Rules',
        subtitle: 'Configure detailed judge criteria, tie-breakers, and evaluation rules.',
        group: 'Scoring & Programs',
        route: '/(admin)/settings/scoring-rules',
        accent: '#D97706',
        softBg: '#FFFBEB',
        meta: 'Rubric & tie-breaker templates',
        icon: Scale,
      },
      {
        id: 'leaderboard',
        title: 'Leaderboard & Public Publish',
        subtitle: 'Reconcile program tallies, control public visibility, and design posters.',
        group: 'Publishing & Brand',
        route: '/(admin)/settings/leaderboard/result-tally',
        accent: '#4F46E5',
        softBg: '#EEF2FF',
        meta: liveStatus,
        icon: Trophy,
      },
      {
        id: 'appearance',
        title: 'Brand & Appearance',
        subtitle: 'Customize festival colors, typography feel, and workspace theme.',
        group: 'Publishing & Brand',
        route: '/(admin)/settings/appearance',
        accent: '#EC4899',
        softBg: '#FDF2F8',
        meta: 'Visual identity & public theme',
        icon: Palette,
      },
      {
        id: 'team-leader-portal',
        title: 'Team Leader Portal',
        subtitle: 'Control team leader access, registration windows, and submissions.',
        group: 'Festival Setup',
        route: '/(admin)/settings/team-leader-portal',
        accent: '#0D9488',
        softBg: '#F0FDFA',
        meta: 'Unit & team coordinator controls',
        icon: Users,
      },
      {
        id: 'api-keys',
        title: 'API Keys & Integrations',
        subtitle: 'Manage workspace AI keys and external integration settings.',
        group: 'Publishing & Brand',
        route: '/(admin)/settings/api-keys',
        accent: '#475569',
        softBg: '#F1F5F9',
        meta: 'Connected services & credentials',
        icon: KeyRound,
      },
    ];
  }, [categories.length, festival, items.length, leaderboardSettings?.is_public_visible]);

  const filteredCards = useMemo(() => {
    const q = query.trim().toLowerCase();
    return cards.filter((card) => {
      if (selectedGroup !== 'All' && card.group !== selectedGroup) return false;
      if (!q) return true;
      return (
        card.title.toLowerCase().includes(q) ||
        card.subtitle.toLowerCase().includes(q) ||
        card.group.toLowerCase().includes(q) ||
        card.meta.toLowerCase().includes(q)
      );
    });
  }, [cards, query, selectedGroup]);

  const cardWidth = isDesktop ? '31.8%' : isPhone ? '100%' : '48.2%';
  const groups: Array<'All' | SettingsStudioItem['group']> = [
    'All',
    'Festival Setup',
    'Scoring & Programs',
    'Publishing & Brand',
  ];

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: '#F6F7FB' }}
      contentContainerStyle={{
        padding: isPhone ? 16 : 28,
        paddingBottom: 44,
        maxWidth: 1380,
        width: '100%',
        alignSelf: 'center',
        gap: 20,
      }}
    >
      {/* Bright Studio Hero */}
      <View
        testID="settings-studio-hero"
        style={{
          borderRadius: 22,
          paddingHorizontal: isPhone ? 18 : 30,
          paddingVertical: isPhone ? 20 : 28,
          backgroundColor: '#FFFFFF',
          borderWidth: 1,
          borderColor: '#E6E9F0',
          ...(Platform.OS === 'web'
            ? ({
                backgroundImage:
                  'linear-gradient(135deg, #EEF2FF 0%, #F5F3FF 52%, #FFFFFF 100%)',
                boxShadow: '0 6px 24px rgba(15, 23, 42, 0.04)',
              } as any)
            : {}),
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
          <View style={{ flex: 1, minWidth: 240 }}>
            <Text
              style={{
                fontFamily: 'Outfit_700Bold',
                fontSize: isPhone ? 22 : 28,
                color: '#111827',
                letterSpacing: -0.5,
              }}
            >
              Festival Settings Studio
            </Text>
            <Text
              style={{
                fontFamily: 'Outfit_400Regular',
                fontSize: 13.5,
                color: '#4B5563',
                marginTop: 4,
              }}
            >
              Configure your festival calendar, programs, points, team portal, and public publishing from one studio board.
            </Text>
          </View>
          <TouchableOpacity
            accessibilityRole="button"
            onPress={() => router.push('/(admin)/settings/leaderboard/poster-studio' as any)}
            style={{
              height: 40,
              paddingHorizontal: 16,
              borderRadius: 12,
              backgroundColor: '#4F46E5',
              flexDirection: 'row',
              alignItems: 'center',
              gap: 8,
            }}
          >
            <Sparkles size={15} color="#FFFFFF" />
            <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 13, color: '#FFFFFF' }}>
              Open Poster Studio
            </Text>
          </TouchableOpacity>
        </View>

        {/* Search + Group Filter */}
        <View style={{ marginTop: 18, flexDirection: isPhone ? 'column' : 'row', gap: 12, alignItems: isPhone ? 'stretch' : 'center' }}>
          <View
            style={{
              flex: 1,
              height: 44,
              borderRadius: 12,
              backgroundColor: '#FFFFFF',
              borderWidth: 1,
              borderColor: '#D8DEE9',
              flexDirection: 'row',
              alignItems: 'center',
              paddingHorizontal: 14,
              gap: 10,
            }}
          >
            <Search size={16} color="#6B7280" />
            <TextInput
              accessibilityLabel="Search festival settings"
              value={query}
              onChangeText={setQuery}
              placeholder="Search settings: calendar, categories, points, items, appearance..."
              placeholderTextColor="#9CA3AF"
              style={{
                flex: 1,
                fontFamily: 'Outfit_400Regular',
                fontSize: 13.5,
                color: '#111827',
                ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : {}),
              }}
            />
            {query.trim().length > 0 && (
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Clear settings search"
                onPress={() => setQuery('')}
                style={{ padding: 4 }}
              >
                <X size={15} color="#6B7280" />
              </TouchableOpacity>
            )}
          </View>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {groups.map((group) => {
              const active = selectedGroup === group;
              return (
                <TouchableOpacity
                  key={group}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => setSelectedGroup(group)}
                  style={{
                    height: 38,
                    paddingHorizontal: 14,
                    borderRadius: 10,
                    backgroundColor: active ? '#4F46E5' : '#FFFFFF',
                    borderWidth: 1,
                    borderColor: active ? '#4F46E5' : '#E6E9F0',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Text
                    style={{
                      fontFamily: active ? 'Outfit_600SemiBold' : 'Outfit_500Medium',
                      fontSize: 12.5,
                      color: active ? '#FFFFFF' : '#374151',
                    }}
                  >
                    {group}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
      </View>

      {/* Studio Cards Grid */}
      <View
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          gap: 16,
        }}
      >
        {filteredCards.map((card) => {
          const Icon = card.icon;
          return (
            <Pressable
              key={card.id}
              testID={`settings-card-${card.id}`}
              accessibilityRole="button"
              accessibilityLabel={`Open ${card.title}`}
              onPress={() => router.push(card.route as any)}
              style={({ hovered }: any) => ({
                width: cardWidth as any,
                flexGrow: isPhone ? 1 : 0,
                backgroundColor: '#FFFFFF',
                borderRadius: 18,
                borderWidth: 1,
                borderColor: hovered ? '#4F46E5' : '#E6E9F0',
                padding: 20,
                justifyContent: 'space-between',
                minHeight: 172,
                ...(Platform.OS === 'web'
                  ? ({
                      cursor: 'pointer',
                      transform: hovered ? [{ translateY: -2 }] : undefined,
                      transition: 'border-color 150ms ease, transform 150ms ease, box-shadow 150ms ease',
                      boxShadow: hovered
                        ? '0 10px 24px rgba(79, 70, 229, 0.10)'
                        : '0 2px 8px rgba(15, 23, 42, 0.03)',
                    } as any)
                  : {}),
              })}
            >
              <View>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
                  <View
                    style={{
                      width: 44,
                      height: 44,
                      borderRadius: 13,
                      backgroundColor: card.softBg,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Icon size={21} color={card.accent} strokeWidth={2} />
                  </View>
                  <Text
                    style={{
                      fontFamily: 'Outfit_500Medium',
                      fontSize: 11.5,
                      color: '#6B7280',
                    }}
                  >
                    {card.group}
                  </Text>
                </View>

                <Text
                  style={{
                    fontFamily: 'Outfit_700Bold',
                    fontSize: 16.5,
                    color: '#111827',
                    letterSpacing: -0.2,
                  }}
                >
                  {card.title}
                </Text>
                <Text
                  style={{
                    fontFamily: 'Outfit_400Regular',
                    fontSize: 13,
                    color: '#4B5563',
                    marginTop: 5,
                    lineHeight: 19,
                  }}
                >
                  {card.subtitle}
                </Text>
              </View>

              <View
                style={{
                  marginTop: 16,
                  paddingTop: 12,
                  borderTopWidth: 1,
                  borderTopColor: '#F1F5F9',
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                }}
              >
                <Text
                  numberOfLines={1}
                  style={{
                    flex: 1,
                    fontFamily: 'Outfit_600SemiBold',
                    fontSize: 12,
                    color: card.accent,
                  }}
                >
                  {card.meta}
                </Text>
                <ArrowRight size={15} color={card.accent} />
              </View>
            </Pressable>
          );
        })}
      </View>

      {filteredCards.length === 0 && (
        <View
          style={{
            backgroundColor: '#FFFFFF',
            borderRadius: 16,
            borderWidth: 1,
            borderColor: '#E6E9F0',
            padding: 32,
            alignItems: 'center',
            gap: 8,
          }}
        >
          <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 15, color: '#111827' }}>
            No matching settings found
          </Text>
          <Text style={{ fontFamily: 'Outfit_400Regular', fontSize: 13, color: '#6B7280' }}>
            Try another keyword or switch back to All categories.
          </Text>
        </View>
      )}
    </ScrollView>
  );
}
