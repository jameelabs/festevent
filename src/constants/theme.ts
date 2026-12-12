/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://reactnativeunistyles.vercel.app), etc.
 */

import { Platform } from 'react-native';

const tintColorLight = '#007AFF';
const tintColorDark = '#0A84FF';

export const Colors = {
 light: {
 text: '#1D1D1F',
 background: '#F5F5F7',
 tint: tintColorLight,
 icon: '#6E6E73',
 tabIconDefault: '#6E6E73',
 tabIconSelected: tintColorLight,
 },
 dark: {
 text: '#F5F5F7',
 background: '#000000',
 tint: tintColorDark,
 icon: '#AEAEB2',
 tabIconDefault: '#8E8E93',
 tabIconSelected: tintColorDark,
 },
};

export const Fonts = Platform.select({
 ios: {
 /** iOS `UIFontDescriptorSystemDesignDefault` */
 sans: 'system-ui',
 /** iOS `UIFontDescriptorSystemDesignSerif` */
 serif: 'ui-serif',
 /** iOS `UIFontDescriptorSystemDesignRounded` */
 rounded: 'ui-rounded',
 /** iOS `UIFontDescriptorSystemDesignMonospaced` */
 mono: 'ui-monospace',
 },
 default: {
 sans: 'normal',
 serif: 'serif',
 rounded: 'normal',
 mono: 'monospace',
 },
 web: {
 sans: "-apple-system, BlinkMacSystemFont, 'SF Pro Display', 'SF Pro Text', 'Plus Jakarta Sans', 'Inter', system-ui, sans-serif",
 serif: "New York, Georgia, 'Times New Roman', serif",
 rounded: "'SF Pro Rounded', -apple-system, BlinkMacSystemFont, 'Plus Jakarta Sans', sans-serif",
 mono: "SFMono-Regular, ui-monospace, Menlo, Monaco, Consolas, monospace",
 },
});
