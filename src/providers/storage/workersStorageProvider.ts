import { apiClient } from '../../core/config/apiClient';
import { FileMetadata, StorageProvider, StorageUploadInput, Visibility } from './storageProvider';

const BUCKET_NAME = process.env.EXPO_PUBLIC_STORAGE_BUCKET || 'festevent-assets';

export class WorkersStorageProvider implements StorageProvider {
  readonly name = 'workers';
  readonly bucketName = BUCKET_NAME;

  async upload(input: StorageUploadInput): Promise<{ fileUrl: string; objectKey: string }> {
    const { data, error } = await apiClient.storage
      .from(this.bucketName)
      .upload(input.objectKey, input.file, {
        contentType: input.contentType,
        upsert: true,
      });

    if (error || !data) {
      throw new Error(`Festevent Storage upload failed: ${error?.message || 'Unknown error'}`);
    }

    const fileUrl = await this.getUrl(data.path, input.visibility, input.contentType);
    input.onProgress?.(100);
    return { fileUrl, objectKey: data.path };
  }

  async delete(objectKey: string): Promise<void> {
    if (!objectKey) return;
    const { error } = await apiClient.storage.from(this.bucketName).remove([objectKey]);
    if (error) {
      throw new Error(`Festevent Storage delete failed: ${error.message}`);
    }
  }

  async getUrl(objectKey: string, visibility: Visibility, _contentType?: string): Promise<string> {
    if (visibility === 'public') {
      const { data } = apiClient.storage.from(this.bucketName).getPublicUrl(objectKey);
      return data.publicUrl;
    }

    const { data, error } = await apiClient.storage
      .from(this.bucketName)
      .createSignedUrl(objectKey, 60 * 60);

    if (error || !data) {
      throw new Error(`Festevent Storage signed URL failed: ${error?.message || 'Unknown error'}`);
    }

    return data.signedUrl;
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
