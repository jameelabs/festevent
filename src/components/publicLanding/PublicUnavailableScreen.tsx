import React from 'react';
import { Link } from 'expo-router';
import { Platform, Text, View } from 'react-native';
import { FestivalAccentBar } from './PublicGlassBackdrop';
import { FesteventLogo } from '../ui/FesteventLogo';

export function PublicUnavailableScreen({ title = 'This public page is unavailable.', message }: { title?: string; message?: string }) {
  return (
    <View style={{ flex: 1, minHeight: Platform.OS === 'web' ? '100dvh' as any : undefined, backgroundColor: '#ECE7E8', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
      <View style={{ width: '100%', maxWidth: 460, backgroundColor: '#FFFFFF', borderColor: 'rgba(29, 30, 32, 0.12)', borderWidth: 1, borderRadius: 24, overflow: 'hidden', ...(Platform.OS === 'web' ? { boxShadow: '0 20px 50px -24px rgba(29, 30, 32, 0.22)' } as any : {}) }}>
        <FestivalAccentBar height={5} />
        <View style={{ padding: 26, gap: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <FesteventLogo size={36} borderRadius={10} />
            <View style={{ backgroundColor: '#F3B5C2', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 }}>
              <Text style={{ color: '#1D1E20', fontSize: 11, fontWeight: '800', letterSpacing: 0.8 }}>FESTEVENT 26</Text>
            </View>
          </View>
          <Text style={{ color: '#1D1E20', fontSize: 22, fontWeight: '800', letterSpacing: -0.4 }}>{title}</Text>
          <Text style={{ color: '#5C5B5D', fontSize: 14, lineHeight: 22 }}>{message || 'The festival administrator has disabled this section.'}</Text>
          <Link href="/(auth)/login" style={{ color: '#0B70B8', fontSize: 14, fontWeight: '700', marginTop: 8 }}>Admin sign in →</Link>
        </View>
      </View>
    </View>
  );
}
