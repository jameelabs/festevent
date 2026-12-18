export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
]);

const EXTENSION_TO_MIME: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  jfif: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  avif: 'image/avif',
  svg: 'image/svg+xml',
  pdf: 'application/pdf',
  ttf: 'font/ttf',
  otf: 'font/otf',
  woff: 'font/woff',
  woff2: 'font/woff2',
  json: 'application/json',
  csv: 'text/csv',
  zip: 'application/zip',
};

const MIME_TO_EXTENSION: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/pjpeg': 'jpg',
  'image/png': 'png',
  'image/x-png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/avif': 'avif',
  'image/svg+xml': 'svg',
  'application/pdf': 'pdf',
};

/**
 * Normalizes file extensions extracted from filenames or MIME types.
 */
export function normalizeUploadExtension(
  fileNameOrExt?: string | null,
  mimeType?: string | null,
  fallback = 'jpg',
): string {
  const rawMime = String(mimeType || '').split(';')[0].trim().toLowerCase();
  if (rawMime && MIME_TO_EXTENSION[rawMime]) {
    return MIME_TO_EXTENSION[rawMime];
  }

  const raw = String(fileNameOrExt || '').trim();
  if (raw) {
    const cleanPath = raw.split(/[?#]/, 1)[0];
    const segment = cleanPath.includes('.') ? cleanPath.split('.').pop() || '' : cleanPath;
    const normalized = segment.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (normalized === 'jpeg' || normalized === 'jfif') return 'jpg';
    if (normalized) return normalized;
  }

  return fallback;
}

/**
 * Resolves a canonical MIME content type from browser File.type and file extension.
 * Handles common browser quirks such as empty file.type, application/octet-stream,
 * image/jpg, image/pjpeg, and image/x-png.
 */
export function resolveUploadContentType(
  rawFileType?: string | null,
  fileNameOrExt?: string | null,
  fallback = 'application/octet-stream',
): string {
  const mime = String(rawFileType || '').split(';')[0].trim().toLowerCase();

  if (mime === 'image/jpg' || mime === 'image/pjpeg') return 'image/jpeg';
  if (mime === 'image/x-png') return 'image/png';
  if (mime && mime !== 'application/octet-stream' && mime !== 'binary/octet-stream') {
    return mime;
  }

  const ext = normalizeUploadExtension(fileNameOrExt, '', '');
  if (ext && EXTENSION_TO_MIME[ext]) {
    return EXTENSION_TO_MIME[ext];
  }

  return fallback;
}

/**
 * Parses Backblaze B2 S3-compatible XML or JSON error payloads into a concise human-readable reason.
 */
export function parseB2ErrorMessage(status: number, rawBody?: string | null): string {
  const body = String(rawBody || '').trim();
  if (!body) {
    return status ? `HTTP ${status}` : 'Unknown storage error';
  }

  const codeMatch = body.match(/<Code>([^<]+)<\/Code>/i);
  const msgMatch = body.match(/<Message>([^<]+)<\/Message>/i);
  if (codeMatch || msgMatch) {
    const code = codeMatch?.[1]?.trim();
    const message = msgMatch?.[1]?.trim();
    if (code && message) return `HTTP ${status} (${code}): ${message}`;
    return `HTTP ${status}: ${code || message}`;
  }

  try {
    const parsed = JSON.parse(body) as { code?: string; message?: string; error?: string };
    const detail = parsed.message || parsed.error || parsed.code;
    if (detail) return `HTTP ${status}: ${detail}`;
  } catch {
    // plain text fallback
  }

  return `HTTP ${status}: ${body.slice(0, 180)}`;
}
