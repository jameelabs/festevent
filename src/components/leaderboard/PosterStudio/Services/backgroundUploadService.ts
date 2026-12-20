import { apiClient } from '../../../../core/config/apiClient';
import { uploadService } from '../../../../services/storage/uploadService';
import {
  ALLOWED_IMAGE_MIME_TYPES,
  normalizeUploadExtension,
  resolveUploadContentType,
} from '../../../../core/utils/uploadHelpers';
import {
  MAX_POSTER_ASSET_BYTES,
  formatAssetBytes,
  preparePosterImageUpload,
  validatePosterAssetFile,
} from '../Utils/imageCompressor';

const MAX_BACKGROUND_DIMENSION = 2400;
const EXPORT_SCALE = 2;

export function formatBackgroundSize(bytes: number): string {
  return formatAssetBytes(bytes);
}

function throwIfUploadAborted(signal?: AbortSignal): void {
  if (!signal?.aborted) return;
  const error = new Error('Background upload was cancelled. Choose the image again to retry.');
  error.name = 'AbortError';
  throw error;
}

export function getBackgroundExtension(contentType: string, fileName?: string): string {
  const resolvedMime = resolveUploadContentType(contentType, fileName, '');
  if (!ALLOWED_IMAGE_MIME_TYPES.has(resolvedMime)) {
    throw new Error('Choose a JPG, PNG, WebP, GIF, or AVIF image.');
  }
  return normalizeUploadExtension(fileName, resolvedMime, 'webp');
}

export async function uploadPosterBackground(
  file: File,
  options: {
    festivalId: string;
    tenantId: string;
    templateWidth: number;
    templateHeight: number;
    backgroundScale?: number;
    signal?: AbortSignal;
    onPhase?: (phase: 'preparing' | 'uploading') => void;
    onPrepared?: (uploadedFile: File) => void;
    onProgress?: (progress: number) => void;
  },
) {
  options.onPhase?.('preparing');
  throwIfUploadAborted(options.signal);

  validatePosterAssetFile(file, { allowSvg: false, maxBytes: MAX_POSTER_ASSET_BYTES });
  const fallbackExt = getBackgroundExtension(file.type, file.name);

  const scale = Math.max(1, options.backgroundScale || 1);
  const maxWidth = Math.min(MAX_BACKGROUND_DIMENSION, Math.max(1080, Math.ceil(options.templateWidth * EXPORT_SCALE * scale)));
  const maxHeight = Math.min(MAX_BACKGROUND_DIMENSION, Math.max(1080, Math.ceil(options.templateHeight * EXPORT_SCALE * scale)));

  const prepared = await preparePosterImageUpload(file, {
    kind: 'background',
    maxWidth,
    maxHeight,
  });

  throwIfUploadAborted(options.signal);
  options.onPrepared?.(prepared.file);
  options.onPhase?.('uploading');

  const preparedExtension = normalizeUploadExtension(prepared.file.name, prepared.file.type, fallbackExt);
  const metadata = await uploadService.uploadTemplate(
    prepared.file,
    options.festivalId,
    options.tenantId,
    'background',
    preparedExtension,
    options.onProgress,
    options.signal,
  );

  // Persist descriptive metadata so the background is immediately reusable in the Uploads / Media Library.
  if (metadata.id) {
    const cleanLabel = file.name.replace(/\.[^.]+$/, '').trim() || 'Background';
    await apiClient
      .from('file_metadata')
      .update({
        metadata: {
          kind: 'background',
          label: cleanLabel,
          originalName: file.name,
          width: prepared.width,
          height: prepared.height,
          originalSize: prepared.originalSize,
          preparedSize: prepared.preparedSize,
          convertedToWebp: prepared.convertedToWebp,
          preservedAlpha: prepared.preservedAlpha,
        },
      })
      .eq('id', metadata.id)
      .catch(() => undefined);
  }

  return { metadata, originalFile: file, uploadedFile: prepared.file, prepared };
}
