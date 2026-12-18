/**
 * Pure hex color utilities for circular color pickers and hex inputs.
 */

export function isTransparentColor(raw?: string | null): boolean {
  const cleaned = String(raw ?? '').trim().toLowerCase();
  return cleaned === 'transparent' || cleaned === 'none' || cleaned === '#00000000' || cleaned === '#0000';
}

/**
 * Normalizes any valid hex color string (#RGB, #RRGGBB, #RRGGBBAA, or without #)
 * into a canonical uppercase #RRGGBB string suitable for <input type="color">.
 */
export function normalizePickerHex(raw?: string | null, fallback = '#000000'): string {
  const safeFallback = /^#[0-9A-Fa-f]{6}$/.test(fallback) ? fallback.toUpperCase() : '#000000';
  const cleaned = String(raw ?? '').trim();
  if (!cleaned || isTransparentColor(cleaned)) return safeFallback;

  const bare = cleaned.startsWith('#') ? cleaned.slice(1) : cleaned;
  if (/^[0-9A-Fa-f]{3}$/.test(bare)) {
    const expanded = bare
      .split('')
      .map((ch) => ch + ch)
      .join('')
      .toUpperCase();
    return `#${expanded}`;
  }
  if (/^[0-9A-Fa-f]{6}$/.test(bare)) {
    return `#${bare.toUpperCase()}`;
  }
  if (/^[0-9A-Fa-f]{8}$/.test(bare)) {
    return `#${bare.slice(0, 6).toUpperCase()}`;
  }

  return safeFallback;
}
