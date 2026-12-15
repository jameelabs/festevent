import { apiClient, getApiBaseUrl } from '../../core/config/apiClient';
import { FileMetadata, KeyedVerifiedStorageProvider, StorageOperation, StorageProvider, StorageUploadInput, VerifiedStorageObject, Visibility } from './storageProvider';
import { recoverObjectAfterCreateOnlyConflict, StorageUploadError } from './storageUploadRequest';

const B2_BUCKET_NAME = process.env.EXPO_PUBLIC_STORAGE_BUCKET || 'festevent-assets';
const B2_CDN_DOMAIN = (process.env.EXPO_PUBLIC_STORAGE_CDN_DOMAIN || '')
  .trim()
  .replace(/^https?:\/\//i, '')
  .replace(/\/+$/, '');

type B2PresignResponse = {
  url?: string;
  publicUrl?: string | null;
  objectKey?: string;
  bucket?: string;
  exists?: boolean;
  contentType?: string | null;
  contentLength?: number | null;
  eTag?: string | null;
  error?: string;
};

export class B2StorageProvider implements StorageProvider, KeyedVerifiedStorageProvider {
  readonly name = 'b2';
  readonly bucketName = B2_BUCKET_NAME;

  private async invokePresign(
    objectKey: string,
    contentType: string,
    operation: StorageOperation,
    visibility?: Visibility,
  ): Promise<B2PresignResponse> {
    const { data, error } = await apiClient.functions.invoke('b2-presign', {
      body: { objectKey, contentType, operation, visibility },
    });

    if (error) {
      throw new Error(`B2 ${operation} request failed: ${error.message}`);
    }

    return data ?? {};
  }

  private async verifyObject(
    objectKey: string,
    contentType: string,
    visibility: Visibility,
  ): Promise<B2PresignResponse> {
    const verification = await this.invokePresign(objectKey, contentType, 'verify', visibility);
    if (!verification.exists) {
      throw new Error(`B2 upload verification failed: object was not found at ${objectKey}`);
    }
    return verification;
  }

  async verifyObjectMetadata(
    objectKey: string,
    expectedContentType: string,
    expectedSize: number,
  ): Promise<VerifiedStorageObject | null> {
    const verification = await this.invokePresign(objectKey, expectedContentType, 'verify');
    if (verification.error) {
      throw new Error('B2 object verification is unavailable. Retry when storage is reachable.');
    }
    if (!verification.exists) return null;
    if (
      verification.contentType !== expectedContentType
      || verification.contentLength !== expectedSize
      || !verification.eTag
    ) {
      throw new Error('An object already exists at this poster key with different metadata; it was left untouched.');
    }
    return {
      objectKey,
      contentType: verification.contentType,
      contentLength: verification.contentLength,
      eTag: verification.eTag,
    };
  }

  async uploadAtKey(
    input: StorageUploadInput & { expectedSize: number },
  ): Promise<VerifiedStorageObject> {
    if (!input.objectKey.trim() || !input.file.size || input.file.size !== input.expectedSize) {
      throw new TypeError('Poster upload key or expected file size is invalid.');
    }
    if (input.file.type && input.file.type !== input.contentType) {
      throw new TypeError('Poster file type does not match the upload content type.');
    }

    try {
      const { error } = await apiClient.storage.from('').upload(input.objectKey, input.file, {
        contentType: input.contentType,
        upsert: false,
        signal: input.signal,
      });
      if (error) {
        throw new StorageUploadError(error.status || 0, `B2 upload failed: ${error.message}`);
      }
    } catch (error) {
      return recoverObjectAfterCreateOnlyConflict(error, () => this.verifyObjectMetadata(
        input.objectKey,
        input.contentType,
        input.expectedSize,
      ));
    }

    input.onProgress?.(100);
    const verified = await this.verifyObjectMetadata(input.objectKey, input.contentType, input.expectedSize);
    if (!verified) throw new Error('B2 upload finished, but the saved object could not be verified.');
    return verified;
  }

  async upload(input: StorageUploadInput): Promise<{ fileUrl: string; objectKey: string }> {
    const { error } = await apiClient.storage.from('').upload(input.objectKey, input.file, {
      contentType: input.contentType,
      upsert: true,
      signal: input.signal,
    });
    if (error) throw new Error(`B2 upload failed: ${error.message}`);
    input.onProgress?.(100);
    const verification = await this.verifyObject(input.objectKey, input.contentType, input.visibility);

    let fileUrl = verification.publicUrl;
    if (!fileUrl) {
      fileUrl = input.visibility === 'public' ? this.getPublicFileUrl(input.objectKey) : `b2://${input.objectKey}`;
    }
    return { fileUrl, objectKey: input.objectKey };
  }

  async delete(objectKey: string): Promise<void> {
    if (!objectKey) return;
    await this.invokePresign(objectKey, 'application/octet-stream', 'delete');
  }

  async getUrl(objectKey: string, visibility: Visibility, contentType = 'application/octet-stream'): Promise<string> {
    if (visibility === 'public') {
      return this.getPublicFileUrl(objectKey);
    }

    if (visibility === 'signed') {
      const { url } = await this.invokePresign(objectKey, contentType, 'download', visibility);
      if (url) return url;
    }

    return `b2://${objectKey}`;
  }

  private getPublicFileUrl(objectKey: string): string {
    const encodedKey = objectKey.split('/').map(encodeURIComponent).join('/');
    return B2_CDN_DOMAIN
      ? `https://${B2_CDN_DOMAIN}/file/${encodedKey}`
      : `${getApiBaseUrl()}/file/${encodedKey}`;
  }

  async saveMetadata(metadata: FileMetadata): Promise<FileMetadata> {
    const { data, error } = await apiClient
      .from('file_metadata')
      .insert([metadata])
      .select()
      .single();

    if (error) {
      throw new Error(`Failed to save file metadata: ${error.message}`);
    }

    return data;
  }
}
