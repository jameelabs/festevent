import React from 'react';
import { Platform, Text, useWindowDimensions, View } from 'react-native';
import Animated, { FadeInUp } from 'react-native-reanimated';
import { Activity, CalendarDays, Mic2, UsersRound } from 'lucide-react-native';
import type { IconComponent } from './types';

const stats: Array<{
  value: string;
  label: string;
  color: string;
  Icon: IconComponent;
}> = [
  { value: '120+', label: 'Events', color: '#0B70B8', Icon: Mic2 },
  { value: '40+', label: 'Stages', color: '#0C8B69', Icon: CalendarDays },
  { value: '2000+', label: 'Participants', color: '#F2A723', Icon: UsersRound },
  { value: 'LIVE', label: 'Updates', color: '#E85A28', Icon: Activity },
];

export function StatsSection() {
  const { width } = useWindowDimensions();
  const isDesktop = width >= 1024;
  const isTablet = width >= 768;

  return (
    <View className="w-full items-center px-5 pb-12 md:px-8">
      <View
        style={{
          width: '100%',
          maxWidth: 1180,
          alignSelf: 'center',
          flexDirection: 'row',
          flexWrap: 'wrap',
          gap: 16,
          paddingHorizontal: isDesktop ? 32 : 20,
        }}
      >
        {stats.map((stat, index) => (
          <Animated.View
            key={stat.label}
            entering={FadeInUp.duration(760).delay(120 + index * 80).springify()}
            className="overflow-hidden rounded-3xl border p-5"
            style={[
              {
                width: isDesktop ? undefined : isTablet ? '48%' : '100%',
                flex: isDesktop ? 1 : undefined,
                backgroundColor: 'rgba(255,255,255,0.78)',
                borderColor: 'rgba(29,30,32,0.1)',
              },
              Platform.select({
                web: {
                  backdropFilter: 'blur(20px) saturate(160%)',
                  boxShadow: '0 18px 40px -24px rgba(29,30,32,0.18), inset 0 1px 0 rgba(255,255,255,0.95)',
                } as any,
                default: {},
              }),
            ]}
          >
            <View className="flex-row items-center justify-between">
              <View className="h-12 w-12 items-center justify-center rounded-2xl" style={{ backgroundColor: stat.color }}>
                <stat.Icon color="#FFFFFF" size={23} strokeWidth={2.2} />
              </View>
              <View className="h-8 w-8 rounded-full" style={{ backgroundColor: '#F3B5C2', opacity: 0.7 }} />
            </View>
            <Text style={{ color: '#1D1E20', fontSize: 34, lineHeight: 38, fontWeight: '800', marginTop: 18, fontVariant: ['tabular-nums'] }}>
              {stat.value}
            </Text>
            <Text style={{ color: '#5C5B5D', fontSize: 12, letterSpacing: 1.6, fontWeight: '700', textTransform: 'uppercase', marginTop: 4 }}>
              {stat.label}
            </Text>
          </Animated.View>
        ))}
      </View>
    </View>
  );
}
