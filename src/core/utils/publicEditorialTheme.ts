export interface TenantEditorialPalette {
  brand: string;
  brandDeep: string;
  brandSoft: string;
  brandInk: '#FFFFFF' | '#1B1A19';
  canvas: string;
  canvasAlt: string;
  surface: string;
  ink: string;
  inkMuted: string;
  border: string;
  yellow: string;
  lime: string;
  plum: string;
  plumSoft: string;
  heroStops: [string, string, string, string];
  bandStops: [string, string, string];
  footerStops: [string, string, string];
  heroGradientCss: string;
  bandGradientCss: string;
  footerGradientCss: string;
}

export const DEFAULT_EDITORIAL_BRAND = '#F06A8A';

export const EDITORIAL_IMAGES = {
  hero: '/images/editorial/festival-hero.jpg',
  stage: '/images/editorial/festival-stage.jpg',
  crowd: '/images/editorial/festival-crowd.jpg',
} as const;

export function normalizeHexColor(input?: string | null, fallback = DEFAULT_EDITORIAL_BRAND): string {
  if (!input || typeof input !== 'string') return fallback;
  const trimmed = input.trim();
  const shortMatch = /^#([0-9a-fA-F]{3})$/.exec(trimmed);
  if (shortMatch) {
    const [r, g, b] = shortMatch[1].split('');
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  const fullMatch = /^#([0-9a-fA-F]{6})$/.exec(trimmed);
  if (fullMatch) {
    return `#${fullMatch[1].toUpperCase()}`;
  }
  return fallback;
}

export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = normalizeHexColor(hex).slice(1);
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

export function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return `#${[clamp(r), clamp(g), clamp(b)]
    .map((v) => v.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase()}`;
}

export function mixHexColors(hexA: string, hexB: string, weightB: number): string {
  const w = Math.max(0, Math.min(1, weightB));
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  return rgbToHex(
    a.r + (b.r - a.r) * w,
    a.g + (b.g - a.g) * w,
    a.b + (b.b - a.b) * w,
  );
}

export function relativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const linear = [r, g, b].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

export function getContrastInk(bgHex: string): '#FFFFFF' | '#1B1A19' {
  return relativeLuminance(bgHex) > 0.44 ? '#1B1A19' : '#FFFFFF';
}

export function buildTenantEditorialPalette(siteAccentColor?: string | null): TenantEditorialPalette {
  const brand = normalizeHexColor(siteAccentColor, DEFAULT_EDITORIAL_BRAND);
  const brandDeep = mixHexColors(brand, '#1B1A19', 0.24);
  const brandSoft = mixHexColors(brand, '#FDF8F2', 0.84);
  const brandInk = getContrastInk(brand);

  // Blend tenant accent smoothly with the signature warm coral/marigold/lime/plum spectrum
  // so every tenant feels uniquely tinted while preserving the reference's sunny editorial glow.
  const heroStop1 = mixHexColors(brand, '#F26B8A', 0.32);
  const heroStop2 = mixHexColors(brand, '#F4B94B', 0.62);
  const heroStop3 = mixHexColors(brand, '#A6C93E', 0.72);
  const heroStop4 = mixHexColors(brand, '#8E5393', 0.56);

  const bandStop1 = mixHexColors(brand, '#D86A84', 0.45);
  const bandStop2 = mixHexColors(brand, '#E5A75E', 0.58);
  const bandStop3 = mixHexColors(brand, '#A7C64A', 0.68);

  const footerStop1 = '#FDF8F2';
  const footerStop2 = mixHexColors(brand, '#F5C4B8', 0.65);
  const footerStop3 = mixHexColors(brand, '#B8CE68', 0.68);

  return {
    brand,
    brandDeep,
    brandSoft,
    brandInk,
    canvas: '#FDF8F2',
    canvasAlt: '#F6EFE6',
    surface: '#FFFFFF',
    ink: '#1B1A19',
    inkMuted: '#5A5753',
    border: 'rgba(27, 26, 25, 0.09)',
    yellow: '#FCD919',
    lime: '#B1D577',
    plum: '#9A7BB5',
    plumSoft: '#EFE8F6',
    heroStops: [heroStop1, heroStop2, heroStop3, heroStop4],
    bandStops: [bandStop1, bandStop2, bandStop3],
    footerStops: [footerStop1, footerStop2, footerStop3],
    heroGradientCss: `linear-gradient(128deg, ${heroStop1} 0%, ${heroStop2} 44%, ${heroStop3} 78%, ${heroStop4} 100%)`,
    bandGradientCss: `linear-gradient(112deg, ${bandStop1} 0%, ${bandStop2} 54%, ${bandStop3} 100%)`,
    footerGradientCss: `linear-gradient(115deg, ${footerStop1} 0%, ${footerStop2} 55%, ${footerStop3} 100%)`,
  };
}
