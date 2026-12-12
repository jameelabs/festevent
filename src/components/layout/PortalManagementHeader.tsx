import React from 'react';
import { Text, View } from 'react-native';
import { ui } from '@/constants/designSystem';

export function PortalManagementHeader({ title, description }: { title: string; description: string }) {
  return <View style={{ gap: 4, marginBottom: 18 }}>
    <Text style={{ fontSize: 24, fontWeight: '700', letterSpacing: -0.6, color: ui.colors.text }}>{title}</Text>
    <Text style={{ fontSize: 13.5, color: ui.colors.textMuted }}>{description}</Text>
  </View>;
}
