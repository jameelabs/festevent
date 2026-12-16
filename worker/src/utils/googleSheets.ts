const MAX_GOOGLE_SHEET_BYTES = 5 * 1024 * 1024; // 5 MB
const FETCH_TIMEOUT_MS = 12_000;
const MAX_REDIRECTS = 4;

export interface ParsedGoogleSheetLink {
  spreadsheetId: string;
  gid: string | null;
}

export function isAllowedGoogleRedirectHost(hostname: string): boolean {
  const host = hostname.trim().toLowerCase();
  return (
    host === 'docs.google.com' ||
    host === 'drive.google.com' ||
    host.endsWith('.docs.google.com') ||
    host.endsWith('.googleusercontent.com')
  );
}

export function parseGoogleSheetUrl(rawUrl: string): ParsedGoogleSheetLink | null {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return null;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:') return null;
  if (parsed.hostname.toLowerCase() !== 'docs.google.com') return null;

  const match = parsed.pathname.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]{10,128})(?:\/|$)/);
  if (!match) return null;

  const spreadsheetId = match[1];
  let gid: string | null = null;

  const queryGid = parsed.searchParams.get('gid');
  if (queryGid && /^\d{1,20}$/.test(queryGid)) {
    gid = queryGid;
  } else if (parsed.hash) {
    const hashMatch = parsed.hash.match(/gid=(\d{1,20})/);
    if (hashMatch) {
      gid = hashMatch[1];
    }
  }

  return { spreadsheetId, gid };
}

export function buildCanonicalGoogleSheetCsvUrl(spreadsheetId: string, gid: string | null): string {
  const base = `https://docs.google.com/spreadsheets/d/${encodeURIComponent(spreadsheetId)}/export?format=csv`;
  return gid ? `${base}&gid=${encodeURIComponent(gid)}` : base;
}

export interface GoogleSheetFetchResult {
  ok: true;
  csv: string;
  spreadsheetId: string;
  gid: string | null;
  byteLength: number;
}

export interface GoogleSheetFetchError {
  ok: false;
  status: 400 | 403 | 413 | 502 | 504;
  error: string;
  message: string;
}

export async function fetchGoogleSheetCsv(
  rawUrl: string,
  fetchImpl: typeof fetch = fetch,
): Promise<GoogleSheetFetchResult | GoogleSheetFetchError> {
  const parsed = parseGoogleSheetUrl(rawUrl);
  if (!parsed) {
    return {
      ok: false,
      status: 400,
      error: 'INVALID_GOOGLE_SHEET_URL',
      message: 'Please paste a valid Google Sheets link (https://docs.google.com/spreadsheets/d/...).',
    };
  }

  let currentUrl = buildCanonicalGoogleSheetCsvUrl(parsed.spreadsheetId, parsed.gid);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    let response: Response | null = null;

    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      const targetUrl = new URL(currentUrl);
      if (targetUrl.protocol !== 'https:' || !isAllowedGoogleRedirectHost(targetUrl.hostname)) {
        return {
          ok: false,
          status: 403,
          error: 'DISALLOWED_REDIRECT',
          message: 'Blocked redirect outside Google Sheets.',
        };
      }

      const res = await fetchImpl(currentUrl, {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          Accept: 'text/csv, text/plain;q=0.9',
          'User-Agent': 'Festevent-SheetImport/1.0',
        },
      });

      if (res.status >= 300 && res.status < 400) {
        const location = res.headers.get('location');
        if (!location) {
          return {
            ok: false,
            status: 502,
            error: 'INVALID_REDIRECT',
            message: 'Google Sheets returned an empty redirect.',
          };
        }
        const resolved = new URL(location, currentUrl);
        if (resolved.hostname.toLowerCase() === 'accounts.google.com') {
          return {
            ok: false,
            status: 403,
            error: 'SHEET_NOT_PUBLIC',
            message:
              'This Google Sheet is private. Click Share in Google Sheets and set General access to "Anyone with the link" (Viewer).',
          };
        }
        currentUrl = resolved.toString();
        continue;
      }

      response = res;
      break;
    }

    if (!response) {
      return {
        ok: false,
        status: 502,
        error: 'TOO_MANY_REDIRECTS',
        message: 'Too many redirects while loading the Google Sheet.',
      };
    }

    if (response.status === 401 || response.status === 403) {
      return {
        ok: false,
        status: 403,
        error: 'SHEET_NOT_PUBLIC',
        message:
          'This Google Sheet is not shared publicly. Set General access to "Anyone with the link" (Viewer) and try again.',
      };
    }

    if (!response.ok) {
      return {
        ok: false,
        status: 502,
        error: 'GOOGLE_SHEET_FETCH_FAILED',
        message: `Could not load Google Sheet (status ${response.status}). Verify the link and sharing permissions.`,
      };
    }

    const contentLengthHeader = response.headers.get('content-length');
    if (contentLengthHeader && Number(contentLengthHeader) > MAX_GOOGLE_SHEET_BYTES) {
      return {
        ok: false,
        status: 413,
        error: 'SHEET_TOO_LARGE',
        message: 'Google Sheet exceeds the 5 MB import limit. Split it into smaller sheets and try again.',
      };
    }

    const buffer = await response.arrayBuffer();
    if (buffer.byteLength > MAX_GOOGLE_SHEET_BYTES) {
      return {
        ok: false,
        status: 413,
        error: 'SHEET_TOO_LARGE',
        message: 'Google Sheet exceeds the 5 MB import limit. Split it into smaller sheets and try again.',
      };
    }

    const csv = new TextDecoder('utf-8').decode(buffer);
    const trimmedHead = csv.trimStart().slice(0, 200).toLowerCase();
    const contentType = (response.headers.get('content-type') || '').toLowerCase();
    if (
      contentType.includes('text/html') ||
      trimmedHead.startsWith('<!doctype html') ||
      trimmedHead.startsWith('<html')
    ) {
      return {
        ok: false,
        status: 403,
        error: 'SHEET_NOT_PUBLIC',
        message:
          'This Google Sheet requires sign-in. Open Share in Google Sheets and set General access to "Anyone with the link" (Viewer).',
      };
    }

    if (!csv.trim()) {
      return {
        ok: false,
        status: 400,
        error: 'EMPTY_SHEET',
        message: 'The Google Sheet tab is empty.',
      };
    }

    return {
      ok: true,
      csv,
      spreadsheetId: parsed.spreadsheetId,
      gid: parsed.gid,
      byteLength: buffer.byteLength,
    };
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      return {
        ok: false,
        status: 504,
        error: 'SHEET_FETCH_TIMEOUT',
        message: 'Timed out while loading the Google Sheet. Please try again.',
      };
    }
    return {
      ok: false,
      status: 502,
      error: 'GOOGLE_SHEET_FETCH_ERROR',
      message: err?.message || 'Failed to fetch Google Sheet.',
    };
  } finally {
    clearTimeout(timer);
  }
}
