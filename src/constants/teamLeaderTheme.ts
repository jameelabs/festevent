import { Platform } from 'react-native';
import { ui as shared } from './designSystem';
import { resolveButtonColors } from './buttonTheme';

/** SF system stack on web; Outfit loaded at startup on native. */
export const TEAM_FONT_FAMILY = Platform.OS === 'web'
  ? '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Plus Jakarta Sans", "Inter", "Noto Sans Malayalam", sans-serif'
  : 'Outfit_400Regular';

/** Team accents follow the team identity returned by the assigned portal context. */
export const TEAM_ACCENT_PALETTES = {
  'emerald': {
    name: 'Emerald House',
    primary: '#0C8B69', primaryHover: '#086B50', primaryStrong: '#086B50', primarySoft: '#E4F6F0',
    darkPrimary: '#30D158', darkPrimaryHover: '#6EE7B7', darkPrimaryStrong: '#30D158', darkPrimarySoft: 'rgba(48,209,88,0.18)',
  },
  'royal-blue': {
    name: 'Royal Blue House',
    primary: '#0B70B8', primaryHover: '#085790', primaryStrong: '#085790', primarySoft: '#E6F2FB',
    darkPrimary: '#64B5FF', darkPrimaryHover: '#93CFFF', darkPrimaryStrong: '#64B5FF', darkPrimarySoft: 'rgba(100,181,255,0.18)',
  },
  'amber': {
    name: 'Amber House',
    primary: '#806000', primaryHover: '#6B5000', primaryStrong: '#6B5000', primarySoft: '#FEF4DF',
    darkPrimary: '#F2A723', darkPrimaryHover: '#FFD60A', darkPrimaryStrong: '#F2A723', darkPrimarySoft: 'rgba(242,167,35,0.18)',
    darkOnPrimary: '#1D1D1F',
  },
  'crimson': {
    name: 'Crimson House',
    primary: '#B91C3B', primaryHover: '#9F1232', primaryStrong: '#9F1232', primarySoft: '#FCE7EC',
    darkPrimary: '#FDA4B8', darkPrimaryHover: '#FECDD7', darkPrimaryStrong: '#FDA4B8', darkPrimarySoft: 'rgba(253,164,184,0.18)',
  },
  'violet': {
    name: 'Violet House',
    primary: '#6D28D9', primaryHover: '#5B21B6', primaryStrong: '#5B21B6', primarySoft: '#F3E8FF',
    darkPrimary: '#C4B5FD', darkPrimaryHover: '#DDD6FE', darkPrimaryStrong: '#C4B5FD', darkPrimarySoft: 'rgba(196,181,253,0.18)',
  },
} as const;

export type TeamAccentPalette = keyof typeof TEAM_ACCENT_PALETTES;

/** Unknown or not-yet-loaded team identities keep the established tangerine coral accent. */
export function getTeamAccentPalette(teamName?: string | null): TeamAccentPalette | null {
  const key = (teamName ?? '').trim().toLocaleLowerCase().replace(/[^a-z0-9]/g, '');
  for (const [paletteKey, palette] of Object.entries(TEAM_ACCENT_PALETTES)) {
    if (palette.name.toLocaleLowerCase().replace(/[^a-z0-9]/g, '') === key) return paletteKey as TeamAccentPalette;
  }
  return null;
}

const lightColors = {
  background: '#F5F5F7', surface: '#FFFFFF', surfaceGlass: 'rgba(255,255,255,0.78)',
  surfaceMuted: '#EFEFF4', surfaceStrong: '#E5E5EA',
  text: '#1D1D1F', textMuted: '#6E6E73', textSubtle: '#86868B',
  border: 'rgba(0, 0, 0, 0.06)', borderStrong: 'rgba(0, 0, 0, 0.12)',
  primary: '#E85A28', primaryHover: '#C83E14', primaryStrong: '#C83E14', primarySoft: '#FDECE6', onPrimary: '#FFFFFF', navSelectedText: '#FFFFFF',
  navActive: '#1D1E20', navActiveText: '#E85A28',
  sidebar: 'rgba(255,255,255,0.78)', sidebarSoft: '#1D1E20', sidebarText: '#1D1D1F',
  success: '#0C8B69', successSoft: '#E4F6F0', warning: '#9A5700', warningSoft: '#FEF4DF',
  danger: '#C83E14', dangerSoft: '#FDECE6', info: '#007AFF', infoSoft: '#E8F2FF',
  overlay: 'rgba(0, 0, 0, 0.32)',
};

const darkColors = {
  background: '#000000', surface: '#1C1C1E', surfaceGlass: 'rgba(28,28,30,0.78)',
  surfaceMuted: '#2C2C2E', surfaceStrong: '#3A3A3C',
  text: '#F5F5F7', textMuted: '#AEAEB2', textSubtle: '#8E8E93',
  border: 'rgba(255, 255, 255, 0.10)', borderStrong: 'rgba(255, 255, 255, 0.18)',
  primary: '#FF6E3B', primaryHover: '#FF8A61', primaryStrong: '#E85A28', primarySoft: 'rgba(232,90,40,0.18)', onPrimary: '#FFFFFF', navSelectedText: '#FFFFFF',
  navActive: '#1C1C1E', navActiveText: '#FF8A61',
  sidebar: 'rgba(28,28,30,0.78)', sidebarSoft: '#2C2C2E', sidebarText: '#F5F5F7',
  success: '#30D158', successSoft: 'rgba(48,209,88,0.18)', warning: '#FFD60A', warningSoft: 'rgba(255,214,10,0.18)',
  danger: '#FF6961', dangerSoft: 'rgba(255,105,97,0.18)', info: '#0A84FF', infoSoft: 'rgba(10,132,255,0.18)',
  overlay: 'rgba(0, 0, 0, 0.65)',
};

export type TeamThemeMode = 'light' | 'dark';

export function createTeamUi(mode: TeamThemeMode, teamName?: string | null) {
  const paletteKey = getTeamAccentPalette(teamName);
  const palette = paletteKey ? TEAM_ACCENT_PALETTES[paletteKey] : null;
  const colors = mode === 'dark'
    ? { ...darkColors, ...(palette ? {
        primary: palette.darkPrimary,
        primaryHover: palette.darkPrimaryHover,
        primaryStrong: palette.darkPrimaryStrong,
        primarySoft: palette.darkPrimarySoft,
        onPrimary: 'darkOnPrimary' in palette ? palette.darkOnPrimary : '#1C1C1E',
        navSelectedText: 'darkOnPrimary' in palette ? palette.darkOnPrimary : '#1C1C1E',
        navActiveText: palette.darkPrimary,
      } : {}) }
    : { ...lightColors, ...(palette ? {
        primary: palette.primary,
        primaryHover: palette.primaryHover,
        primaryStrong: palette.primaryStrong,
        primarySoft: palette.primarySoft,
        onPrimary: '#FFFFFF',
        navSelectedText: '#FFFFFF',
        navActiveText: palette.primary,
      } : {}) };
  return {
    ...shared,
    fontFamily: TEAM_FONT_FAMILY,
    colors: { ...colors, ...resolveButtonColors({ ...colors, primary: colors.primaryStrong, primaryText: colors.primary }) },
    radius: { ...shared.radius, card: 18 },
    shadow: Platform.select({
      web: { boxShadow: mode === 'dark' ? '0 8px 28px rgba(0,0,0,0.36)' : '0 2px 14px rgba(0,0,0,0.045)' },
      default: {
        shadowColor: '#000000',
        shadowOpacity: mode === 'dark' ? 0.28 : 0.05,
        shadowRadius: mode === 'dark' ? 16 : 12,
        shadowOffset: { width: 0, height: 3 },
        elevation: mode === 'dark' ? 4 : 2,
      },
    }) as any,
  };
}

/** Static light tokens remain available to non-react consumers. Team UI uses useTeamUi(). */
export const teamUi = createTeamUi('light');

/** Phones and small tablets use the mobile composition. */
export const TEAM_DESKTOP_MIN_WIDTH = 768;
