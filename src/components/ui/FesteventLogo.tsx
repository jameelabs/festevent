import React from 'react';
import { View, type ViewStyle } from 'react-native';
import Svg, { Rect, Circle } from 'react-native-svg';

export type FesteventLogoProps = {
  size?: number;
  borderRadius?: number;
  style?: ViewStyle;
};

/**
 * Bespoke Festevent Work OS SVG brand mark:
 * Three angled geometric capsules + dot in signature Work OS colors (#E2445C, #FDAB3D, #00C875, #0073EA)
 * on a crisp white/bordered rounded badge.
 */
export function FesteventLogo({ size = 36, borderRadius, style }: FesteventLogoProps) {
  const radius = borderRadius ?? Math.round(size * 0.25);

  return (
    <View
      accessibilityLabel="Festevent logo"
      accessible
      style={[{
        width: size,
        height: size,
        borderRadius: radius,
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#E6E9EF',
        overflow: 'hidden',
        alignItems: 'center',
        justifyContent: 'center',
      }, style]}
    >
      <Svg width={size * 0.78} height={size * 0.78} viewBox="0 0 40 40" fill="none">
        {/* Coral Red angled bar */}
        <Rect
          x="5.5"
          y="10"
          width="7.2"
          height="21"
          rx="3.6"
          transform="rotate(24 9.1 20.5)"
          fill="#E2445C"
        />
        {/* Amber angled bar */}
        <Rect
          x="16.2"
          y="10"
          width="7.2"
          height="21"
          rx="3.6"
          transform="rotate(24 19.8 20.5)"
          fill="#FDAB3D"
        />
        {/* Emerald Green circle */}
        <Circle cx="30.5" cy="26.5" r="4.2" fill="#00C875" />
        {/* Royal Blue accent spark */}
        <Circle cx="30.8" cy="12.5" r="3.2" fill="#0073EA" />
      </Svg>
    </View>
  );
}
