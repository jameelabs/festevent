import React from 'react';
import { Text, View } from 'react-native';
import { FesteventLogo } from './FesteventLogo';

interface SsfLogoProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  showText?: boolean;
}

export const SsfLogo: React.FC<SsfLogoProps> = ({ size = 'md', showText = true }) => {
  const sizes = { sm: 28, md: 40, lg: 56, xl: 72 };

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
      <FesteventLogo size={sizes[size]} />
      {showText && (
        <View style={{ marginLeft: 10, justifyContent: 'center' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Text
              style={{
                color: '#1D1E20',
                fontSize: size === 'sm' ? 14 : 16,
                fontWeight: '800',
                letterSpacing: -0.4,
                lineHeight: 19,
              }}
            >
              festevent
            </Text>
            <View
              style={{
                backgroundColor: '#F3B5C2',
                borderRadius: 999,
                paddingHorizontal: 6,
                paddingVertical: 1.5,
              }}
            >
              <Text style={{ color: '#1D1E20', fontSize: 9, fontWeight: '800', letterSpacing: 0.4 }}>
                26
              </Text>
            </View>
          </View>
          <View style={{ flexDirection: 'row', gap: 2, marginTop: 4 }}>
            {['#0B70B8', '#0C8B69', '#F2A723', '#E85A28', '#F3B5C2'].map((c) => (
              <View key={c} style={{ width: 10, height: 2.5, borderRadius: 2, backgroundColor: c }} />
            ))}
          </View>
        </View>
      )}
    </View>
  );
};
