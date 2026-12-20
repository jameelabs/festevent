import { apiClient } from '../../../../core/config/apiClient';
import { uploadService } from '../../../../services/storage/uploadService';
import { storageService } from '../../../../services/storage/storageService';
import { normalizeUploadExtension } from '../../../../core/utils/uploadHelpers';
import {
  MAX_POSTER_ASSET_BYTES,
  preparePosterImageUpload,
  validatePosterAssetFile,
  type PreparedPosterImage,
} from '../Utils/imageCompressor';

export type PosterMediaAssetKind = 'background' | 'icon';

export interface PosterMediaAsset {
  id: string;
  tenantId: string;
  festivalId: string | null;
  kind: PosterMediaAssetKind;
  label: string;
  objectKey: string;
  src: string;
  contentType: string;
  fileSize: number;
  width: number;
  height: number;
  createdAt: string;
}

function parseMetaJson(raw: unknown): Record<string, any> {
  if (!raw) return {};
  if (typeof raw === 'object') return raw as Record<string, any>;
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }
  return {};
}

function inferKindFromRow(row: any, meta: Record<string, any>): PosterMediaAssetKind | null {
  if (meta.kind === 'background' || meta.kind === 'icon') {
    return meta.kind;
  }
  const key = String(row.object_key || '').toLowerCase();
  if (key.includes('/templates/background/')) return 'background';
  if (key.includes('/templates/icon/') || key.includes('/templates/graphics/')) return 'icon';
  const ct = String(row.content_type || '').toLowerCase();
  if (ct.startsWith('image/')) return 'icon';
  return null;
}

function extractReadableLabel(row: any, meta: Record<string, any>, kind: PosterMediaAssetKind): string {
  const fromMeta = String(meta.label || meta.originalName || '').trim();
  if (fromMeta) return fromMeta.replace(/\.[^.]+$/, '');
  const keySegment = String(row.object_key || '').split('/').pop() || '';
  const cleaned = keySegment.replace(/^\d+-[a-z0-9]+-?/i, '').replace(/\.[^.]+$/, '');
  return cleaned || (kind === 'background' ? 'Saved Background' : 'Saved Icon');
}

function normalizeMediaRow(row: any): PosterMediaAsset | null {
  if (!row?.id || !row?.object_key) return null;
  const meta = parseMetaJson(row.metadata);
  const kind = inferKindFromRow(row, meta);
  if (!kind) return null;

  const objectKey = String(row.object_key);
  return {
    id: String(row.id),
    tenantId: String(row.tenant_id || ''),
    festivalId: row.festival_id ? String(row.festival_id) : null,
    kind,
    label: extractReadableLabel(row, meta, kind),
    objectKey,
    src: `b2://${objectKey}`,
    contentType: String(row.content_type || 'image/webp'),
    fileSize: Number(row.file_size || meta.preparedSize || 0),
    width: Number(meta.width || (kind === 'background' ? 1080 : 280)),
    height: Number(meta.height || (kind === 'background' ? 1440 : 280)),
    createdAt: String(row.created_at || new Date().toISOString()),
  };
}

export const posterMediaLibraryService = {
  /**
   * Lists all persistently stored Poster Studio backgrounds and icons for this tenant
   * (prioritizing assets uploaded for the current festival, while allowing cross-festival reuse within the tenant).
   */
  async listAssets(tenantId: string, festivalId?: string): Promise<PosterMediaAsset[]> {
    if (!tenantId) return [];

    const { data, error } = await apiClient
      .from('file_metadata')
      .select('*')
      .eq('asset_type', 'template')
      .eq('tenant_id', tenantId)
      .order('created_at', { ascending: false });

    if (error) {
      throw new Error(error.message || 'Could not load saved media library.');
    }

    const normalized = (data ?? [])
      .map(normalizeMediaRow)
      .filter((item): item is PosterMediaAsset => item !== null);

    if (!festivalId) return normalized;

    // Sort current festival's uploads first, then tenant-wide uploads newest-first
    return normalized.sort((a, b) => {
      const aMatch = a.festivalId === festivalId ? 1 : 0;
      const bMatch = b.festivalId === festivalId ? 1 : 0;
      if (aMatch !== bMatch) return bMatch - aMatch;
      return b.createdAt.localeCompare(a.createdAt);
    });
  },

  /**
   * Validates (5 MB cap), compresses/converts to WebP (preserving alpha transparency for PNG/SVG),
   * uploads to object storage, and records persistent metadata in D1 `file_metadata`.
   */
  async uploadAsset(
    file: File,
    kind: PosterMediaAssetKind,
    options: {
      tenantId: string;
      festivalId: string;
      onPhase?: (phase: 'preparing' | 'uploading') => void;
      onPrepared?: (prepared: PreparedPosterImage) => void;
      onProgress?: (progress: number) => void;
      signal?: AbortSignal;
    },
  ): Promise<{ asset: PosterMediaAsset; prepared: PreparedPosterImage }> {
    if (!options.tenantId || !options.festivalId) {
      throw new Error('Active tenant and festival are required to upload media.');
    }

    options.onPhase?.('preparing');
    validatePosterAssetFile(file, {
      allowSvg: kind === 'icon',
      maxBytes: MAX_POSTER_ASSET_BYTES,
    });

    const prepared = await preparePosterImageUpload(file, {
      kind,
      maxWidth: kind === 'background' ? 2400 : 1024,
      maxHeight: kind === 'background' ? 2400 : 1024,
    });

    if (options.signal?.aborted) {
      const err = new Error('Upload cancelled.');
      err.name = 'AbortError';
      throw err;
    }

    options.onPrepared?.(prepared);
    options.onPhase?.('uploading');

    const extension = normalizeUploadExtension(prepared.file.name, prepared.file.type, 'webp');
    const subFolder = kind === 'background' ? 'background' : 'icon';

    const savedMetadata = await uploadService.uploadTemplate(
      prepared.file,
      options.festivalId,
      options.tenantId,
      subFolder,
      extension,
      options.onProgress,
      options.signal,
    );

    const cleanLabel = file.name.replace(/\.[^.]+$/, '').trim() || (kind === 'background' ? 'Background' : 'Icon');
    const metaPayload = {
      kind,
      label: cleanLabel,
      originalName: file.name,
      width: prepared.width,
      height: prepared.height,
      originalSize: prepared.originalSize,
      preparedSize: prepared.preparedSize,
      convertedToWebp: prepared.convertedToWebp,
      preservedAlpha: prepared.preservedAlpha,
    };

    if (savedMetadata.id) {
      const { error: metaError } = await apiClient
        .from('file_metadata')
        .update({ metadata: metaPayload })
        .eq('id', savedMetadata.id);

      if (metaError) {
        console.warn('[posterMediaLibraryService] Could not enrich metadata JSON:', metaError.message);
      }
    }

    const asset: PosterMediaAsset = {
      id: savedMetadata.id || `${Date.now()}`,
      tenantId: options.tenantId,
      festivalId: options.festivalId,
      kind,
      label: cleanLabel,
      objectKey: savedMetadata.object_key,
      src: `b2://${savedMetadata.object_key}`,
      contentType: savedMetadata.content_type || prepared.file.type || 'image/webp',
      fileSize: savedMetadata.file_size || prepared.preparedSize,
      width: prepared.width,
      height: prepared.height,
      createdAt: savedMetadata.created_at || new Date().toISOString(),
    };

    return { asset, prepared };
  },

  /**
   * Deletes both the database metadata row and the stored object from object storage.
   */
  async deleteAsset(asset: Pick<PosterMediaAsset, 'id' | 'objectKey'>, tenantId: string): Promise<void> {
    if (!asset.id || !tenantId) {
      throw new Error('Asset ID and tenant ID are required to delete media.');
    }

    const { error: dbError } = await apiClient
      .from('file_metadata')
      .delete()
      .eq('id', asset.id)
      .eq('tenant_id', tenantId);

    if (dbError) {
      throw new Error(dbError.message || 'Could not remove media metadata record.');
    }

    if (asset.objectKey) {
      await storageService.delete(asset.objectKey).catch((err) => {
        console.warn('[posterMediaLibraryService] Object deletion warning:', err);
      });
    }
  },
};
