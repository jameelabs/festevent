import React from 'react';
import { Platform, Text, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import Animated, { FadeInUp } from 'react-native-reanimated';
import { Megaphone, Trophy } from 'lucide-react-native';
import { useRouter } from 'expo-router';
import { DecorativeVisualPanel } from './DecorativeVisualPanel';
import { LiveBadge } from './LiveBadge';

export function HeroSection() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const isDesktop = width >= 1024;
  const isTablet = width >= 768;

  return (
    <View
      className="flex-1 justify-center pb-12"
      style={{
        width: '100%',
        maxWidth: 1180,
        alignSelf: 'center',
        paddingHorizontal: isDesktop ? 32 : 20,
        paddingTop: isDesktop ? 112 : 128,
        minHeight: isDesktop ? 730 : undefined,
        flexDirection: isDesktop ? 'row' : 'column',
        alignItems: isDesktop ? 'center' : 'stretch',
        columnGap: isDesktop ? 40 : 0,
      }}
    >
      <View style={{ width: isDesktop ? undefined : '100%', flex: isDesktop ? 1.04 : undefined, minWidth: 0 }}>
        <Animated.View entering={FadeInUp.duration(780).delay(90).springify()}>
          <LiveBadge />
        </Animated.View>

        <Animated.View entering={FadeInUp.duration(820).delay(170).springify()}>
          <Text style={{ color: '#0B70B8', fontSize: isTablet ? 14 : 13, letterSpacing: 2.8, fontWeight: '800', textTransform: 'uppercase' }}>
            FESTEVENT 2K26 · WORK OS
          </Text>
          <Text
            style={{
              marginTop: 8,
              color: '#1D1E20',
              fontSize: isDesktop ? 82 : isTablet ? 72 : 52,
              lineHeight: isDesktop ? 82 : isTablet ? 74 : 54,
              fontWeight: '800',
              letterSpacing: -2.4,
            }}
          >
            festevent
          </Text>
          <Text
            style={{
              marginTop: 10,
              color: '#1D1E20',
              fontSize: isDesktop ? 34 : isTablet ? 32 : 24,
              lineHeight: isDesktop ? 40 : isTablet ? 38 : 30,
              fontWeight: '800',
              letterSpacing: -0.6,
            }}
          >
            Live Results Portal
          </Text>
        </Animated.View>

        <Animated.View entering={FadeInUp.duration(850).delay(260).springify()}>
          <Text style={{ marginTop: 18, maxWidth: 620, color: '#5C5B5D', fontSize: isTablet ? 20 : 17, lineHeight: isTablet ? 30 : 26, fontWeight: '600' }}>
            Celebrating Talent. Inspiring Excellence.
          </Text>
          <Text style={{ marginTop: 10, maxWidth: 620, color: '#5C5B5D', fontSize: isTablet ? 15 : 14, lineHeight: 23 }}>
            A calm Swiss-Bauhaus gateway to live scores, published results, and the pulse of the 2026 festival.
          </Text>
        </Animated.View>

        <Animated.View entering={FadeInUp.duration(880).delay(340).springify()} className="mt-8 flex-row flex-wrap gap-3">
          <TouchableOpacity
            onPress={() => router.replace('/(public)/leaderboard' as never)}
            activeOpacity={0.84}
            className="flex-row items-center rounded-full px-7 py-4"
            style={{
              backgroundColor: '#1D1E20',
              minWidth: isTablet ? 230 : 200,
              ...Platform.select({
                web: { boxShadow: '0 16px 32px -14px rgba(29,30,32,0.45)' } as any,
                default: {},
              }),
            }}
          >
            <Trophy color="#F3B5C2" size={20} strokeWidth={2.3} />
            <Text style={{ marginLeft: 10, color: '#F4F0F0', fontSize: 14, letterSpacing: 0.6, fontWeight: '800' }}>
              View Leaderboard
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => router.replace('/(public)/leaderboard' as never)}
            activeOpacity={0.82}
            className="flex-row items-center rounded-full border px-6 py-4"
            style={{
              backgroundColor: 'rgba(255,255,255,0.75)',
              borderColor: 'rgba(29,30,32,0.16)',
              ...Platform.select({
                web: {
                  backdropFilter: 'blur(18px) saturate(160%)',
                } as any,
                default: {},
              }),
            }}
          >
            <Megaphone color="#0B70B8" size={20} strokeWidth={2.2} />
            <Text style={{ marginLeft: 10, color: '#1D1E20', fontSize: 14, letterSpacing: 0.6, fontWeight: '700' }}>
              Live Updates
            </Text>
          </TouchableOpacity>
        </Animated.View>
      </View>

      <View style={{ width: isDesktop ? undefined : '100%', flex: isDesktop ? 0.96 : undefined, minWidth: 0 }}>
        <DecorativeVisualPanel />
      </View>
    </View>
  );
}
