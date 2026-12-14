import { B2StorageProvider } from './b2StorageProvider';
import { WorkersStorageProvider } from './workersStorageProvider';
import { StorageProvider } from './storageProvider';

const configuredProvider = (process.env.EXPO_PUBLIC_STORAGE_PROVIDER || 'b2').toLowerCase();

export const storageProvider: StorageProvider =
  configuredProvider === 'workers'
    ? new WorkersStorageProvider()
    : new B2StorageProvider();

export * from './storageProvider';
