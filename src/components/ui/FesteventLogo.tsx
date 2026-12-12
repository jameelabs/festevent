import React from 'react';
import { View, type ViewStyle } from 'react-native';
import Svg, { Rect, Circle, Path } from 'react-native-svg';

export type FesteventLogoProps = {
  size?: number;
  borderRadius?: number;
  style?: ViewStyle;
};

/**
 * Swiss-Bauhaus / Joyse Festevent brand mark:
 * Chunky matte charcoal geometric 'f' (#1D1E20), blush pink circle badge (#F3B5C2),
 * frosted translucent wave ribbon, and 5-color Bauhaus spectrum accents on warm paper (#ECE7E8).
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
        backgroundColor: '#ECE7E8',
        borderWidth: 1,
        borderColor: 'rgba(29, 30, 32, 0.12)',
        overflow: 'hidden',
        alignItems: 'center',
        justifyContent: 'center',
      }, style]}
    >
      <Svg width={size * 0.84} height={size * 0.84} viewBox="0 0 40 40" fill="none">
        {/* Blush pink Joyse badge circle */}
        <Circle cx="26.2" cy="12.2" r="6.6" fill="#F3B5C2" />
        {/* Bauhaus spectrum micro-accents */}
        <Circle cx="16.5" cy="7.2" r="1.4" fill="#0B70B8" />
        <Path d="M8.5 14A4.6 4.6 0 0 1 13.1 9.4V11.9A2.1 2.1 0 0 0 11 14Z" fill="#0C8B69" />
        <Circle cx="8.2" cy="19.6" r="1.7" fill="#F2A723" />
        <Path d="M26.5 26A3.8 3.8 0 0 1 30.3 29.8H26.5Z" fill="#E85A28" />
        <Circle cx="23.5" cy="33.2" r="1.7" fill="#0B70B8" />
        <Rect x="28.5" y="16.8" width="4.4" height="1.2" rx="0.6" transform="rotate(-42 28.5 16.8)" fill="#F2A723" />
        {/* Chunky matte charcoal geometric 'f' */}
        <Path
          d="M21 9.5C17 9.5 14.6 11.9 14.6 15.9V17.4H11.9C11 17.4 10.3 18.1 10.3 19V20.6C10.3 21.5 11 22.2 11.9 22.2H14.6V32.4C14.6 33.3 15.3 34 16.2 34H19.1C20 34 20.7 33.3 20.7 32.4V22.2H24.3C25.2 22.2 25.9 21.5 25.9 20.6V19C25.9 18.1 25.2 17.4 24.3 17.4H20.7V15.9C20.7 14.6 21.4 14.1 22.9 14.1H25.1C26 14.1 26.7 13.4 26.7 12.5V10.9C26.7 10 26 9.5 25.1 9.5H21Z"
          fill="#1D1E20"
        />
        {/* Frosted glass wave ribbon */}
        <Path
          d="M8 28.2C12 23.6 17.2 23.6 21 27.1C24.8 30.6 29.8 30 32.8 25"
          stroke="#FFFFFF"
          strokeOpacity="0.78"
          strokeWidth="2.8"
          strokeLinecap="round"
        />
        <Path
          d="M8 28.2C12 23.6 17.2 23.6 21 27.1C24.8 30.6 29.8 30 32.8 25"
          stroke="#1D1E20"
          strokeOpacity="0.14"
          strokeWidth="0.45"
          strokeLinecap="round"
        />
      </Svg>
    </View>
  );
}
