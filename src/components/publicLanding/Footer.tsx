import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';

export function Footer() {
  const router = useRouter();

  return (
    <View className="w-full items-center px-5 pb-7">
      <TouchableOpacity
        onPress={() => router.push('/login' as never)}
        activeOpacity={0.72}
        className="rounded-full px-5 py-2.5"
        style={{ backgroundColor: 'rgba(29,30,32,0.08)' }}
      >
        <Text style={{ color: '#1D1E20', fontSize: 12, fontWeight: '700' }}>
          Staff Login →
        </Text>
      </TouchableOpacity>
    </View>
  );
}
