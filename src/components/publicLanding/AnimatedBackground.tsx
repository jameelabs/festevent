import React from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

export function AnimatedBackground() {
  return (
    <View style={[StyleSheet.absoluteFillObject, { backgroundColor: '#ECE7E8', overflow: 'hidden' }]}>
      <LinearGradient
        colors={['#ECE7E8', '#F2EDEE', '#ECE7E8']}
        locations={[0, 0.5, 1]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFillObject}
      />
      <View style={styles.mesh} />
      <View style={[styles.orb, { top: -160, right: -80, width: 420, height: 420, borderRadius: 210, backgroundColor: 'rgba(243,181,194,0.34)' }]} />
      <View style={[styles.orb, { bottom: -140, left: -120, width: 380, height: 380, borderRadius: 190, backgroundColor: 'rgba(11,112,184,0.10)' }]} />
      <View style={[styles.orb, { top: 240, left: '35%', width: 280, height: 280, borderRadius: 140, backgroundColor: 'rgba(12,139,105,0.08)' }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  orb: {
    position: 'absolute',
    ...Platform.select({
      web: { filter: 'blur(32px)' } as any,
      default: {},
    }),
  },
  mesh: {
    ...StyleSheet.absoluteFillObject,
    opacity: 0.45,
    backgroundImage:
      Platform.OS === 'web'
        ? 'linear-gradient(rgba(29,30,32,0.03) 1px, transparent 1px), linear-gradient(90deg, rgba(29,30,32,0.03) 1px, transparent 1px)'
        : undefined,
    backgroundSize: Platform.OS === 'web' ? '56px 56px' : undefined,
  } as any,
});
