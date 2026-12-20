export interface StorageUploadAttempt {
  url: string;
  method: 'PUT' | 'POST';
  label: 'primary-put' | 'primary-post' | 'same-origin-proxy';
}

export interface StorageUploadFetchResponse {
  ok: boolean;
  status: number;
  body: any;
}

/**
 * Materializes a Blob/File/ArrayBuffer/Uint8Array into a reusable Uint8Array so
 * mobile browsers and Chromium do not drop the upload with ERR_UPLOAD_FILE_CHANGED
 * ("Failed to fetch") and so fallback retries can re-send the exact payload bytes.
 */
export async function materializeUploadPayload(
  file: Blob | ArrayBuffer | Uint8Array,
): Promise<Uint8Array> {
  if (file instanceof Uint8Array) {
    return file;
  }
  if (file instanceof ArrayBuffer) {
    return new Uint8Array(file);
  }
  if (typeof (file as Blob)?.arrayBuffer === 'function') {
    const buffer = await (file as Blob).arrayBuffer();
    return new Uint8Array(buffer);
  }
  throw new TypeError('Unsupported upload file payload.');
}

/**
 * Identifies transport-level browser fetch failures ("Failed to fetch",
 * "NetworkError", "Load failed") while never retrying explicit user aborts.
 */
export function isRetryableNetworkUploadError(error: unknown): boolean {
  if (!error) return false;
  const name = typeof (error as any)?.name === 'string' ? (error as any).name : '';
  if (name === 'AbortError') return false;
  const message = typeof (error as any)?.message === 'string' ? (error as any).message.toLowerCase() : '';
  if (message.includes('abort')) return false;
  return (
    error instanceof TypeError
    || message.includes('failed to fetch')
    || message.includes('networkerror')
    || message.includes('network request failed')
    || message.includes('load failed')
    || message.includes('err_network')
    || message.includes('connection')
  );
}

/**
 * Builds the ordered upload transport cascade:
 * 1. Direct API PUT (standard Worker B2 upload)
 * 2. Direct API POST (bypasses campus/corporate proxies that block cross-origin PUT)
 * 3. Same-origin Pages Function proxy POST (bypasses strict CORS / HTTP3 / cross-origin blockers)
 */
export function buildStorageUploadAttempts(input: {
  primaryBaseUrl: string;
  encodedKey: string;
  windowOrigin?: string | null;
}): StorageUploadAttempt[] {
  const primary = input.primaryBaseUrl.trim().replace(/\/+$/, '');
  const objectPath = `/api/storage/object/${input.encodedKey}`;
  const attempts: StorageUploadAttempt[] = [
    { url: `${primary}${objectPath}`, method: 'PUT', label: 'primary-put' },
    { url: `${primary}${objectPath}`, method: 'POST', label: 'primary-post' },
  ];

  const origin = (input.windowOrigin || '').trim().replace(/\/+$/, '');
  if (origin && /^https?:\/\//i.test(origin) && origin !== primary) {
    attempts.push({
      url: `${origin}${objectPath}`,
      method: 'POST',
      label: 'same-origin-proxy',
    });
  }

  return attempts;
}

/**
 * Executes the upload cascade, retrying ONLY on network failures or transient
 * gateway errors (502/503/504). Client/auth responses (400/401/403/412/413)
 * return immediately so real permission/validation errors are never masked.
 */
export async function executeResilientStorageUpload(
  attempts: StorageUploadAttempt[],
  sender: (attempt: StorageUploadAttempt) => Promise<StorageUploadFetchResponse>,
  signal?: AbortSignal,
): Promise<StorageUploadFetchResponse> {
  let lastNetworkError: unknown = null;
  let lastTransientResponse: StorageUploadFetchResponse | null = null;

  for (let i = 0; i < attempts.length; i++) {
    if (signal?.aborted) {
      const abortErr = new Error('Upload was cancelled.');
      abortErr.name = 'AbortError';
      throw abortErr;
    }

    const attempt = attempts[i];
    const hasMoreAttempts = i < attempts.length - 1;

    try {
      const response = await sender(attempt);
      if (response.ok) {
        return response;
      }
      // Retry only on transient gateway errors or 405 (if an older worker only accepted PUT before deploy)
      const isRetryableStatus =
        response.status === 405
        || response.status === 502
        || response.status === 503
        || response.status === 504;
      if (!isRetryableStatus || !hasMoreAttempts) {
        return response;
      }
      lastTransientResponse = response;
    } catch (err) {
      if (!isRetryableNetworkUploadError(err) || !hasMoreAttempts) {
        throw err;
      }
      lastNetworkError = err;
    }
  }

  if (lastTransientResponse) return lastTransientResponse;
  throw lastNetworkError instanceof Error
    ? lastNetworkError
    : new Error('Upload failed due to a network connection error.');
}
