import { jsPDF } from 'jspdf';

export interface ExportDeliveryResult {
  method: 'download' | 'share' | 'preview';
  filename: string;
  mimeType: string;
  blob: Blob;
  objectUrl: string;
}

export interface PdfPosterPage {
  dataUrl: string;
  width: number;
  height: number;
}

const REVOKE_DELAY_MS = 60_000;

export function sanitizeExportFilename(baseName: string, extension: 'png' | 'pdf' | 'zip'): string {
  const cleaned = String(baseName || 'festival-poster')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 72);
  return `${cleaned || 'festival-poster'}.${extension}`;
}

export function isIOSSafariBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isIOS = /iPad|iPhone|iPod/i.test(ua)
    || (navigator.platform === 'MacIntel' && (navigator.maxTouchPoints || 0) > 1);
  const isSafari = /Safari/i.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/i.test(ua);
  return isIOS && isSafari;
}

export function isMobileTouchBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return /Android|iPhone|iPad|iPod|Mobile/i.test(ua)
    || (typeof window !== 'undefined' && window.innerWidth < 1024 && (navigator.maxTouchPoints || 0) > 0);
}

export function dataUrlToBlob(dataUrl: string): Blob {
  const [header, base64] = dataUrl.split(',');
  const mimeMatch = header?.match(/data:([^;]+);base64/i);
  const mimeType = mimeMatch?.[1] || 'image/png';
  const binary = atob(base64 || '');
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read poster image for PDF export.'));
    reader.readAsDataURL(blob);
  });
}

export async function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  if (typeof canvas.toBlob === 'function') {
    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((value) => resolve(value), 'image/png');
    });
    if (blob && blob.size > 0) return blob;
  }
  return dataUrlToBlob(canvas.toDataURL('image/png'));
}

/**
 * Generates a print-ready single or multi-page PDF Blob from one or more rendered poster pages.
 */
export async function buildPdfBlobFromPages(pages: readonly PdfPosterPage[]): Promise<Blob> {
  if (!pages.length) {
    throw new Error('No poster pages available to export as PDF.');
  }

  const first = pages[0];
  const toPt = (px: number) => Math.max(72, Math.round(px * 0.75));
  const firstW = toPt(first.width || 1080);
  const firstH = toPt(first.height || 1080);

  const doc = new jsPDF({
    orientation: firstW >= firstH ? 'landscape' : 'portrait',
    unit: 'pt',
    format: [firstW, firstH],
    compress: true,
  });

  pages.forEach((page, index) => {
    const pageW = toPt(page.width || 1080);
    const pageH = toPt(page.height || 1080);
    if (index > 0) {
      doc.addPage([pageW, pageH], pageW >= pageH ? 'landscape' : 'portrait');
    }
    const format = page.dataUrl.startsWith('data:image/jpeg') ? 'JPEG' : 'PNG';
    doc.addImage(page.dataUrl, format, 0, 0, pageW, pageH, undefined, 'FAST');
  });

  return doc.output('blob');
}

export interface ZipFileEntry {
  filename: string;
  data: Uint8Array;
}

let cachedCrc32Table: Uint32Array | null = null;

function getCrc32Table(): Uint32Array {
  if (cachedCrc32Table) return cachedCrc32Table;
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[i] = c >>> 0;
  }
  cachedCrc32Table = table;
  return table;
}

function computeCrc32(bytes: Uint8Array): number {
  const table = getCrc32Table();
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    crc = table[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/**
 * Builds a standard uncompressed (Store) ZIP archive Blob from in-memory poster files.
 * Works reliably across desktop browsers, Android Chrome, and iOS Safari with zero external dependencies.
 */
export function buildZipBlobFromFiles(entries: readonly ZipFileEntry[]): Blob {
  if (!entries.length) {
    throw new Error('No poster files available to bundle into a ZIP archive.');
  }

  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const safeName = entry.filename.replace(/^[\\/]+/, '').replace(/\.\./g, '') || 'poster.png';
    const nameBytes = encoder.encode(safeName);
    const data = entry.data;
    const crc = computeCrc32(data);
    const size = data.length;

    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true); // Local file header signature
    lv.setUint16(4, 20, true); // Version needed to extract
    lv.setUint16(6, 0x0800, true); // UTF-8 filename flag
    lv.setUint16(8, 0, true); // Compression method: 0 (store)
    lv.setUint16(10, 0, true); // Mod time
    lv.setUint16(12, 0, true); // Mod date
    lv.setUint32(14, crc, true);
    lv.setUint32(18, size, true);
    lv.setUint32(22, size, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader, data);

    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true); // Central directory signature
    cv.setUint16(4, 20, true); // Version made by
    cv.setUint16(6, 20, true); // Version needed
    cv.setUint16(8, 0x0800, true); // UTF-8 flag
    cv.setUint16(10, 0, true); // Compression method: 0 (store)
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, size, true);
    cv.setUint32(24, size, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + data.length;
  }

  let centralSize = 0;
  for (const part of centralParts) centralSize += part.length;

  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true); // End of central directory signature
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const blobParts: BlobPart[] = [
    ...localParts.map((part) => new Uint8Array(part)),
    ...centralParts.map((part) => new Uint8Array(part)),
    new Uint8Array(eocd),
  ];

  return new Blob(blobParts, { type: 'application/zip' });
}

/**
 * Triggers a reliable download on Desktop & Android Chrome, and uses Web Share /
 * preview recovery on iOS Safari so exports never fail silently.
 */
export async function deliverExportBlob(
  blob: Blob,
  filename: string,
  options?: { preferShareOnMobile?: boolean },
): Promise<ExportDeliveryResult> {
  const mimeType = blob.type || (filename.endsWith('.pdf') ? 'application/pdf' : 'image/png');
  const objectUrl = URL.createObjectURL(blob);

  const scheduleCleanup = () => {
    if (typeof window !== 'undefined') {
      window.setTimeout(() => {
        try {
          URL.revokeObjectURL(objectUrl);
        } catch {
          // ignore
        }
      }, REVOKE_DELAY_MS);
    }
  };

  const iosSafari = isIOSSafariBrowser();
  const shouldTryShare = Boolean(options?.preferShareOnMobile) && iosSafari;

  if (shouldTryShare && typeof navigator !== 'undefined' && typeof navigator.share === 'function' && typeof File !== 'undefined') {
    try {
      const shareFile = new File([blob], filename, { type: mimeType });
      if (!navigator.canShare || navigator.canShare({ files: [shareFile] })) {
        await navigator.share({
          files: [shareFile],
          title: filename,
        });
        scheduleCleanup();
        return { method: 'share', filename, mimeType, blob, objectUrl };
      }
    } catch (shareErr: any) {
      if (shareErr?.name === 'AbortError') {
        scheduleCleanup();
        return { method: 'preview', filename, mimeType, blob, objectUrl };
      }
      // Fall through to anchor download / preview recovery
    }
  }

  if (typeof document !== 'undefined') {
    try {
      const anchor = document.createElement('a');
      anchor.href = objectUrl;
      anchor.download = filename;
      anchor.rel = 'noopener';
      anchor.style.display = 'none';
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      scheduleCleanup();
      return {
        // On iOS Safari, anchor download can be ignored inside embedded iframes; return 'preview' so the UI also surfaces a direct tap-to-save sheet.
        method: iosSafari ? 'preview' : 'download',
        filename,
        mimeType,
        blob,
        objectUrl,
      };
    } catch {
      // Fall through to preview recovery
    }
  }

  return { method: 'preview', filename, mimeType, blob, objectUrl };
}

/**
 * Finds the active Poster Studio Konva canvas or triggers a clean Stage capture.
 */
export function findStudioCanvasElement(): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  return (
    document.querySelector('[data-testid="studio-canvas-stage"] .konvajs-content canvas')
    || document.querySelector('[data-testid="studio-canvas-stage"] canvas')
    || document.querySelector('.konvajs-content canvas')
  ) as HTMLCanvasElement | null;
}
