import React from 'react';
import { Platform, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { FadeInRight } from 'react-native-reanimated';

const tileData = [
  { color: '#0B70B8', pattern: '✦', wide: true },
  { color: '#0C8B69', pattern: '◎' },
  { color: '#F2A723', pattern: '≋', wide: true },
  { color: '#E85A28', pattern: '▾' },
  { color: '#F3B5C2', pattern: '●', darkText: true },
];

export function DecorativeVisualPanel() {
  const { width } = useWindowDimensions();
  const isDesktop = width >= 1024;

  return (
    <Animated.View
      entering={FadeInRight.duration(900).delay(220).springify()}
      className="relative self-center"
      style={{ width: '100%', maxWidth: isDesktop ? 500 : 520, marginTop: isDesktop ? 0 : 48 }}
    >
      <View
        className="relative overflow-hidden rounded-[32px] border p-7"
        style={[
          styles.cardContainer,
          Platform.OS === 'web'
            ? ({
                boxShadow: '0 30px 72px -28px rgba(29,30,32,0.42)',
              } as any)
            : null,
        ]}
      >
        <View style={styles.pinkCircle} />
        <View style={styles.blueOrb} />

        <View style={styles.tileGrid}>
          {tileData.map((tile, idx) => (
            <View
              key={idx}
              style={[
                styles.tile,
                {
                  width: tile.wide ? '36%' : '22%',
                  backgroundColor: tile.color,
                },
              ]}
            >
              <Text style={{ fontSize: 22, fontWeight: '800', color: tile.darkText ? '#1D1E20' : '#F4F0F0' }}>
                {tile.pattern}
              </Text>
            </View>
          ))}
        </View>

        <View style={styles.posterTitleWrap}>
          <Text
            style={{
              color: '#F4F0F0',
              fontSize: isDesktop ? 52 : 42,
              lineHeight: isDesktop ? 54 : 44,
              fontWeight: '800',
              letterSpacing: -1.6,
            }}
          >
            festevent
          </Text>
          <View style={styles.spectrumBar}>
            {['#0B70B8', '#0C8B69', '#F2A723', '#E85A28', '#F3B5C2'].map((c) => (
              <View key={c} style={{ flex: 1, height: 5, borderRadius: 99, backgroundColor: c }} />
            ))}
          </View>
        </View>

        <View style={styles.yearBadge}>
          <Text style={{ color: '#1D1E20', fontSize: 15, fontWeight: '800' }}>2026</Text>
        </View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  cardContainer: {
    width: '100%',
    height: 420,
    backgroundColor: '#1D1E20',
    borderColor: '#2A2B2E',
  },
  pinkCircle: {
    position: 'absolute',
    right: -40,
    top: -40,
    width: 190,
    height: 190,
    borderRadius: 95,
    backgroundColor: '#F3B5C2',
    opacity: 0.9,
  },
  blueOrb: {
    position: 'absolute',
    left: -50,
    top: -50,
    width: 170,
    height: 170,
    borderRadius: 85,
    backgroundColor: '#0B70B8',
    opacity: 0.25,
  },
  tileGrid: {
    position: 'absolute',
    left: 28,
    right: 28,
    top: '36%',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  tile: {
    height: 58,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  posterTitleWrap: {
    position: 'absolute',
    left: 28,
    right: 28,
    bottom: 28,
  },
  spectrumBar: {
    flexDirection: 'row',
    gap: 5,
    marginTop: 10,
    width: '78%',
  },
  yearBadge: {
    position: 'absolute',
    right: 28,
    top: 28,
    borderRadius: 999,
    backgroundColor: '#F3B5C2',
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
});
