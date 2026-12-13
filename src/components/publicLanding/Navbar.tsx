import React from 'react';
import { Platform, Text, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useRouter } from 'expo-router';
import { FesteventLogo } from '@/components/ui/FesteventLogo';

const navItems = [
  { label: 'Home', href: '/(public)' },
  { label: 'Leaderboard', href: '/(public)/leaderboard' },
  { label: 'Results', href: '/(public)/leaderboard' },
  { label: 'Schedule', href: '/(public)/leaderboard' },
];

export function Navbar() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const showMenu = width >= 768;

  return (
    <Animated.View
      entering={FadeInDown.duration(700).springify()}
      className="absolute left-0 right-0 top-4 z-20 items-center px-5 md:top-7"
    >
      <View
        className="h-16 flex-row items-center justify-between rounded-full border px-5"
        style={{
          width: '100%',
          maxWidth: 1180,
          backgroundColor: 'rgba(236, 231, 232, 0.78)',
          borderColor: 'rgba(29, 30, 32, 0.1)',
          ...Platform.select({
            web: {
              backdropFilter: 'blur(22px) saturate(180%)',
              WebkitBackdropFilter: 'blur(22px) saturate(180%)',
              boxShadow: '0 18px 44px -20px rgba(29,30,32,0.22), inset 0 1px 0 rgba(255,255,255,0.8)',
            },
            default: {},
          }),
        }}
      >
        <TouchableOpacity onPress={() => router.push('/(public)' as never)} activeOpacity={0.82} className="flex-row items-center">
          <FesteventLogo size={36} style={{ marginRight: 10 }} />
          <View>
            <View className="flex-row items-center gap-1.5">
              <Text style={{ color: '#1D1E20', fontSize: 15, fontWeight: '800', letterSpacing: -0.3 }}>
                festevent
              </Text>
              <View style={{ backgroundColor: '#F3B5C2', borderRadius: 999, paddingHorizontal: 7, paddingVertical: 1 }}>
                <Text style={{ color: '#1D1E20', fontSize: 9.5, fontWeight: '800' }}>JAMEE</Text>
              </View>
            </View>
            <Text style={{ color: '#5C5B5D', fontSize: 10, letterSpacing: 1.2, fontWeight: '700', textTransform: 'uppercase' }}>
              A JAMEE Labs Service
            </Text>
          </View>
        </TouchableOpacity>

        {showMenu ? (
          <View className="flex-row items-center gap-x-2">
            {navItems.map((item) => (
              <TouchableOpacity
                key={item.label}
                onPress={() => router.push(item.href as never)}
                activeOpacity={0.72}
                className="rounded-full px-4 py-2"
              >
                <Text style={{ color: '#1D1E20', fontSize: 13, fontWeight: '600' }}>
                  {item.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        ) : null}

        <View className="flex-row items-center rounded-full px-3 py-1.5" style={{ backgroundColor: '#1D1E20' }}>
          <View className="mr-2 h-2 w-2 rounded-full" style={{ backgroundColor: '#0C8B69' }} />
          <Text style={{ color: '#F4F0F0', fontSize: 11, letterSpacing: 1.4, fontWeight: '800', textTransform: 'uppercase' }}>
            Live
          </Text>
        </View>
      </View>
    </Animated.View>
  );
}
