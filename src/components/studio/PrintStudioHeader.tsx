import React from 'react';
import { Platform, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import {
  Award,
  CreditCard,
  FileSpreadsheet,
  IdCard,
  Image as ImageIcon,
  Palette,
  Printer,
} from 'lucide-react-native';
import { ui } from '@/constants/designSystem';

export type PrintStudioSection =
  | 'media-center'
  | 'poster-studio'
  | 'certificates'
  | 'id-cards'
  | 'chest-cards'
  | 'reports'
  | 'forms';

const STUDIO_NAV: {
  id: PrintStudioSection;
  label: string;
  route: string;
  Icon: React.ComponentType<{ size?: number; color?: string }>;
}[] = [
  { id: 'media-center', label: 'Media Center', route: '/(admin)/settings/leaderboard/media-center', Icon: ImageIcon },
  { id: 'poster-studio', label: 'Poster Studio', route: '/(admin)/settings/leaderboard/poster-studio', Icon: Palette },
  { id: 'certificates', label: 'Certificates', route: '/(admin)/certificates', Icon: Award },
  { id: 'id-cards', label: 'ID Cards', route: '/(admin)/id-cards', Icon: IdCard },
  { id: 'chest-cards', label: 'Chest Cards', route: '/(admin)/participants/chest-cards', Icon: CreditCard },
  { id: 'reports', label: 'Printouts', route: '/(admin)/reports', Icon: Printer },
  { id: 'forms', label: 'Forms & Sheets', route: '/(admin)/forms-exports', Icon: FileSpreadsheet },
];

interface PrintStudioHeaderProps {
  activeSection: PrintStudioSection;
  title: string;
  subtitle?: string;
  festivalName?: string | null;
  rightActions?: React.ReactNode;
}

export function PrintStudioHeader({
  activeSection,
  title,
  subtitle,
  festivalName,
  rightActions,
}: PrintStudioHeaderProps) {
  const router = useRouter();

  return (
    <View
      style={{
        backgroundColor: '#FFFFFF',
        borderBottomWidth: 1,
        borderBottomColor: '#E2E8F0',
      }}
    >
      {/* Top 3-zone Studio Bar */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 12,
          paddingHorizontal: Platform.OS === 'web' ? 20 : 14,
          paddingVertical: 12,
        }}
      >
        <View style={{ minWidth: 180, flexShrink: 1 }}>
          <Text
            style={{
              fontFamily: 'Outfit_700Bold',
              fontSize: 17,
              color: '#0F172A',
              letterSpacing: -0.2,
            }}
            numberOfLines={1}
          >
            {title}
          </Text>
          {(subtitle || festivalName) && (
            <Text
              style={{
                fontFamily: 'Outfit_400Regular',
                fontSize: 12,
                color: '#64748B',
                marginTop: 1,
              }}
              numberOfLines={1}
            >
              {[festivalName, subtitle].filter(Boolean).join(' · ')}
            </Text>
          )}
        </View>

        {rightActions ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            {rightActions}
          </View>
        ) : null}
      </View>

      {/* Single-line Studio Switcher Strip */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{
          paddingHorizontal: Platform.OS === 'web' ? 20 : 14,
          paddingBottom: 10,
          gap: 6,
          alignItems: 'center',
        }}
      >
        {STUDIO_NAV.map((item) => {
          const active = item.id === activeSection;
          const Icon = item.Icon;
          return (
            <TouchableOpacity
              key={item.id}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              onPress={() => {
                if (!active) router.push(item.route as any);
              }}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                paddingHorizontal: 12,
                paddingVertical: 7,
                borderRadius: 8,
                backgroundColor: active ? '#0F172A' : '#F8FAFC',
                borderWidth: 1,
                borderColor: active ? '#0F172A' : '#E2E8F0',
              }}
            >
              <Icon size={14} color={active ? '#FFFFFF' : ui.colors.textMuted} />
              <Text
                style={{
                  fontFamily: active ? 'Outfit_600SemiBold' : 'Outfit_500Medium',
                  fontSize: 12,
                  color: active ? '#FFFFFF' : '#334155',
                }}
              >
                {item.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );
}
