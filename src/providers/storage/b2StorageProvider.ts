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
    let lastError: unknown = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const verification = await this.invokePresign(objectKey, contentType, 'verify', visibility);
        if (verification.exists) {
          return verification;
        }
        lastError = new Error(`B2 upload verification failed: object was not found at ${objectKey}`);
      } catch (err) {
        lastError = err;
      }
      if (attempt === 0) {
        await new Promise((resolve) => setTimeout(resolve, 300));
      }
    }
    throw lastError instanceof Error
      ? lastError
      : new Error(`B2 upload verification failed for ${objectKey}`);
  }

  async verifyObjectMetadata(
    objectKey: string,
    expectedContentType: string,
    expectedSize: number,
  ): Promise<VerifiedStorageObject | null> {
    const verification = await this.invokePresign(objectKey, expectedContentType, 'verify');
    if (verification.error) {
      throw new Error(`B2 object verification failed: ${verification.error}`);
    }
    if (!verification.exists) return null;
    const actualType = String(verification.contentType || '').split(';')[0].trim().toLowerCase();
    const wantType = String(expectedContentType || '').split(';')[0].trim().toLowerCase();
    if (
      actualType !== wantType
      || verification.contentLength !== expectedSize
      || !verification.eTag
    ) {
      throw new Error('An object already exists at this poster key with different metadata; it was left untouched.');
    }
    return {
      objectKey,
      contentType: verification.contentType || expectedContentType,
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
    const normalizedFileType = String(input.file.type || '').split(';')[0].trim().toLowerCase();
    const normalizedExpectedType = String(input.contentType || '').split(';')[0].trim().toLowerCase();
    if (normalizedFileType && normalizedFileType !== normalizedExpectedType) {
      throw new TypeError('Poster file type does not match the upload content type.');
    }

    let putData: Record<string, any> | null = null;
    try {
      const { data, error } = await apiClient.storage.from('').upload(input.objectKey, input.file, {
        contentType: input.contentType,
        upsert: false,
        signal: input.signal,
      });
      if (error) {
        throw new StorageUploadError(error.status || 0, `B2 upload failed: ${error.message}`);
      }
      putData = data as Record<string, any> | null;
    } catch (error) {
      return recoverObjectAfterCreateOnlyConflict(error, () => this.verifyObjectMetadata(
        input.objectKey,
        input.contentType,
        input.expectedSize,
      ));
    }

    input.onProgress?.(100);
    try {
      const verified = await this.verifyObjectMetadata(input.objectKey, input.contentType, input.expectedSize);
      if (verified) return verified;
    } catch {
      // If PUT succeeded with valid ETag and byte length, allow returning PUT receipt rather than failing on transient HEAD lag.
      if (putData?.eTag && Number(putData?.contentLength) === input.expectedSize) {
        return {
          objectKey: input.objectKey,
          contentType: input.contentType,
          contentLength: input.expectedSize,
          eTag: String(putData.eTag),
        };
      }
      throw new Error('B2 upload finished, but the saved object could not be verified.');
    }

    if (putData?.eTag && Number(putData?.contentLength) === input.expectedSize) {
      return {
        objectKey: input.objectKey,
        contentType: input.contentType,
        contentLength: input.expectedSize,
        eTag: String(putData.eTag),
      };
    }
    throw new Error('B2 upload finished, but the saved object could not be verified.');
  }

  async upload(input: StorageUploadInput): Promise<{ fileUrl: string; objectKey: string }> {
    const { data: putData, error } = await apiClient.storage.from('').upload(input.objectKey, input.file, {
      contentType: input.contentType,
      upsert: true,
      signal: input.signal,
    });
    if (error) throw new Error(`B2 upload failed: ${error.message}`);
    input.onProgress?.(100);

    let verification: B2PresignResponse | null = null;
    try {
      verification = await this.verifyObject(input.objectKey, input.contentType, input.visibility);
    } catch (verifyErr) {
      // If PUT already succeeded with an authoritative ETag, do not fail the upload due to transient verification lag.
      if (!(putData as any)?.eTag) {
        throw verifyErr;
      }
    }

    let fileUrl = verification?.publicUrl;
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
