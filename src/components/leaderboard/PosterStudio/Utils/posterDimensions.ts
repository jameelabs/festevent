import type { LayerData } from '../Stores/layerStore';

export type PosterDimensionCategory = 'instagram' | 'other';

export interface PosterDimensionPreset {
  id: string;
  label: string;
  shortLabel: string;
  aspectRatio: string;
  width: number;
  height: number;
  category: PosterDimensionCategory;
  description: string;
}

export const INSTAGRAM_POSTER_PRESETS: readonly PosterDimensionPreset[] = [
  {
    id: 'ig-tall-3-4',
    label: 'Instagram Tall Feed',
    shortLabel: 'IG 3:4',
    aspectRatio: '3:4',
    width: 1080,
    height: 1440,
    category: 'instagram',
    description: 'Editorial result poster & new IG grid',
  },
  {
    id: 'ig-portrait-4-5',
    label: 'Instagram Portrait',
    shortLabel: 'IG 4:5',
    aspectRatio: '4:5',
    width: 1080,
    height: 1350,
    category: 'instagram',
    description: 'Classic vertical IG feed post',
  },
  {
    id: 'ig-square-1-1',
    label: 'Instagram Square',
    shortLabel: 'IG 1:1',
    aspectRatio: '1:1',
    width: 1080,
    height: 1080,
    category: 'instagram',
    description: 'Square IG feed post',
  },
  {
    id: 'ig-story-9-16',
    label: 'Instagram Story / Reel',
    shortLabel: 'IG 9:16',
    aspectRatio: '9:16',
    width: 1080,
    height: 1920,
    category: 'instagram',
    description: 'Full-screen Story, Reel & WhatsApp Status',
  },
  {
    id: 'ig-landscape',
    label: 'Instagram Landscape',
    shortLabel: 'IG 1.91:1',
    aspectRatio: '1.91:1',
    width: 1080,
    height: 566,
    category: 'instagram',
    description: 'Wide horizontal IG post',
  },
];

export const OTHER_POSTER_PRESETS: readonly PosterDimensionPreset[] = [
  {
    id: 'hd-16-9',
    label: 'HD Landscape',
    shortLabel: '16:9',
    aspectRatio: '16:9',
    width: 1920,
    height: 1080,
    category: 'other',
    description: 'Stage LED screen & YouTube thumbnail',
  },
  {
    id: 'a4-print',
    label: 'A4 Print Poster',
    shortLabel: 'A4',
    aspectRatio: 'A4',
    width: 2480,
    height: 3508,
    category: 'other',
    description: 'High-resolution print poster',
  },
];

export const ALL_POSTER_DIMENSION_PRESETS: readonly PosterDimensionPreset[] = [
  ...INSTAGRAM_POSTER_PRESETS,
  ...OTHER_POSTER_PRESETS,
];

export const MIN_POSTER_DIMENSION = 300;
export const MAX_POSTER_DIMENSION = 4096;

function gcd(a: number, b: number): number {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  while (y !== 0) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x || 1;
}

export function formatAspectRatio(width: number, height: number): string {
  const matched = ALL_POSTER_DIMENSION_PRESETS.find(
    (preset) => preset.width === width && preset.height === height,
  );
  if (matched) return matched.aspectRatio;
  if (width <= 0 || height <= 0) return '1:1';
  const divisor = gcd(width, height);
  const w = Math.round(width / divisor);
  const h = Math.round(height / divisor);
  if (w > 24 || h > 24) {
    return `${(width / height).toFixed(2)}:1`;
  }
  return `${w}:${h}`;
}

export function validateCustomDimensions(
  width: number,
  height: number,
): { valid: true; width: number; height: number } | { valid: false; error: string } {
  const w = Math.round(width);
  const h = Math.round(height);
  if (!Number.isFinite(w) || !Number.isFinite(h)) {
    return { valid: false, error: 'Enter valid numeric width and height in pixels.' };
  }
  if (w < MIN_POSTER_DIMENSION || h < MIN_POSTER_DIMENSION) {
    return {
      valid: false,
      error: `Dimensions must be at least ${MIN_POSTER_DIMENSION}px × ${MIN_POSTER_DIMENSION}px.`,
    };
  }
  if (w > MAX_POSTER_DIMENSION || h > MAX_POSTER_DIMENSION) {
    return {
      valid: false,
      error: `Dimensions cannot exceed ${MAX_POSTER_DIMENSION}px × ${MAX_POSTER_DIMENSION}px.`,
    };
  }
  return { valid: true, width: w, height: h };
}

export function findMatchingDimensionPreset(
  width: number,
  height: number,
  aspectRatio?: string,
): PosterDimensionPreset | undefined {
  return (
    ALL_POSTER_DIMENSION_PRESETS.find((preset) => preset.width === width && preset.height === height)
    || ALL_POSTER_DIMENSION_PRESETS.find((preset) => aspectRatio && preset.aspectRatio === aspectRatio)
  );
}

/**
 * Proportionally scales and repositions layers when switching canvas dimensions
 * (e.g. from IG 3:4 1080×1440 to IG 4:5 1080×1350, IG 1:1 1080×1080, or IG 9:16 1080×1920).
 */
export function resizeLayersForDimensions(
  layers: readonly LayerData[],
  oldWidth: number,
  oldHeight: number,
  newWidth: number,
  newHeight: number,
): LayerData[] {
  const safeOldW = Math.max(1, oldWidth);
  const safeOldH = Math.max(1, oldHeight);
  if (safeOldW === newWidth && safeOldH === newHeight) {
    return layers.map((layer) => ({ ...layer }));
  }

  const scaleX = newWidth / safeOldW;
  const scaleY = newHeight / safeOldH;
  const uniformScale = Math.min(scaleX, scaleY);

  return layers.map((layer) => {
    const next: LayerData = {
      ...layer,
      x: Math.round(layer.x * scaleX),
      y: Math.round(layer.y * scaleY),
      width: Math.max(4, Math.round(layer.width * scaleX)),
      height: Math.max(4, Math.round(layer.height * scaleY)),
    };

    if (layer.type === 'text') {
      next.fontSize = Math.max(8, Math.round((layer.fontSize || 24) * uniformScale));
      if (typeof layer.letterSpacing === 'number') {
        next.letterSpacing = Number((layer.letterSpacing * uniformScale).toFixed(2));
      }
    }

    if (
      layer.type === 'shape'
      && (layer.shapeKind === 'circle'
        || layer.shapeKind === 'ring'
        || layer.shapeKind === 'concentric-2'
        || layer.shapeKind === 'concentric-3'
        || layer.shapeKind === 'star'
        || layer.shapeKind === 'badge'
        || layer.shapeKind === 'fountain-pen'
        || layer.shapeKind === 'trophy'
        || layer.shapeKind === 'mic')
    ) {
      // Keep circular badges & graphic illustrations proportional instead of stretching them
      const oldCenterX = layer.x + layer.width / 2;
      const oldCenterY = layer.y + layer.height / 2;
      const nextW = Math.max(8, Math.round(layer.width * uniformScale));
      const nextH = Math.max(8, Math.round(layer.height * uniformScale));
      next.width = nextW;
      next.height = nextH;
      next.x = Math.round(oldCenterX * scaleX - nextW / 2);
      next.y = Math.round(oldCenterY * scaleY - nextH / 2);
    }

    if (typeof layer.cornerRadius === 'number' && layer.cornerRadius > 0) {
      next.cornerRadius = Math.max(0, Math.round(layer.cornerRadius * uniformScale));
    }
    if (typeof layer.strokeWidth === 'number' && layer.strokeWidth > 0) {
      next.strokeWidth = Math.max(1, Number((layer.strokeWidth * uniformScale).toFixed(1)));
    }

    return next;
  });
}
