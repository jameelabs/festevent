// Pure D1 storage fallback chunking helpers so multi-MB uploads stay safely below
// Cloudflare D1's 1 MB single SQL parameter / row limit.

export const D1_CHUNK_RAW_BYTES = 450 * 1024; // ~600 KB base64 per row (well under D1 1 MB limit)
export const MAX_D1_FALLBACK_BYTES = 8 * 1024 * 1024; // 8 MB max fallback per object
export const CHUNKED_SENTINEL_PREFIX = '__CHUNKED__:';

export function uint8ArrayToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x2000; // 8192 bytes — safe for Function.apply stack limits everywhere
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    parts.push(String.fromCharCode.apply(null, slice as unknown as number[]));
  }
  return btoa(parts.join(''));
}

export function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export type D1EncodedPayload =
  | { mode: 'inline'; bodyBase64: string }
  | { mode: 'chunked'; sentinel: string; chunks: string[] };

export function splitBufferForD1(buffer: ArrayBuffer, rawChunkBytes = D1_CHUNK_RAW_BYTES): D1EncodedPayload {
  const bytes = new Uint8Array(buffer);
  if (bytes.byteLength <= rawChunkBytes) {
    return { mode: 'inline', bodyBase64: uint8ArrayToBase64(bytes) };
  }
  const chunks: string[] = [];
  for (let offset = 0; offset < bytes.byteLength; offset += rawChunkBytes) {
    const slice = bytes.subarray(offset, Math.min(offset + rawChunkBytes, bytes.byteLength));
    chunks.push(uint8ArrayToBase64(slice));
  }
  return {
    mode: 'chunked',
    sentinel: `${CHUNKED_SENTINEL_PREFIX}${chunks.length}`,
    chunks,
  };
}

export function parseChunkedSentinel(bodyBase64: string | null | undefined): number | null {
  if (!bodyBase64 || !bodyBase64.startsWith(CHUNKED_SENTINEL_PREFIX)) return null;
  const count = Number(bodyBase64.slice(CHUNKED_SENTINEL_PREFIX.length));
  if (!Number.isInteger(count) || count <= 0) return null;
  return count;
}

export function reassembleChunksToBytes(chunks: string[]): Uint8Array {
  const decoded = chunks.map((chunk) => base64ToUint8Array(chunk));
  const totalLength = decoded.reduce((sum, arr) => sum + arr.byteLength, 0);
  const merged = new Uint8Array(totalLength);
  let offset = 0;
  for (const part of decoded) {
    merged.set(part, offset);
    offset += part.byteLength;
  }
  return merged;
}
