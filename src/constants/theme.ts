/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://reactnativeunistyles.vercel.app), etc.
 */

import { Platform } from 'react-native';

const tintColorLight = '#0073EA';
const tintColorDark = '#579BFC';

export const Colors = {
 light: {
 text: '#181B34',
 background: '#F6F7FB',
 tint: tintColorLight,
 icon: '#676879',
 tabIconDefault: '#676879',
 tabIconSelected: tintColorLight,
 },
 dark: {
 text: '#F5F6F8',
 background: '#181B34',
 tint: tintColorDark,
 icon: '#C3C6D4',
 tabIconDefault: '#9699A6',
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
 sans: "'Figtree', 'Poppins', 'Outfit', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
 serif: "Georgia, 'Times New Roman', serif",
 rounded: "'Figtree', 'SF Pro Rounded', sans-serif",
 mono: "SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace",
 },
});
