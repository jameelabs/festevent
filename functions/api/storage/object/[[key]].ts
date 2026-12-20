type Environment = {
  FESTEVENT_API_URL?: string;
  EXPO_PUBLIC_API_URL?: string;
};

type PagesContext = {
  request: Request;
  env: Environment;
  params: { key?: string | string[] };
};

const DEFAULT_API_BASE = 'https://api.jameelabs.com';
const MAX_PROXY_UPLOAD_BYTES = 50 * 1024 * 1024;
const ALLOWED_FORWARD_HEADERS = [
  'authorization',
  'content-type',
  'if-none-match',
  'x-client-info',
  'x-d1-bookmark',
];

function jsonError(message: string, status: number): Response {
  return new Response(JSON.stringify({ error: message, message }), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'private, no-store, max-age=0',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

function resolveUpstreamBase(env: Environment): string | null {
  const raw = (env.FESTEVENT_API_URL || env.EXPO_PUBLIC_API_URL || DEFAULT_API_BASE)
    .trim()
    .replace(/\/+$/, '');
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:') return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

function extractValidatedObjectKey(params: { key?: string | string[] }, requestUrl: URL): string | null {
  const rawSegments = Array.isArray(params.key)
    ? params.key
    : typeof params.key === 'string' && params.key.length > 0
      ? params.key.split('/')
      : requestUrl.pathname.replace(/^\/api\/storage\/object\/?/, '').split('/');

  const cleanSegments: string[] = [];
  for (const segment of rawSegments) {
    if (!segment) continue;
    let decoded: string;
    try {
      decoded = decodeURIComponent(segment);
    } catch {
      return null;
    }
    if (
      !decoded
      || decoded === '.'
      || decoded === '..'
      || decoded.includes('..')
      || decoded.includes('\\')
      || decoded.includes('\0')
    ) {
      return null;
    }
    cleanSegments.push(encodeURIComponent(decoded));
  }
  return cleanSegments.length > 0 ? cleanSegments.join('/') : null;
}

async function proxyStorageRequest({ request, env, params }: PagesContext): Promise<Response> {
  const method = request.method.toUpperCase();
  if (!['GET', 'HEAD', 'PUT', 'POST', 'DELETE'].includes(method)) {
    return jsonError('Method not allowed', 405);
  }

  const upstreamOrigin = resolveUpstreamBase(env);
  if (!upstreamOrigin) {
    return jsonError('Upstream storage API is not configured securely.', 503);
  }

  const requestUrl = new URL(request.url);
  const encodedKey = extractValidatedObjectKey(params, requestUrl);
  if (!encodedKey) {
    return jsonError('Invalid or missing storage object key.', 400);
  }

  // Prevent accidental proxy loops if API_BASE_URL points to the Pages host itself
  if (upstreamOrigin === requestUrl.origin) {
    return jsonError('Storage proxy loop detected.', 502);
  }

  const forwardHeaders = new Headers();
  for (const name of ALLOWED_FORWARD_HEADERS) {
    const val = request.headers.get(name);
    if (val) forwardHeaders.set(name, val);
  }

  const contentLengthHeader = Number(request.headers.get('content-length') || 0);
  if (Number.isFinite(contentLengthHeader) && contentLengthHeader > MAX_PROXY_UPLOAD_BYTES) {
    return jsonError('File exceeds maximum allowed size (50MB).', 413);
  }

  let body: ArrayBuffer | undefined;
  if (method === 'PUT' || method === 'POST') {
    body = await request.arrayBuffer();
    if (body.byteLength > MAX_PROXY_UPLOAD_BYTES) {
      return jsonError('File exceeds maximum allowed size (50MB).', 413);
    }
  }

  const upstreamMethod = method === 'POST' ? 'PUT' : method;
  const upstreamUrl = `${upstreamOrigin}/api/storage/object/${encodedKey}${requestUrl.search}`;

  try {
    const upstreamResponse = await fetch(upstreamUrl, {
      method: upstreamMethod,
      headers: forwardHeaders,
      ...(body !== undefined ? { body } : {}),
    });

    const responseHeaders = new Headers();
    for (const key of ['content-type', 'etag', 'cache-control', 'x-d1-bookmark']) {
      const value = upstreamResponse.headers.get(key);
      if (value) responseHeaders.set(key, value);
    }
    responseHeaders.set('X-Content-Type-Options', 'nosniff');

    return new Response(upstreamResponse.body, {
      status: upstreamResponse.status,
      headers: responseHeaders,
    });
  } catch {
    return jsonError('Could not reach storage server. Please check your connection and try again.', 502);
  }
}

export async function onRequest(context: PagesContext): Promise<Response> {
  return proxyStorageRequest(context);
}
