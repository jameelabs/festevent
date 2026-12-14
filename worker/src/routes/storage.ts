import { Hono } from 'hono';
import type { AppContext, AuthUser, Env } from '../types';
import { sha256Hex } from '../utils/crypto';
import {
  normalizePublicDomain,
  normalizeStorageKey,
  signStorageDownloadToken,
  signStorageUploadToken,
  verifyStorageDownloadToken,
  verifyStorageUploadToken,
} from '../utils/secretCrypto';

export const storageRoutes = new Hono<AppContext>();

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

async function canManageObject(env: Env, user: AuthUser | null, objectKey: string): Promise<boolean> {
  if (!user || (user.role !== 'admin' && !user.is_superadmin)) return false;
  if (user.is_superadmin) return true;
  if (!user.tenant_id) return false;
  return objectBelongsToTenant(env, objectKey, user.tenant_id);
}

async function isPublicObject(env: Env, objectKey: string): Promise<boolean> {
  const metadata = await env.DB.prepare(
    `SELECT 1 AS is_public FROM file_metadata WHERE object_key = ? AND visibility = 'public' LIMIT 1`,
  )
    .bind(objectKey)
    .first<{ is_public: number }>();
  if (metadata) return true;

  const generatedAsset = await env.DB.prepare(
    `SELECT 1 AS is_public FROM generated_assets WHERE storage_path = ? AND public_visible = 1 LIMIT 1`,
  )
    .bind(objectKey)
    .first<{ is_public: number }>();
  return Boolean(generatedAsset);
}

const MAX_UPLOAD_BYTES = 50 * 1024 * 1024; // 50 MB hard cap per object
const PRESIGN_TTL_SECONDS = 900; // 15 minutes
const PUBLIC_CACHE_CONTROL = 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400';
const PRIVATE_CACHE_CONTROL = 'private, no-store';

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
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
  const bucket = env.STORAGE_BUCKET_NAME || 'festevent-assets';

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
  if ((operation === 'upload' || operation === 'download') && !env.JWT_SECRET) {
    return {
      status: 503 as const,
      payload: { error: 'Storage signing is not configured.' },
    };
  }

  const encodedKey = objectKey.split('/').map(encodeURIComponent).join('/');
  const objectUrl = `${origin}/api/storage/object/${encodedKey}`;
  const cleanDomain = normalizePublicDomain(env.R2_PUBLIC_DOMAIN);
  const publicUrl = visibility === 'public'
    ? cleanDomain ? `https://${cleanDomain}/${objectKey}` : objectUrl
    : null;
  const storageBackend = env.ASSETS_BUCKET ? 'r2' : 'd1-fallback';

  if (operation === 'verify') {
    if (env.ASSETS_BUCKET) {
      const head = await env.ASSETS_BUCKET.head(objectKey);
      if (!head) {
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
          storageBackend,
          publicUrl,
          contentType: head.httpMetadata?.contentType || contentType,
          contentLength: head.size,
          eTag: head.httpEtag || head.etag,
        },
      };
    }

    const row = await env.DB.prepare(
      `SELECT content_type, content_length, etag FROM storage_objects WHERE object_key = ? LIMIT 1`,
    )
      .bind(objectKey)
      .first<{ content_type: string; content_length: number; etag: string }>();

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
        storageBackend,
        publicUrl,
        contentType: row.content_type,
        contentLength: Number(row.content_length),
        eTag: row.etag,
      },
    };
  }

  if (operation === 'delete') {
    if (env.ASSETS_BUCKET) {
      await env.ASSETS_BUCKET.delete(objectKey);
    } else {
      await env.DB.prepare(`DELETE FROM storage_objects WHERE object_key = ?`).bind(objectKey).run();
    }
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

storageRoutes.put('/object/*', async (c) => {
  const prefix = '/api/storage/object/';
  const url = new URL(c.req.url);
  const rawKey = decodeURIComponent(url.pathname.startsWith(prefix) ? url.pathname.slice(prefix.length) : '');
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

  const contentType = c.req.header('Content-Type') || 'application/octet-stream';
  const ifNoneMatch = (c.req.header('If-None-Match') || '').trim();
  const buf = await c.req.arrayBuffer();
  if (buf.byteLength > MAX_UPLOAD_BYTES) {
    return c.json({ error: 'File exceeds maximum allowed size (50MB)' }, 413);
  }

  const etag = `"${(await sha256Hex(arrayBufferToBase64(buf))).slice(0, 32)}"`;

  if (c.env.ASSETS_BUCKET) {
    if (ifNoneMatch === '*') {
      const existing = await c.env.ASSETS_BUCKET.head(objectKey);
      if (existing) {
        return c.json({ error: 'Object already exists' }, 412);
      }
    }

    const putResult = await c.env.ASSETS_BUCKET.put(objectKey, buf, {
      httpMetadata: {
        contentType,
        cacheControl: PRIVATE_CACHE_CONTROL,
      },
      ...(ifNoneMatch === '*' ? { onlyIf: { etagDoesNotMatch: '*' } } : {}),
    });

    if (!putResult && ifNoneMatch === '*') {
      return c.json({ error: 'Object already exists' }, 412);
    }

    const finalEtag = putResult?.httpEtag || etag;
    c.header('ETag', finalEtag);
    return c.json(
      {
        ok: true,
        storageBackend: 'r2',
        objectKey,
        eTag: finalEtag,
        contentLength: buf.byteLength,
      },
      200,
    );
  }

  if (ifNoneMatch === '*') {
    const existing = await c.env.DB.prepare(
      `SELECT object_key FROM storage_objects WHERE object_key = ? LIMIT 1`,
    )
      .bind(objectKey)
      .first();
    if (existing) {
      return c.json({ error: 'Object already exists' }, 412);
    }
  }

  const now = new Date().toISOString();
  await c.env.DB.prepare(
    `INSERT INTO storage_objects (object_key, content_type, content_length, etag, body_base64, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(object_key) DO UPDATE SET
       content_type = excluded.content_type,
       content_length = excluded.content_length,
       etag = excluded.etag,
       body_base64 = excluded.body_base64,
       updated_at = excluded.updated_at`,
  )
    .bind(objectKey, contentType, buf.byteLength, etag, arrayBufferToBase64(buf), now, now)
    .run();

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
});

storageRoutes.get('/object/*', async (c) => {
  const prefix = '/api/storage/object/';
  const path = new URL(c.req.url).pathname;
  const rawKey = decodeURIComponent(path.startsWith(prefix) ? path.slice(prefix.length) : '');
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

  const cacheControl = publicObject ? PUBLIC_CACHE_CONTROL : PRIVATE_CACHE_CONTROL;
  const clientEtag = (c.req.header('If-None-Match') || '').trim();

  if (c.env.ASSETS_BUCKET) {
    const obj = await c.env.ASSETS_BUCKET.get(objectKey);
    if (!obj) return c.json({ error: 'Not found' }, 404);
    const etag = obj.httpEtag;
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
    return new Response(obj.body, {
      headers: {
        'Content-Type': obj.httpMetadata?.contentType || 'application/octet-stream',
        ETag: etag,
        'Cache-Control': cacheControl,
        'X-Content-Type-Options': 'nosniff',
      },
    });
  }

  const row = await c.env.DB.prepare(
    `SELECT content_type, etag, body_base64 FROM storage_objects WHERE object_key = ? LIMIT 1`,
  )
    .bind(objectKey)
    .first<{ content_type: string; etag: string; body_base64: string }>();

  if (!row) return c.json({ error: 'Not found' }, 404);
  if (clientEtag && (clientEtag === row.etag || clientEtag === `W/${row.etag}`)) {
    return new Response(null, {
      status: 304,
      headers: {
        ETag: row.etag,
        'Cache-Control': cacheControl,
        'X-Content-Type-Options': 'nosniff',
      },
    });
  }
  const bytes = base64ToUint8Array(row.body_base64);
  return new Response(bytes as unknown as BodyInit, {
    headers: {
      'Content-Type': row.content_type || 'application/octet-stream',
      ETag: row.etag,
      'Cache-Control': cacheControl,
      'X-Content-Type-Options': 'nosniff',
    },
  });
});

storageRoutes.delete('/object/*', async (c) => {
  if (!c.get('user')) {
    return c.json({ error: 'Authentication required to delete objects' }, 401);
  }
  const prefix = '/api/storage/object/';
  const path = new URL(c.req.url).pathname;
  const rawKey = decodeURIComponent(path.startsWith(prefix) ? path.slice(prefix.length) : '');
  const objectKey = normalizeStorageKey(rawKey);
  if (!objectKey) return c.json({ error: 'Invalid or missing object key' }, 400);
  if (!(await canManageObject(c.env, c.get('user'), objectKey))) {
    return c.json({ error: 'Tenant administrator access is required for this object.' }, 403);
  }

  if (c.env.ASSETS_BUCKET) {
    await c.env.ASSETS_BUCKET.delete(objectKey);
  } else {
    await c.env.DB.prepare(`DELETE FROM storage_objects WHERE object_key = ?`).bind(objectKey).run();
  }
  return c.json({ deleted: true, objectKey });
});
