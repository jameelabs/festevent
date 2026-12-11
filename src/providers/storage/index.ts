import { R2StorageProvider } from './r2StorageProvider';
import { WorkersStorageProvider } from './workersStorageProvider';
import { StorageProvider } from './storageProvider';

const configuredProvider = (process.env.EXPO_PUBLIC_STORAGE_PROVIDER || 'r2').toLowerCase();

export const storageProvider: StorageProvider =
  configuredProvider === 'workers'
    ? new WorkersStorageProvider()
    : new R2StorageProvider();

export * from './storageProvider';
