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
    sm: 8,
    md: 12,
    lg: 16,
    xl: 20,
  },
  shadow: Platform.select({
    web: {
      boxShadow: '0 2px 12px rgba(0, 0, 0, 0.045), 0 0 0 1px rgba(0, 0, 0, 0.03)',
    },
    default: {
      shadowColor: '#000000',
      shadowOpacity: 0.05,
      shadowRadius: 12,
      shadowOffset: { width: 0, height: 2 },
      elevation: 2,
    },
  }) as any,
};
