import { AssetType, FileMetadata, Visibility } from '../../providers/storage';
import { storageService } from './storageService';
import { FILE_LIMITS } from './storageLimits';
import {
  ALLOWED_IMAGE_MIME_TYPES,
  normalizeUploadExtension,
  resolveUploadContentType,
} from '../../core/utils/uploadHelpers';

export { FILE_LIMITS } from './storageLimits';

const BUCKET_NAME = process.env.EXPO_PUBLIC_STORAGE_BUCKET || 'festevent-assets';

export const uploadService = {
  /**
   * Generates a safe file name using UUID to avoid path traversal or special chars
   */
  generateSafeFileName(extension: string | any): string {
    const timestamp = Date.now();
    const randomStr = Math.random().toString(36).substring(2, 8);
    let extStr = extension;
    if (Array.isArray(extension)) {
      extStr = extension.pop();
    }
    if (typeof extStr !== 'string') {
      extStr = 'jpg';
    }
    
    extStr = normalizeUploadExtension(extStr, '', 'jpg');
    
    // e.g. 1682348123-abc123.jpg
    return `${timestamp}-${randomStr}.${extStr}`;
  },

  /**
   * Internal generic upload
   */
  async uploadAsset(
    file: Blob | File,
    assetType: AssetType,
    festivalId: string,
    tenantId: string,
    visibility: Visibility,
    extension: string,
    subFolder?: string,
    onProgress?: (progress: number) => void,
    signal?: AbortSignal,
  ): Promise<FileMetadata> {
    const size = file.size;
    const limit = FILE_LIMITS[assetType] || 10 * 1024 * 1024;
    const fileNameHint = typeof (file as File).name === 'string' && (file as File).name ? (file as File).name : extension;
    const contentType = resolveUploadContentType(file.type, fileNameHint, 'application/octet-stream');
    const resolvedExtension = normalizeUploadExtension(extension || fileNameHint, contentType, 'jpg');
    
    if (size > limit) {
      throw new Error(`File size exceeds limit for ${assetType}. Max allowed is ${limit / 1024 / 1024}MB.`);
    }

    if ((assetType === 'profile' || assetType === 'logo' || assetType === 'poster') && !ALLOWED_IMAGE_MIME_TYPES.has(contentType)) {
      throw new Error('Only JPG, PNG, WEBP, GIF, and AVIF image uploads are allowed.');
    }
    // Note: Fonts can have varying content types (font/woff2, application/x-font-ttf, etc.), so we skip explicit content-type validation for 'font'.

    const safeFileName = this.generateSafeFileName(resolvedExtension);
    let objectKey = '';
    
    if (assetType === 'template') {
      objectKey = `tenants/${tenantId}/templates/${subFolder || 'general'}/${safeFileName}`;
    } else if (assetType === 'profile') {
      if (!subFolder) throw new Error('participantId (subFolder) is required for profile photos');
      objectKey = `festivals/${festivalId}/profiles/${subFolder}/${safeFileName}`;
    } else if (assetType === 'font') {
      if (subFolder === 'tenant') {
        objectKey = `tenants/${tenantId}/fonts/${safeFileName}`;
      } else {
        objectKey = `festivals/${festivalId}/fonts/${safeFileName}`;
      }
    } else if (assetType === 'generated_asset') {
      objectKey = `festivals/${festivalId}/posters/generated_${safeFileName}`;
    } else {
      objectKey = `festivals/${festivalId}/${assetType}s/${safeFileName}`;
    }

    const uploadResult = await storageService.upload(file, objectKey, contentType, visibility, onProgress, signal);

    const metadata: FileMetadata = {
      tenant_id: tenantId,
      festival_id: festivalId,
      asset_type: assetType,
      file_url: uploadResult.fileUrl,
      bucket_name: storageService.bucketName || BUCKET_NAME,
      object_key: uploadResult.objectKey,
      content_type: contentType,
      file_size: size,
      visibility,
    };

    if (assetType === 'generated_asset') {
      return metadata;
    }

    return await storageService.saveMetadata(metadata);
  },

  async uploadPoster(file: Blob, festivalId: string, tenantId: string, onProgress?: (progress: number) => void) {
    return this.uploadAsset(file, 'poster', festivalId, tenantId, 'public', 'png', undefined, onProgress);
  },

  async uploadCertificate(file: Blob, festivalId: string, tenantId: string, onProgress?: (progress: number) => void) {
    return this.uploadAsset(file, 'certificate', festivalId, tenantId, 'signed', 'pdf', undefined, onProgress);
  },

  async uploadLogo(file: Blob, festivalId: string, tenantId: string, onProgress?: (progress: number) => void) {
    return this.uploadAsset(file, 'logo', festivalId, tenantId, 'public', 'png', undefined, onProgress);
  },

  async uploadProfilePhoto(file: Blob | File, festivalId: string, tenantId: string, participantId: string, extension: string, onProgress?: (progress: number) => void) {
    return this.uploadAsset(file, 'profile', festivalId, tenantId, 'public', extension, participantId, onProgress);
  },

  async deleteObject(objectKey: string) {
    await storageService.delete(objectKey);
  },

  async uploadTemplate(file: Blob, festivalId: string, tenantId: string, templateType: string, extension: string, onProgress?: (progress: number) => void, signal?: AbortSignal) {
    return this.uploadAsset(file, 'template', festivalId, tenantId, 'signed', extension, templateType, onProgress, signal);
  },

  async uploadExport(file: Blob, festivalId: string, tenantId: string, extension: string, onProgress?: (progress: number) => void) {
    return this.uploadAsset(file, 'export', festivalId, tenantId, 'private', extension, undefined, onProgress);
  },

  async uploadResult(file: Blob, festivalId: string, tenantId: string, extension: string, onProgress?: (progress: number) => void) {
    return this.uploadAsset(file, 'result', festivalId, tenantId, 'signed', extension, undefined, onProgress);
  },

  async uploadBackup(file: Blob, festivalId: string, tenantId: string, extension: string, onProgress?: (progress: number) => void) {
    return this.uploadAsset(file, 'backup', festivalId, tenantId, 'private', extension, undefined, onProgress);
  },

  async uploadFont(file: Blob, scope: 'tenant' | 'festival', festivalId: string, tenantId: string, extension: string, onProgress?: (progress: number) => void) {
    // We make fonts public so the editor can fetch them easily via CSS @font-face
    return this.uploadAsset(file, 'font', festivalId, tenantId, 'public', extension, scope, onProgress);
  },

  async uploadGeneratedAsset(file: Blob, festivalId: string, tenantId: string, onProgress?: (progress: number) => void) {
    return this.uploadAsset(file, 'generated_asset' as any, festivalId, tenantId, 'public', 'jpg', undefined, onProgress);
  }
};
