import { Platform } from 'react-native';
import tokens from './coreThemeTokens.json';
import { legacyButtonColors } from './buttonTheme';
import { coreColor, CoreColor } from './coreTheme';

// Static StyleSheets can retain these CSS references: changing the scoped
// variables updates them without rebuilding styles or remounting screens.
const themedColors = Object.fromEntries(Object.entries({ ...tokens.legacy, ...legacyButtonColors }).map(([role, fallback]) => [role, coreColor(fallback, role as CoreColor)])) as Record<CoreColor, string>;

export const ui = {
  colors: { ...themedColors, destructive: themedColors.danger, destructiveSoft: themedColors.dangerSoft },
  radius: {
    sm: 6,
    md: 8,
    lg: 10,
    xl: 14,
  },
  shadow: Platform.select({
    web: {
      boxShadow: '0 4px 16px rgba(24, 27, 52, 0.06)',
    },
    default: {
      shadowColor: '#181B34',
      shadowOpacity: 0.06,
      shadowRadius: 12,
      shadowOffset: { width: 0, height: 4 },
      elevation: 3,
    },
  }) as any,
};
