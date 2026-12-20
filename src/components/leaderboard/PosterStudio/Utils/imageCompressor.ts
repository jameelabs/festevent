import { resolveUploadContentType } from '../../../../core/utils/uploadHelpers';

export const MAX_POSTER_ASSET_BYTES = 5 * 1024 * 1024; // 5 MB hard cap per file
export const MAX_POSTER_ASSET_LABEL = '5 MB';

const MIN_IMAGE_SAVING_RATIO = 0.05;
const BACKGROUND_WEBP_QUALITY = 0.86;
const ICON_WEBP_QUALITY = 0.9;
const DEFAULT_BG_MAX_DIMENSION = 2400;
const DEFAULT_ICON_MAX_DIMENSION = 1024;

const ALLOWED_RASTER_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
]);

type SizedImage = { size: number; type: string };

export function formatAssetBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function choosePreparedImage<T extends SizedImage>(
  original: T,
  prepared: T,
  minimumSavingRatio = MIN_IMAGE_SAVING_RATIO,
): T {
  if (original.size <= 0 || prepared.size <= 0) return original;
  // When converting a non-WebP raster image to WebP, keep WebP unless it somehow grew significantly larger.
  if (prepared.type === 'image/webp' && original.type !== 'image/webp') {
    return prepared.size <= original.size * 1.15 ? prepared : original;
  }
  if (original.type !== prepared.type) return original;
  return prepared.size <= original.size * (1 - minimumSavingRatio) ? prepared : original;
}

export function validatePosterAssetFile(
  file: { size: number; type?: string; name?: string },
  options?: { allowSvg?: boolean; maxBytes?: number },
): { mimeType: string; isSvg: boolean } {
  const maxBytes = options?.maxBytes ?? MAX_POSTER_ASSET_BYTES;
  if (!file || typeof file.size !== 'number' || file.size <= 0) {
    throw new Error('The selected file is empty. Choose a valid image file.');
  }
  if (file.size > maxBytes) {
    const actualMb = (file.size / (1024 * 1024)).toFixed(2);
    const maxMb = (maxBytes / (1024 * 1024)).toFixed(0);
    throw new Error(
      `File size (${actualMb} MB) exceeds the ${maxMb} MB limit. Please choose a smaller image.`,
    );
  }

  const mimeType = resolveUploadContentType(file.type, file.name, '');
  const isSvg = mimeType === 'image/svg+xml';

  if (isSvg) {
    if (!options?.allowSvg) {
      throw new Error('SVG files are supported for icons/logos. For backgrounds, choose a PNG, JPG, or WebP image.');
    }
    return { mimeType, isSvg: true };
  }

  if (!ALLOWED_RASTER_MIME_TYPES.has(mimeType)) {
    throw new Error(
      options?.allowSvg
        ? 'Unsupported format. Choose a PNG, JPG, WebP, GIF, AVIF, or SVG image.'
        : 'Unsupported format. Choose a PNG, JPG, WebP, GIF, or AVIF image.',
    );
  }

  return { mimeType, isSvg: false };
}

/**
 * Strips executable scripts, event handlers, embedded objects, and unsafe URIs
 * from uploaded SVG icons while preserving vector paths and transparency.
 */
export function sanitizeSvgMarkup(rawSvg: string): string {
  const trimmed = String(rawSvg || '').trim();
  if (!/<svg[\s>]/i.test(trimmed)) {
    throw new Error('The selected SVG file is invalid.');
  }

  const cleaned = trimmed
    // Remove script, foreignObject, iframe, object, embed, and animate/set tags
    .replace(/<(script|foreignObject|iframe|object|embed|applet|meta|link)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<(script|foreignObject|iframe|object|embed|applet|meta|link)\b[^>]*\/?>/gi, '')
    // Strip inline event handlers like onload=..., onclick=..., onerror=...
    .replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    // Strip javascript:/vbscript:/data:text/html URIs in href/xlink:href/src
    .replace(/\s+(?:xlink:)?(?:href|src)\s*=\s*(?:"\s*(?:javascript|vbscript|data:text\/html)[^"]*"|'\s*(?:javascript|vbscript|data:text\/html)[^']*')/gi, '')
    // Remove external http(s) <use> references
    .replace(/<use\b[^>]*(?:xlink:)?href\s*=\s*(?:"https?:[^"]*"|'https?:[^']*')[^>]*\/?>/gi, '');

  if (!/<svg[\s>]/i.test(cleaned)) {
    throw new Error('The selected SVG file could not be sanitized safely.');
  }
  return cleaned;
}

function replaceExtensionWithWebp(fileName: string, fallbackBase: string): string {
  const safeName = (fileName || fallbackBase).trim() || fallbackBase;
  const dot = safeName.lastIndexOf('.');
  const base = dot > 0 ? safeName.slice(0, dot) : safeName;
  return `${base}.webp`;
}

async function decodeImage(
  file: File,
): Promise<{ image: CanvasImageSource; width: number; height: number; dispose: () => void }> {
  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(file);
    return {
      image: bitmap,
      width: bitmap.width,
      height: bitmap.height,
      dispose: () => bitmap.close(),
    };
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = objectUrl;
    if (typeof image.decode === 'function') {
      await image.decode();
    } else {
      await new Promise<void>((resolve, reject) => {
        image.onload = () => resolve();
        image.onerror = () => reject(new Error('The selected image could not be decoded.'));
      });
    }
    if (image.naturalWidth < 1 || image.naturalHeight < 1) {
      throw new Error('The selected image has no decoded pixels.');
    }
    return {
      image,
      width: image.naturalWidth,
      height: image.naturalHeight,
      dispose: () => URL.revokeObjectURL(objectUrl),
    };
  } catch (error) {
    URL.revokeObjectURL(objectUrl);
    throw error;
  }
}

async function canvasToBlob(
  canvas: HTMLCanvasElement | OffscreenCanvas,
  mimeType: string,
  quality: number,
): Promise<Blob> {
  if ('convertToBlob' in canvas && typeof canvas.convertToBlob === 'function') {
    return canvas.convertToBlob({ type: mimeType, quality });
  }

  return new Promise((resolve, reject) => {
    (canvas as HTMLCanvasElement).toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('The browser could not encode the optimized image.'));
      },
      mimeType,
      quality,
    );
  });
}

export interface PreparedPosterImage {
  file: File;
  width: number;
  height: number;
  originalSize: number;
  preparedSize: number;
  convertedToWebp: boolean;
  preservedAlpha: boolean;
}

/**
 * Validates size (max 5 MB), sanitizes SVGs, and compresses/converts raster images
 * to WebP on the client while preserving full alpha transparency for PNG/WebP/SVG icons.
 */
export async function preparePosterImageUpload(
  file: File,
  options: {
    kind: 'background' | 'icon';
    maxWidth?: number;
    maxHeight?: number;
    quality?: number;
  },
): Promise<PreparedPosterImage> {
  const allowSvg = options.kind === 'icon';
  const { mimeType, isSvg } = validatePosterAssetFile(file, {
    allowSvg,
    maxBytes: MAX_POSTER_ASSET_BYTES,
  });

  if (isSvg) {
    const rawText = await file.text();
    const sanitized = sanitizeSvgMarkup(rawText);
    const svgBlob = new Blob([sanitized], { type: 'image/svg+xml' });
    const sanitizedFile = new File(
      [svgBlob],
      file.name?.toLowerCase().endsWith('.svg') ? file.name : `${file.name || 'icon'}.svg`,
      { type: 'image/svg+xml', lastModified: file.lastModified },
    );
    if (sanitizedFile.size > MAX_POSTER_ASSET_BYTES) {
      throw new Error(`SVG file exceeds the ${MAX_POSTER_ASSET_LABEL} limit.`);
    }
    return {
      file: sanitizedFile,
      width: 280,
      height: 280,
      originalSize: file.size,
      preparedSize: sanitizedFile.size,
      convertedToWebp: false,
      preservedAlpha: true,
    };
  }

  const maxWidth = options.maxWidth ?? (options.kind === 'background' ? DEFAULT_BG_MAX_DIMENSION : DEFAULT_ICON_MAX_DIMENSION);
  const maxHeight = options.maxHeight ?? (options.kind === 'background' ? DEFAULT_BG_MAX_DIMENSION : DEFAULT_ICON_MAX_DIMENSION);
  const quality = options.quality ?? (options.kind === 'background' ? BACKGROUND_WEBP_QUALITY : ICON_WEBP_QUALITY);
  const hasAlphaSource = mimeType === 'image/png' || mimeType === 'image/webp' || mimeType === 'image/gif' || mimeType === 'image/avif';

  const decoded = await decodeImage(file);
  try {
    const needsResize = decoded.width > maxWidth || decoded.height > maxHeight;
    const ratio = needsResize ? Math.min(maxWidth / decoded.width, maxHeight / decoded.height) : 1;
    const width = Math.max(1, Math.round(decoded.width * ratio));
    const height = Math.max(1, Math.round(decoded.height * ratio));

    const canvas: HTMLCanvasElement | OffscreenCanvas =
      typeof OffscreenCanvas === 'function'
        ? new OffscreenCanvas(width, height)
        : Object.assign(document.createElement('canvas'), { width, height });

    const context = canvas.getContext('2d', { alpha: true }) as
      | CanvasRenderingContext2D
      | OffscreenCanvasRenderingContext2D
      | null;

    if (!context) {
      return {
        file,
        width: decoded.width,
        height: decoded.height,
        originalSize: file.size,
        preparedSize: file.size,
        convertedToWebp: mimeType === 'image/webp',
        preservedAlpha: hasAlphaSource,
      };
    }

    // Explicitly clear to transparent (alpha 0) so transparent PNG/WebP icons never get a solid backdrop.
    context.clearRect(0, 0, width, height);
    context.drawImage(decoded.image, 0, 0, width, height);

    let encoded: Blob | null = null;
    try {
      encoded = await canvasToBlob(canvas, 'image/webp', quality);
    } catch {
      encoded = null;
    }

    if (encoded && encoded.type === 'image/webp' && encoded.size > 0) {
      const webpFile = new File(
        [encoded],
        replaceExtensionWithWebp(file.name, options.kind === 'background' ? 'background' : 'icon'),
        { type: 'image/webp', lastModified: file.lastModified },
      );

      // If input was already WebP and didn't need resizing, keep whichever is smaller.
      const chosen = !needsResize && mimeType === 'image/webp'
        ? (webpFile.size < file.size ? webpFile : file)
        : choosePreparedImage(file, webpFile);

      return {
        file: chosen,
        width,
        height,
        originalSize: file.size,
        preparedSize: chosen.size,
        convertedToWebp: chosen.type === 'image/webp',
        preservedAlpha: hasAlphaSource,
      };
    }

    // Fallback when browser does not support WebP canvas encoding: keep PNG for alpha sources or JPEG for opaque.
    if (needsResize) {
      const fallbackMime = hasAlphaSource ? 'image/png' : 'image/jpeg';
      const fallbackBlob = await canvasToBlob(canvas, fallbackMime, fallbackMime === 'image/png' ? 1 : quality);
      if (fallbackBlob.size > 0 && fallbackBlob.size < file.size) {
        const ext = fallbackMime === 'image/png' ? 'png' : 'jpg';
        const fallbackFile = new File(
          [fallbackBlob],
          file.name || `${options.kind}.${ext}`,
          { type: fallbackMime, lastModified: file.lastModified },
        );
        return {
          file: fallbackFile,
          width,
          height,
          originalSize: file.size,
          preparedSize: fallbackFile.size,
          convertedToWebp: false,
          preservedAlpha: hasAlphaSource,
        };
      }
    }

    return {
      file,
      width: decoded.width,
      height: decoded.height,
      originalSize: file.size,
      preparedSize: file.size,
      convertedToWebp: mimeType === 'image/webp',
      preservedAlpha: hasAlphaSource,
    };
  } finally {
    decoded.dispose();
  }
}

/**
 * Legacy helper retained for backwards compatibility with existing callers/tests.
 * Compresses & converts raster images to WebP while preserving transparency.
 */
export async function compressImage(
  file: File,
  maxWidth: number,
  maxHeight: number,
  quality = BACKGROUND_WEBP_QUALITY,
): Promise<File> {
  if (!Number.isFinite(maxWidth) || maxWidth < 1 || !Number.isFinite(maxHeight) || maxHeight < 1) {
    return file;
  }
  const result = await preparePosterImageUpload(file, {
    kind: 'background',
    maxWidth,
    maxHeight,
    quality,
  });
  return result.file;
}
