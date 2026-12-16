import React from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

export const FESTIVAL_BAND_COLORS = ['#F06A8A', '#F48F6C', '#FCD919', '#B1D577', '#9A7BB5'] as const;

export const PUBLIC_GLASS_THEME = {
  bgDeep: '#FDF8F2',
  ink: '#1B1A19',
  inkMuted: '#5F5852',
  glassBg: 'rgba(255, 255, 255, 0.88)',
  glassBgStrong: '#FFFFFF',
  glassSurface: '#FFFFFF',
  glassBorder: 'rgba(27, 26, 25, 0.09)',
  glassBorderStrong: 'rgba(27, 26, 25, 0.16)',
  hairline: 'rgba(27, 26, 25, 0.08)',
  surfaceSubtle: '#F7EFE5',
  purple: '#9A7BB5',
  purpleSoft: 'rgba(154, 123, 181, 0.18)',
  purpleBorder: 'rgba(154, 123, 181, 0.34)',
  purpleText: '#583E72',
  red: '#F06A8A',
  redSoft: 'rgba(240, 106, 138, 0.14)',
  redBorder: 'rgba(240, 106, 138, 0.32)',
  redText: '#A82E4D',
  blue: '#9A7BB5',
  blueSoft: 'rgba(154, 123, 181, 0.14)',
  blueBorder: 'rgba(154, 123, 181, 0.3)',
  blueText: '#583E72',
  green: '#5D9C48',
  greenSoft: 'rgba(177, 213, 119, 0.34)',
  greenBorder: 'rgba(93, 156, 72, 0.32)',
  greenText: '#2E6220',
  amber: '#FCD919',
  amberSoft: 'rgba(252, 217, 25, 0.28)',
  amberBorder: 'rgba(232, 184, 0, 0.44)',
  amberText: '#6E5500',
  dangerText: '#B42318',
};

export const webGlassSurface = (blurPx = 20) =>
  Platform.OS === 'web'
    ? ({
        backdropFilter: `blur(${blurPx}px) saturate(150%)`,
        WebkitBackdropFilter: `blur(${blurPx}px) saturate(150%)`,
        boxShadow:
          '0 18px 42px -24px rgba(27, 26, 25, 0.16), 0 4px 12px -4px rgba(27, 26, 25, 0.05), inset 0 1px 0 rgba(255, 255, 255, 0.96)',
      } as any)
    : {};

export const webPrimaryGradient = Platform.OS === 'web'
  ? ({
      backgroundImage: 'linear-gradient(135deg, #1B1A19, #2E2B29)',
      boxShadow: '0 14px 28px -12px rgba(27, 26, 25, 0.36)',
    } as any)
  : { backgroundColor: '#1B1A19' };

export function FestivalAccentBar({ height = 5 }: { height?: number }) {
  return (
    <View style={{ height, width: '100%', flexDirection: 'row' }}>
      {FESTIVAL_BAND_COLORS.map((color) => (
        <View key={color} style={{ flex: 1, backgroundColor: color }} />
      ))}
    </View>
  );
}

export function getPublicRankBadgeStyle(rank: number | null) {
  if (rank === 1) {
    return {
      bg: { backgroundColor: '#FCD919' },
      borderColor: 'rgba(27, 26, 25, 0.12)',
      textColor: '#1B1A19',
    };
  }
  if (rank === 2) {
    return {
      bg: { backgroundColor: '#B1D577' },
      borderColor: 'rgba(27, 26, 25, 0.12)',
      textColor: '#1B1A19',
    };
  }
  if (rank === 3) {
    return {
      bg: { backgroundColor: '#9A7BB5' },
      borderColor: 'rgba(154, 123, 181, 0.5)',
      textColor: '#FFFFFF',
    };
  }
  return {
    bg: { backgroundColor: '#F7EFE5' },
    borderColor: 'rgba(27, 26, 25, 0.1)',
    textColor: '#1B1A19',
  };
}

const BG_COLORS = ['#FDF8F2', '#F7EFE5', '#FDF8F2', '#F7EFE5'] as const;
const BG_LOCATIONS = [0, 0.38, 0.72, 1] as const;

export function PublicGlassBackdrop({
  children,
  teamColorRgb,
}: {
  children: React.ReactNode;
  teamColorRgb?: string | null;
}) {
  return (
    <View style={styles.root}>
      <View pointerEvents="none" style={styles.atmosphereLayer}>
        <LinearGradient
          colors={BG_COLORS}
          locations={BG_LOCATIONS}
          style={StyleSheet.absoluteFillObject}
        />
        {Platform.OS === 'web' ? (
          teamColorRgb ? (
            <>
              <View
                style={
                  [
                    StyleSheet.absoluteFillObject,
                    {
                      backgroundImage: [
                        `radial-gradient(62% 48% at 10% 12%, rgba(${teamColorRgb}, 0.2) 0%, rgba(${teamColorRgb}, 0.05) 54%, transparent 80%)`,
                        `radial-gradient(58% 46% at 92% 18%, rgba(${teamColorRgb}, 0.14) 0%, rgba(${teamColorRgb}, 0.04) 52%, transparent 78%)`,
                        `radial-gradient(66% 52% at 52% 52%, rgba(${teamColorRgb}, 0.09) 0%, transparent 76%)`,
                        `radial-gradient(60% 48% at 16% 88%, rgba(${teamColorRgb}, 0.14) 0%, rgba(${teamColorRgb}, 0.04) 54%, transparent 80%)`,
                        `radial-gradient(62% 50% at 88% 86%, rgba(${teamColorRgb}, 0.16) 0%, rgba(${teamColorRgb}, 0.05) 54%, transparent 80%)`,
                      ].join(', '),
                    } as any,
                  ] as any
                }
              />
              <View
                style={
                  [
                    StyleSheet.absoluteFillObject,
                    {
                      backgroundColor: 'rgba(253, 248, 242, 0.6)',
                      backdropFilter: 'blur(24px) saturate(1.2)',
                      WebkitBackdropFilter: 'blur(24px) saturate(1.2)',
                    } as any,
                  ] as any
                }
              />
            </>
          ) : (
            <View
              style={
                [
                  StyleSheet.absoluteFillObject,
                  {
                    backgroundImage: [
                      'radial-gradient(52% 38% at 12% 8%, rgba(240, 106, 138, 0.18) 0%, transparent 72%)',
                      'radial-gradient(48% 34% at 88% 12%, rgba(177, 213, 119, 0.22) 0%, transparent 72%)',
                      'radial-gradient(46% 32% at 84% 86%, rgba(154, 123, 181, 0.16) 0%, transparent 72%)',
                      'radial-gradient(44% 30% at 14% 84%, rgba(252, 217, 25, 0.16) 0%, transparent 72%)',
                    ].join(', '),
                  } as any,
                ] as any
              }
            />
          )
        ) : teamColorRgb ? (
          <>
            <LinearGradient
              colors={[
                `rgba(${teamColorRgb}, 0.14)`,
                `rgba(${teamColorRgb}, 0.06)`,
                `rgba(${teamColorRgb}, 0.14)`,
              ]}
              locations={[0, 0.5, 1]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={StyleSheet.absoluteFillObject}
            />
            <View
              style={[
                StyleSheet.absoluteFillObject,
                { backgroundColor: 'rgba(253, 248, 242, 0.56)' },
              ]}
            />
          </>
        ) : (
          <>
            <View style={[styles.orb, styles.orbCoral]} />
            <View style={[styles.orb, styles.orbLime]} />
            <View style={[styles.orb, styles.orbPlum]} />
          </>
        )}
        <View style={styles.horizonLine} />
      </View>
      <View
        style={styles.contentLayer}
        {...(Platform.OS === 'web' ? { dataSet: { publicPortalReady: '1' } } : {})}
      >
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    minHeight: (Platform.OS === 'web' ? '100vh' : undefined) as any,
    backgroundColor: PUBLIC_GLASS_THEME.bgDeep,
    position: 'relative',
  },
  atmosphereLayer: {
    ...(Platform.OS === 'web'
      ? {
          position: 'fixed' as any,
          top: 0,
          right: 0,
          bottom: 0,
          left: 0,
          width: '100vw' as any,
          height: '100vh' as any,
        }
      : StyleSheet.absoluteFillObject),
    zIndex: 0,
    overflow: 'hidden',
  },
  orb: {
    position: 'absolute',
    borderRadius: 999,
  },
  orbCoral: {
    top: -120,
    left: '16%',
    width: 420,
    height: 420,
    backgroundColor: 'rgba(240, 106, 138, 0.14)',
  },
  orbLime: {
    top: 40,
    right: -120,
    width: 340,
    height: 340,
    backgroundColor: 'rgba(177, 213, 119, 0.18)',
  },
  orbPlum: {
    bottom: -140,
    left: -100,
    width: 380,
    height: 380,
    backgroundColor: 'rgba(154, 123, 181, 0.14)',
  },
  horizonLine: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    height: 4,
    ...(Platform.OS === 'web'
      ? ({
          backgroundImage:
            'linear-gradient(90deg, #F06A8A 0%, #F48F6C 28%, #FCD919 56%, #B1D577 80%, #9A7BB5 100%)',
        } as any)
      : { backgroundColor: '#F06A8A' }),
  },
  contentLayer: {
    flex: 1,
    zIndex: 1,
  },
});
