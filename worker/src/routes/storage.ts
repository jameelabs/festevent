import { Hono } from 'hono';
import type { AppContext, AuthUser, Env } from '../types';
import {
  normalizePublicDomain,
  normalizeStorageKey,
  signStorageDownloadToken,
  signStorageUploadToken,
  verifyStorageDownloadToken,
  verifyStorageUploadToken,
} from '../utils/secretCrypto.ts';
import { extractB2ErrorDetail, fetchB2Object, isB2Configured, isB2Selected } from '../utils/b2.ts';
import {
  base64ToUint8Array,
  MAX_D1_FALLBACK_BYTES,
  parseChunkedSentinel,
  reassembleChunksToBytes,
  splitBufferForD1,
} from '../utils/storageFallback.ts';

export const storageRoutes = new Hono<AppContext>();
export const publicFileRoutes = new Hono<AppContext>();

async function objectBelongsToTenant(env: Env, objectKey: string, tenantId: string): Promise<boolean> {
  const parts = objectKey.split('/');
  let ownerTenantId: string | null = null;

  if (parts[0] === 'festivals' && parts[1]) {
    const festival = await env.DB.prepare(
      `SELECT tenant_id FROM festival_calendar WHERE id = ? LIMIT 1`,
    )
      .bind(parts[1])
      .first<{ tenant_id: string }>();
    ownerTenantId = festival?.tenant_id || null;
  } else if (parts[0] === 'cons-assets' && parts[1] === 'posters' && parts[2]) {
    const festival = await env.DB.prepare(
      `SELECT tenant_id FROM festival_calendar WHERE id = ? LIMIT 1`,
    )
      .bind(parts[2])
      .first<{ tenant_id: string }>();
    ownerTenantId = festival?.tenant_id || null;
  } else if (parts[0] === 'tenants' && parts[1]) {
    ownerTenantId = parts[1];
  }

  if (ownerTenantId !== null) return ownerTenantId === tenantId;

  const metadata = await env.DB.prepare(
    `SELECT tenant_id FROM file_metadata WHERE object_key = ? LIMIT 1`,
  )
    .bind(objectKey)
    .first<{ tenant_id: string }>();
  return metadata?.tenant_id === tenantId;
}

const STORAGE_ADMIN_ROLES = new Set([
  'admin',
  'tenant_admin',
  'super_admin',
  'festival_admin',
  'root_admin',
  'org_admin',
]);

async function canManageObject(env: Env, user: AuthUser | null, objectKey: string): Promise<boolean> {
  if (!user) return false;
  const role = String(user.role || '').trim().toLowerCase();
  if (!user.is_superadmin && !STORAGE_ADMIN_ROLES.has(role)) return false;
  if (user.is_superadmin) return true;
  if (!user.tenant_id) return false;
  return objectBelongsToTenant(env, objectKey, user.tenant_id);
}

async function isPublicObject(env: Env, objectKey: string): Promise<boolean> {
  const [metadata, generatedAsset] = await env.DB.batch([
    env.DB.prepare(
      `SELECT 1 AS is_public FROM file_metadata WHERE object_key = ? AND visibility = 'public' LIMIT 1`,
    ).bind(objectKey),
    env.DB.prepare(
      `SELECT 1 AS is_public FROM generated_assets WHERE storage_path = ? AND public_visible = 1 LIMIT 1`,
    ).bind(objectKey),
  ]);
  return Boolean(metadata.results?.length || generatedAsset.results?.length);
}

const MAX_UPLOAD_BYTES = 50 * 1024 * 1024; // 50 MB hard cap per object
const PRESIGN_TTL_SECONDS = 900; // 15 minutes
const PUBLIC_CACHE_CONTROL = 'public, max-age=31536000, immutable';
const PUBLIC_FILE_CACHE_CONTROL = 'public, max-age=31536000, immutable';
const PRIVATE_CACHE_CONTROL = 'private, no-store';

function getPublicFileUrl(env: Env, origin: string, objectKey: string): string {
  const cleanDomain = normalizePublicDomain(env.B2_CDN_DOMAIN);
  const encodedKey = objectKey.split('/').map(encodeURIComponent).join('/');
  return cleanDomain
    ? `https://${cleanDomain}/file/${encodedKey}`
    : `${origin}/file/${encodedKey}`;
}

function getPublicFileCacheKey(env: Env, origin: string, objectKey: string): Request {
  return new Request(getPublicFileUrl(env, origin, objectKey), { method: 'GET' });
}

async function invalidatePublicFileCache(env: Env, origin: string, objectKey: string): Promise<void> {
  try {
    const encodedKey = objectKey.split('/').map(encodeURIComponent).join('/');
    await Promise.allSettled([
      caches.default.delete(getPublicFileCacheKey(env, origin, objectKey)),
      caches.default.delete(new Request(`${origin}/api/storage/object/${encodedKey}`, { method: 'GET' })),
    ]);
  } catch {
    // Cache invalidation is best-effort and must never fail uploads or deletes.
  }
}

async function sha256ArrayBufferHex(buffer: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', buffer);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

let d1FallbackTablesReady = false;

async function ensureD1FallbackTables(db: Env['DB']): Promise<void> {
  if (d1FallbackTablesReady) return;
  await db.batch([
    db.prepare(
      `CREATE TABLE IF NOT EXISTS storage_objects (
        object_key TEXT PRIMARY KEY,
        content_type TEXT NOT NULL DEFAULT 'application/octet-stream',
        content_length INTEGER NOT NULL DEFAULT 0,
        etag TEXT NOT NULL,
        body_base64 TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
      )`,
    ),
    db.prepare(
      `CREATE TABLE IF NOT EXISTS storage_object_chunks (
        object_key TEXT NOT NULL,
        chunk_index INTEGER NOT NULL,
        chunk_base64 TEXT NOT NULL,
        PRIMARY KEY (object_key, chunk_index)
      )`,
    ),
  ]);
  d1FallbackTablesReady = true;
}

async function putD1FallbackObject(
  db: Env['DB'],
  params: { objectKey: string; contentType: string; etag: string; buf: ArrayBuffer },
): Promise<void> {
  await ensureD1FallbackTables(db);
  const now = new Date().toISOString();
  const encoded = splitBufferForD1(params.buf);
  const bodyField = encoded.mode === 'inline' ? encoded.bodyBase64 : encoded.sentinel;

  await db
    .prepare(
      `INSERT INTO storage_objects (object_key, content_type, content_length, etag, body_base64, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(object_key) DO UPDATE SET
         content_type = excluded.content_type,
         content_length = excluded.content_length,
         etag = excluded.etag,
         body_base64 = excluded.body_base64,
         updated_at = excluded.updated_at`,
    )
    .bind(params.objectKey, params.contentType, params.buf.byteLength, params.etag, bodyField, now, now)
    .run();

  await db.prepare(`DELETE FROM storage_object_chunks WHERE object_key = ?`).bind(params.objectKey).run();

  if (encoded.mode === 'chunked') {
    for (let i = 0; i < encoded.chunks.length; i++) {
      await db
        .prepare(
          `INSERT INTO storage_object_chunks (object_key, chunk_index, chunk_base64)
           VALUES (?, ?, ?)`,
        )
        .bind(params.objectKey, i, encoded.chunks[i])
        .run();
    }
  }
}

async function getD1FallbackMeta(
  db: Env['DB'],
  objectKey: string,
): Promise<{ content_type: string; content_length: number; etag: string } | null> {
  try {
    return await db
      .prepare(`SELECT content_type, content_length, etag FROM storage_objects WHERE object_key = ? LIMIT 1`)
      .bind(objectKey)
      .first<{ content_type: string; content_length: number; etag: string }>();
  } catch {
    return null;
  }
}

async function getD1FallbackObject(
  db: Env['DB'],
  objectKey: string,
): Promise<{ contentType: string; etag: string; bytes: Uint8Array } | null> {
  try {
    const row = await db
      .prepare(`SELECT content_type, etag, body_base64 FROM storage_objects WHERE object_key = ? LIMIT 1`)
      .bind(objectKey)
      .first<{ content_type: string; etag: string; body_base64: string }>();
    if (!row) return null;

    const chunkCount = parseChunkedSentinel(row.body_base64);
    let bytes: Uint8Array;
    if (chunkCount !== null) {
      const chunkRes = await db
        .prepare(
          `SELECT chunk_base64 FROM storage_object_chunks WHERE object_key = ? ORDER BY chunk_index ASC`,
        )
        .bind(objectKey)
        .all<{ chunk_base64: string }>();
      const rows = chunkRes.results ?? [];
      if (rows.length !== chunkCount) return null;
      bytes = reassembleChunksToBytes(rows.map((r) => r.chunk_base64));
    } else {
      bytes = base64ToUint8Array(row.body_base64);
    }
    return {
      contentType: row.content_type || 'application/octet-stream',
      etag: row.etag,
      bytes,
    };
  } catch {
    return null;
  }
}

async function deleteD1FallbackObject(db: Env['DB'], objectKey: string): Promise<void> {
  try {
    await db.prepare(`DELETE FROM storage_object_chunks WHERE object_key = ?`).bind(objectKey).run();
    await db.prepare(`DELETE FROM storage_objects WHERE object_key = ?`).bind(objectKey).run();
  } catch {
    // Ignore if fallback tables do not exist yet.
  }
}

export async function handleStoragePresign(
  env: AppContext['Bindings'],
  origin: string,
  body: { objectKey?: string; contentType?: string; operation?: string; visibility?: string },
  user: AuthUser | null,
) {
  const objectKey = normalizeStorageKey(String(body.objectKey || ''));
  const contentType = String(body.contentType || 'application/octet-stream');
  const operation = String(body.operation || 'upload').toLowerCase();
  const visibility = body.visibility === 'public' || body.visibility === 'signed'
    ? body.visibility
    : 'private';
  const bucket = env.B2_BUCKET_NAME || env.STORAGE_BUCKET_NAME || 'festevent-assets';

  if (!objectKey) {
    return { status: 400 as const, payload: { error: 'Valid objectKey is required' } };
  }

  if (!user) {
    return {
      status: 401 as const,
      payload: { error: 'Authentication required for storage operations' },
    };
  }
  if (!(await canManageObject(env, user, objectKey))) {
    return { status: 403 as const, payload: { error: 'Tenant administrator access is required for this object.' } };
  }
  if (isB2Selected(env) && !isB2Configured(env)) {
    return { status: 503 as const, payload: { error: 'Backblaze B2 storage is not fully configured.' } };
  }
  if ((operation === 'upload' || operation === 'download') && !env.JWT_SECRET) {
    return {
      status: 503 as const,
      payload: { error: 'Storage signing is not configured.' },
    };
  }

  const encodedKey = objectKey.split('/').map(encodeURIComponent).join('/');
  const objectUrl = `${origin}/api/storage/object/${encodedKey}`;
  const publicUrl = visibility === 'public'
    ? getPublicFileUrl(env, origin, objectKey)
    : null;
  const storageBackend = isB2Configured(env) ? 'b2' : 'd1-fallback';

  if (operation === 'verify') {
    if (isB2Configured(env)) {
      try {
        const head = await fetchB2Object(env, 'HEAD', objectKey);
        if (head.ok) {
          return {
            status: 200 as const,
            payload: {
              exists: true,
              objectKey,
              bucket,
              storageBackend,
              publicUrl,
              contentType: head.headers.get('Content-Type') || contentType,
              contentLength: Number(head.headers.get('Content-Length') || 0),
              eTag: head.headers.get('ETag'),
            },
          };
        }
        if (head.status !== 404) {
          // Check D1 fallback before failing verification
          const fallbackRow = await getD1FallbackMeta(env.DB, objectKey);
          if (fallbackRow) {
            return {
              status: 200 as const,
              payload: {
                exists: true,
                objectKey,
                bucket,
                storageBackend: 'd1-fallback',
                publicUrl,
                contentType: fallbackRow.content_type,
                contentLength: Number(fallbackRow.content_length),
                eTag: fallbackRow.etag,
              },
            };
          }
          const detail = await extractB2ErrorDetail(head);
          return {
            status: 502 as const,
            payload: { error: `Backblaze B2 object verification failed (${detail}).` },
          };
        }
      } catch {
        // Fall through to D1 fallback check
      }
    }

    const row = await getD1FallbackMeta(env.DB, objectKey);

    if (!row) {
      return {
        status: 200 as const,
        payload: { exists: false, objectKey, bucket, storageBackend },
      };
    }
    return {
      status: 200 as const,
      payload: {
        exists: true,
        objectKey,
        bucket,
        storageBackend: 'd1-fallback',
        publicUrl,
        contentType: row.content_type,
        contentLength: Number(row.content_length),
        eTag: row.etag,
      },
    };
  }

  if (operation === 'delete') {
    if (isB2Configured(env)) {
      const result = await fetchB2Object(env, 'DELETE', objectKey);
      if (!result.ok && result.status !== 404) {
        return { status: 502 as const, payload: { error: 'Backblaze B2 object deletion failed.' } };
      }
    }
    await deleteD1FallbackObject(env.DB, objectKey);
    await invalidatePublicFileCache(env, origin, objectKey);
    return { status: 200 as const, payload: { deleted: true, objectKey, bucket, storageBackend } };
  }

  let signedUploadUrl = objectUrl;
  if (operation === 'upload' && env.JWT_SECRET) {
    const exp = Math.floor(Date.now() / 1000) + PRESIGN_TTL_SECONDS;
    const sig = await signStorageUploadToken(objectKey, exp, env.JWT_SECRET);
    signedUploadUrl = `${objectUrl}?exp=${exp}&sig=${encodeURIComponent(sig)}`;
  }

  let signedDownloadUrl = publicUrl || objectUrl;
  if (operation === 'download' && env.JWT_SECRET) {
    const exp = Math.floor(Date.now() / 1000) + PRESIGN_TTL_SECONDS;
    const sig = await signStorageDownloadToken(objectKey, exp, env.JWT_SECRET);
    signedDownloadUrl = `${objectUrl}?exp=${exp}&sig=${encodeURIComponent(sig)}`;
  }

  return {
    status: 200 as const,
    payload: {
      url: operation === 'upload' ? signedUploadUrl : operation === 'download' ? signedDownloadUrl : publicUrl,
      publicUrl,
      objectKey,
      bucket,
      storageBackend,
      contentType,
      operation,
    },
  };
}

storageRoutes.post('/presign', async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as {
    objectKey?: string;
    contentType?: string;
    operation?: string;
    visibility?: string;
  };
  const origin = new URL(c.req.url).origin;
  const result = await handleStoragePresign(c.env, origin, body, c.get('user'));
  return c.json(result.payload, result.status);
});

function safeDecodeStorageKey(pathname: string, prefix: string): string {
  const sliced = pathname.startsWith(prefix) ? pathname.slice(prefix.length) : '';
  try {
    return decodeURIComponent(sliced);
  } catch {
    return '';
  }
}

async function handleObjectUpload(c: any) {
  const prefix = '/api/storage/object/';
  const url = new URL(c.req.url);
  const rawKey = safeDecodeStorageKey(url.pathname, prefix);
  const objectKey = normalizeStorageKey(rawKey);
  if (!objectKey) return c.json({ error: 'Invalid or missing object key' }, 400);

  const authUser = c.get('user');
  if (authUser) {
    if (!(await canManageObject(c.env, authUser, objectKey))) {
      return c.json({ error: 'Tenant administrator access is required for this object.' }, 403);
    }
  } else {
    const expParam = url.searchParams.get('exp') || undefined;
    const sigParam = url.searchParams.get('sig') || undefined;
    const validToken = await verifyStorageUploadToken(objectKey, expParam, sigParam, c.env.JWT_SECRET);
    if (!validToken) {
      return c.json({ error: 'Unauthorized upload request' }, 401);
    }
  }
  if (isB2Selected(c.env) && !isB2Configured(c.env)) {
    return c.json({ error: 'Backblaze B2 storage is not fully configured.' }, 503);
  }

  const contentType = c.req.header('Content-Type') || 'application/octet-stream';
  const ifNoneMatch = (c.req.header('If-None-Match') || '').trim();
  const buf = await c.req.arrayBuffer();
  if (buf.byteLength > MAX_UPLOAD_BYTES) {
    return c.json({ error: 'File exceeds maximum allowed size (50MB)' }, 413);
  }

  const etag = `"${(await sha256ArrayBufferHex(buf)).slice(0, 32)}"`;

  let b2ErrorDetail = '';
  if (isB2Configured(c.env)) {
    try {
      if (ifNoneMatch === '*') {
        const existing = await fetchB2Object(c.env, 'HEAD', objectKey);
        if (existing.ok) {
          return c.json({ error: 'Object already exists' }, 412);
        }
        if (existing.status !== 404) {
          b2ErrorDetail = await extractB2ErrorDetail(existing);
        }
      }

      if (!b2ErrorDetail) {
        const putResult = await fetchB2Object(c.env, 'PUT', objectKey, buf, contentType);
        if (putResult.ok) {
          await invalidatePublicFileCache(c.env, new URL(c.req.url).origin, objectKey);
          const finalEtag = putResult.headers.get('ETag') || etag;
          c.header('ETag', finalEtag);
          return c.json(
            {
              ok: true,
              storageBackend: 'b2',
              objectKey,
              eTag: finalEtag,
              contentLength: buf.byteLength,
            },
            200,
          );
        }
        b2ErrorDetail = await extractB2ErrorDetail(putResult);
      }
    } catch (err: any) {
      b2ErrorDetail = err?.message || 'Network or signing error';
    }

    // If B2 upload failed and the object fits in chunked D1 fallback storage (<= 8 MB), persist to D1 instead of failing.
    if (buf.byteLength > MAX_D1_FALLBACK_BYTES) {
      return c.json(
        { error: `Backblaze B2 upload failed (${b2ErrorDetail}). File exceeds 8MB fallback limit.` },
        502,
      );
    }
    console.warn(`B2 upload failed for ${objectKey} (${b2ErrorDetail}); falling back to D1 storage_objects.`);
  }

  try {
    if (ifNoneMatch === '*') {
      const existing = await getD1FallbackMeta(c.env.DB, objectKey);
      if (existing) {
        return c.json({ error: 'Object already exists' }, 412);
      }
    }

    await putD1FallbackObject(c.env.DB, { objectKey, contentType, etag, buf });
  } catch (fallbackErr: any) {
    d1FallbackTablesReady = false;
    const fallbackDetail = fallbackErr?.message || 'D1 storage write failed';
    const message = b2ErrorDetail
      ? `Backblaze B2 upload failed (${b2ErrorDetail}); fallback storage also failed (${fallbackDetail}).`
      : `Storage upload failed (${fallbackDetail}).`;
    return c.json({ error: message, message }, 502);
  }

  await invalidatePublicFileCache(c.env, new URL(c.req.url).origin, objectKey);
  c.header('ETag', etag);
  return c.json(
    {
      ok: true,
      storageBackend: 'd1-fallback',
      objectKey,
      eTag: etag,
      contentLength: buf.byteLength,
    },
    200,
  );
}

storageRoutes.put('/object/*', handleObjectUpload);
storageRoutes.post('/object/*', handleObjectUpload);

storageRoutes.get('/object/*', async (c) => {
  const prefix = '/api/storage/object/';
  const path = new URL(c.req.url).pathname;
  const rawKey = safeDecodeStorageKey(path, prefix);
  const objectKey = normalizeStorageKey(rawKey);
  if (!objectKey) return c.json({ error: 'Invalid or missing object key' }, 400);

  const user = c.get('user');
  const publicObject = await isPublicObject(c.env, objectKey);
  if (!publicObject && !(await canManageObject(c.env, user, objectKey))) {
    const url = new URL(c.req.url);
    const validDownloadToken = await verifyStorageDownloadToken(
      objectKey,
      url.searchParams.get('exp') || undefined,
      url.searchParams.get('sig') || undefined,
      c.env.JWT_SECRET,
    );
    if (!validDownloadToken) {
      return c.json({ error: 'Not found' }, 404);
    }
  }
  if (isB2Selected(c.env) && !isB2Configured(c.env)) {
    return c.json({ error: 'Backblaze B2 storage is not fully configured.' }, 503);
  }

  const cacheControl = publicObject ? PUBLIC_CACHE_CONTROL : PRIVATE_CACHE_CONTROL;
  const cacheKey = publicObject ? new Request(c.req.url, { method: 'GET' }) : null;
  const clientEtag = (c.req.header('If-None-Match') || '').trim();
  if (cacheKey) {
    const cached = await caches.default.match(cacheKey);
    if (cached) {
      if (c.env.__requestMetrics) c.env.__requestMetrics.cacheStatus = 'hit';
      return cached;
    }
    if (c.env.__requestMetrics) c.env.__requestMetrics.cacheStatus = 'miss';
  }

  if (isB2Configured(c.env)) {
    try {
      const obj = await fetchB2Object(c.env, 'GET', objectKey);
      if (obj.ok) {
        const etag = obj.headers.get('ETag') || '';
        if (clientEtag && (clientEtag === etag || clientEtag === `W/${etag}`)) {
          return new Response(null, {
            status: 304,
            headers: {
              ETag: etag,
              'Cache-Control': cacheControl,
              'X-Content-Type-Options': 'nosniff',
            },
          });
        }
        const response = new Response(obj.body, {
          headers: {
            'Content-Type': obj.headers.get('Content-Type') || 'application/octet-stream',
            ETag: etag,
            'Cache-Control': cacheControl,
            'X-Content-Type-Options': 'nosniff',
          },
        });
        if (cacheKey) c.executionCtx.waitUntil(caches.default.put(cacheKey, response.clone()));
        return response;
      }
      // If B2 returned 404 or 5xx, fall through and check D1 fallback before returning error.
    } catch {
      // Fall through to D1 fallback check
    }
  }

  const fallbackObj = await getD1FallbackObject(c.env.DB, objectKey);
  if (!fallbackObj) return c.json({ error: 'Not found' }, 404);
  if (clientEtag && (clientEtag === fallbackObj.etag || clientEtag === `W/${fallbackObj.etag}`)) {
    return new Response(null, {
      status: 304,
      headers: {
        ETag: fallbackObj.etag,
        'Cache-Control': cacheControl,
        'X-Content-Type-Options': 'nosniff',
      },
    });
  }
  const response = new Response(fallbackObj.bytes as unknown as BodyInit, {
    headers: {
      'Content-Type': fallbackObj.contentType || 'application/octet-stream',
      ETag: fallbackObj.etag,
      'Cache-Control': cacheControl,
      'X-Content-Type-Options': 'nosniff',
    },
  });
  if (cacheKey) c.executionCtx.waitUntil(caches.default.put(cacheKey, response.clone()));
  return response;
});

storageRoutes.delete('/object/*', async (c) => {
  if (!c.get('user')) {
    return c.json({ error: 'Authentication required to delete objects' }, 401);
  }
  const prefix = '/api/storage/object/';
  const path = new URL(c.req.url).pathname;
  const rawKey = safeDecodeStorageKey(path, prefix);
  const objectKey = normalizeStorageKey(rawKey);
  if (!objectKey) return c.json({ error: 'Invalid or missing object key' }, 400);
  if (!(await canManageObject(c.env, c.get('user'), objectKey))) {
    return c.json({ error: 'Tenant administrator access is required for this object.' }, 403);
  }
  if (isB2Selected(c.env) && !isB2Configured(c.env)) {
    return c.json({ error: 'Backblaze B2 storage is not fully configured.' }, 503);
  }

  if (isB2Configured(c.env)) {
    const result = await fetchB2Object(c.env, 'DELETE', objectKey);
    if (!result.ok && result.status !== 404) {
      return c.json({ error: 'Backblaze B2 object deletion failed.' }, 502);
    }
  }
  await deleteD1FallbackObject(c.env.DB, objectKey);
  await invalidatePublicFileCache(c.env, new URL(c.req.url).origin, objectKey);
  return c.json({ deleted: true, objectKey });
});

publicFileRoutes.get('/*', async (c) => {
  const prefix = '/file/';
  const path = new URL(c.req.url).pathname;
  let rawKey = '';
  try {
    rawKey = decodeURIComponent(path.startsWith(prefix) ? path.slice(prefix.length) : '');
  } catch {
    return c.text('Invalid file key', 400);
  }
  const objectKey = normalizeStorageKey(rawKey);
  if (!objectKey) return c.text('Invalid file key', 400);
  if (isB2Selected(c.env) && !isB2Configured(c.env)) {
    return c.text('Backblaze B2 storage is not fully configured', 503);
  }

  // Only public objects may enter the shared edge cache.
  if (!(await isPublicObject(c.env, objectKey))) return c.text('Not found', 404);

  const cacheKey = getPublicFileCacheKey(c.env, new URL(c.req.url).origin, objectKey);
  const cached = await caches.default.match(cacheKey);
  if (cached) {
    if (c.env.__requestMetrics) c.env.__requestMetrics.cacheStatus = 'hit';
    return cached;
  }
  if (c.env.__requestMetrics) c.env.__requestMetrics.cacheStatus = 'miss';

  let contentType = 'application/octet-stream';
  let etag = '';
  let body: ReadableStream | null = null;
  if (isB2Configured(c.env)) {
    try {
      const object = await fetchB2Object(c.env, 'GET', objectKey);
      if (object.ok) {
        contentType = object.headers.get('Content-Type') || contentType;
        etag = object.headers.get('ETag') || '';
        body = object.body;
      }
    } catch {
      // Fall through to D1 fallback check
    }
  }

  if (!body) {
    const fallbackObj = await getD1FallbackObject(c.env.DB, objectKey);
    if (!fallbackObj) return c.text('Not found', 404);
    contentType = fallbackObj.contentType || contentType;
    etag = fallbackObj.etag;
    body = new ReadableStream({
      start(controller) {
        controller.enqueue(fallbackObj.bytes);
        controller.close();
      },
    });
  }

  const response = new Response(body, {
    headers: {
      'Content-Type': contentType,
      ...(etag ? { ETag: etag } : {}),
      'Cache-Control': PUBLIC_FILE_CACHE_CONTROL,
      'X-Content-Type-Options': 'nosniff',
    },
  });
  c.executionCtx.waitUntil(caches.default.put(cacheKey, response.clone()));
  return response;
});
