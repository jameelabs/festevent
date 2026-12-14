const ENC_PREFIX = 'enc:v1:';
const STORAGE_UPLOAD_SCOPE = 'festevent-storage-upload-v1';
const STORAGE_DOWNLOAD_SCOPE = 'festevent-storage-download-v1';

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(input: string): Uint8Array {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (input.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function deriveAesKey(masterSecret: string, usage: ('encrypt' | 'decrypt')[]): Promise<CryptoKey> {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(`festevent-secret-key-v1:${masterSecret}`),
  );
  return crypto.subtle.importKey('raw', digest, { name: 'AES-GCM' }, false, usage);
}

export async function encryptSecret(plaintext: string, masterSecret: string): Promise<string> {
  if (!masterSecret || !masterSecret.trim()) {
    throw new Error('Server encryption secret is not configured');
  }
  const iv = new Uint8Array(12);
  crypto.getRandomValues(iv);
  const key = await deriveAesKey(masterSecret, ['encrypt']);
  const cipherBuffer = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv as unknown as BufferSource },
    key,
    new TextEncoder().encode(plaintext),
  );
  return `${ENC_PREFIX}${toBase64Url(iv)}:${toBase64Url(new Uint8Array(cipherBuffer))}`;
}

export async function decryptSecret(stored: string, masterSecret: string): Promise<string> {
  if (!stored) return '';
  if (!stored.startsWith(ENC_PREFIX)) {
    // Backward compatibility with legacy unencrypted rows
    return stored;
  }
  const rest = stored.slice(ENC_PREFIX.length);
  const sep = rest.indexOf(':');
  if (sep <= 0) {
    throw new Error('Malformed encrypted secret payload');
  }
  const iv = fromBase64Url(rest.slice(0, sep));
  const cipherBytes = fromBase64Url(rest.slice(sep + 1));
  const key = await deriveAesKey(masterSecret, ['decrypt']);
  const plainBuffer = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: iv as unknown as BufferSource },
    key,
    cipherBytes as unknown as BufferSource,
  );
  return new TextDecoder().decode(plainBuffer);
}

export function maskApiKey(rawKey: string): string {
  const clean = String(rawKey || '').trim();
  if (!clean) return '••••••••';
  if (clean.length <= 8) {
    return `${clean.slice(0, 2)}••••${clean.slice(-2)}`;
  }
  return `${clean.slice(0, 6)}••••${clean.slice(-4)}`;
}

export function normalizeStorageKey(raw: string): string {
  const trimmed = String(raw || '').trim().replace(/\\/g, '/');
  if (!trimmed || /[\u0000-\u001f\u007f]/.test(trimmed)) return '';
  const parts = trimmed
    .replace(/^\/+/, '')
    .split('/')
    .filter((segment) => segment.length > 0 && segment !== '.');
  if (parts.length === 0 || parts.some((segment) => segment === '..')) {
    return '';
  }
  return parts.join('/');
}

export function normalizePublicDomain(domain?: string): string {
  return String(domain || '')
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\/+$/, '');
}

async function computeUploadHmac(objectKey: string, exp: number, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(`${STORAGE_UPLOAD_SCOPE}:${secret}`),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign(
    'HMAC',
    key,
    new TextEncoder().encode(`PUT:${objectKey}:${exp}`),
  );
  return toBase64Url(new Uint8Array(sig));
}

async function computeDownloadHmac(objectKey: string, exp: number, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(`${STORAGE_DOWNLOAD_SCOPE}:${secret}`),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign(
    'HMAC',
    key,
    new TextEncoder().encode(`GET:${objectKey}:${exp}`),
  );
  return toBase64Url(new Uint8Array(sig));
}

export async function signStorageUploadToken(
  objectKey: string,
  exp: number,
  secret: string,
): Promise<string> {
  return computeUploadHmac(objectKey, exp, secret);
}

export async function signStorageDownloadToken(
  objectKey: string,
  exp: number,
  secret: string,
): Promise<string> {
  return computeDownloadHmac(objectKey, exp, secret);
}

export async function verifyStorageUploadToken(
  objectKey: string,
  expRaw: string | undefined,
  sigRaw: string | undefined,
  secret: string,
  nowSeconds = Math.floor(Date.now() / 1000),
): Promise<boolean> {
  if (!objectKey || !expRaw || !sigRaw || !secret) return false;
  const exp = Number.parseInt(expRaw, 10);
  if (!Number.isFinite(exp) || exp < nowSeconds) return false;
  const expected = await computeUploadHmac(objectKey, exp, secret);
  return timingSafeEqual(expected, sigRaw);
}

export async function verifyStorageDownloadToken(
  objectKey: string,
  expRaw: string | undefined,
  sigRaw: string | undefined,
  secret: string,
  nowSeconds = Math.floor(Date.now() / 1000),
): Promise<boolean> {
  if (!objectKey || !expRaw || !sigRaw || !secret) return false;
  const exp = Number.parseInt(expRaw, 10);
  if (!Number.isFinite(exp) || exp < nowSeconds) return false;
  const expected = await computeDownloadHmac(objectKey, exp, secret);
  return timingSafeEqual(expected, sigRaw);
}
