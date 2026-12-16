import React from 'react';
import { View, Text, StyleSheet } from 'react-native';

export function SahithyolsavLandingPage({
  page = 'landing',
  children,
}: {
  page?: 'landing' | 'schedule' | 'units' | 'items' | 'media';
  children?: React.ReactNode;
}) {
  return (
    <View style={styles.container}>
      <Text style={styles.label}>Festevent ({page})</Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FDF8F2',
    justifyContent: 'center',
    alignItems: 'center',
  },
  label: {
    color: '#1B1A19',
    fontWeight: '700',
  },
});
