import { Hono } from 'hono';
import type { AppContext, AuthUser, Env } from '../types';
import { sha256Hex } from '../utils/crypto';

export const storageRoutes = new Hono<AppContext>();

function normalizeKey(raw: string): string {
  const key = raw.trim().replace(/^\/+/, '');
  if (!key || key.includes('\\') || key.split('/').some((part) => !part || part === '.' || part === '..')) {
    return '';
  }
  return key;
}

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
  body: { objectKey?: string; contentType?: string; operation?: string },
  user: AuthUser | null,
) {
  const objectKey = normalizeKey(String(body.objectKey || ''));
  const contentType = String(body.contentType || 'application/octet-stream');
  const operation = String(body.operation || 'upload').toLowerCase();
  const bucket = env.STORAGE_BUCKET_NAME || 'festevent-assets';

  if (!objectKey) {
    return { status: 400 as const, payload: { error: 'objectKey is required' } };
  }
  if (!(await canManageObject(env, user, objectKey))) {
    return { status: user ? 403 as const : 401 as const, payload: { error: 'Tenant administrator access is required for this object.' } };
  }

  const encodedKey = objectKey.split('/').map(encodeURIComponent).join('/');
  const objectUrl = `${origin}/api/storage/object/${encodedKey}`;
  const publicUrl = env.R2_PUBLIC_DOMAIN ? `https://${env.R2_PUBLIC_DOMAIN}/${objectKey}` : objectUrl;

  if (operation === 'verify') {
    if (env.ASSETS_BUCKET) {
      const head = await env.ASSETS_BUCKET.head(objectKey);
      if (!head) return { status: 200 as const, payload: { exists: false, objectKey, bucket } };
      return {
        status: 200 as const,
        payload: {
          exists: true,
          objectKey,
          bucket,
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
      return { status: 200 as const, payload: { exists: false, objectKey, bucket } };
    }
    return {
      status: 200 as const,
      payload: {
        exists: true,
        objectKey,
        bucket,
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
    return { status: 200 as const, payload: { deleted: true, objectKey, bucket } };
  }

  return {
    status: 200 as const,
    payload: {
      url: objectUrl,
      publicUrl,
      objectKey,
      bucket,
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
  };
  const origin = new URL(c.req.url).origin;
  const result = await handleStoragePresign(c.env, origin, body, c.get('user'));
  return c.json(result.payload, result.status);
});

storageRoutes.put('/object/*', async (c) => {
  const prefix = '/api/storage/object/';
  const path = new URL(c.req.url).pathname;
  const rawKey = decodeURIComponent(path.startsWith(prefix) ? path.slice(prefix.length) : '');
  const objectKey = normalizeKey(rawKey);
  if (!objectKey) return c.json({ error: 'Missing object key' }, 400);
  if (!(await canManageObject(c.env, c.get('user'), objectKey))) {
    return c.json({ error: 'Tenant administrator access is required for this object.' }, c.get('user') ? 403 : 401);
  }

  const contentType = c.req.header('Content-Type') || 'application/octet-stream';
  const buf = await c.req.arrayBuffer();
  const etag = `"${(await sha256Hex(arrayBufferToBase64(buf))).slice(0, 32)}"`;

  if (c.env.ASSETS_BUCKET) {
    await c.env.ASSETS_BUCKET.put(objectKey, buf, {
      httpMetadata: { contentType },
    });
  } else {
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
  }

  c.header('ETag', etag);
  return c.json({ ok: true, objectKey, eTag: etag, contentLength: buf.byteLength }, 200);
});

storageRoutes.get('/object/*', async (c) => {
  const prefix = '/api/storage/object/';
  const path = new URL(c.req.url).pathname;
  const rawKey = decodeURIComponent(path.startsWith(prefix) ? path.slice(prefix.length) : '');
  const objectKey = normalizeKey(rawKey);
  if (!objectKey) return c.json({ error: 'Missing object key' }, 400);
  if (!(await canManageObject(c.env, c.get('user'), objectKey))) {
    return c.json({ error: 'Tenant administrator access is required for this object.' }, c.get('user') ? 403 : 401);
  }

  if (c.env.ASSETS_BUCKET) {
    const obj = await c.env.ASSETS_BUCKET.get(objectKey);
    if (!obj) return c.json({ error: 'Not found' }, 404);
    return new Response(obj.body, {
      headers: {
        'Content-Type': obj.httpMetadata?.contentType || 'application/octet-stream',
        ETag: obj.httpEtag,
        'Cache-Control': 'public, max-age=3600',
      },
    });
  }

  const row = await c.env.DB.prepare(
    `SELECT content_type, etag, body_base64 FROM storage_objects WHERE object_key = ? LIMIT 1`,
  )
    .bind(objectKey)
    .first<{ content_type: string; etag: string; body_base64: string }>();

  if (!row) return c.json({ error: 'Not found' }, 404);
  const bytes = base64ToUint8Array(row.body_base64);
  return new Response(bytes as unknown as BodyInit, {
    headers: {
      'Content-Type': row.content_type || 'application/octet-stream',
      ETag: row.etag,
      'Cache-Control': 'public, max-age=3600',
    },
  });
});

storageRoutes.delete('/object/*', async (c) => {
  const prefix = '/api/storage/object/';
  const path = new URL(c.req.url).pathname;
  const rawKey = decodeURIComponent(path.startsWith(prefix) ? path.slice(prefix.length) : '');
  const objectKey = normalizeKey(rawKey);
  if (!objectKey) return c.json({ error: 'Missing object key' }, 400);
  if (!(await canManageObject(c.env, c.get('user'), objectKey))) {
    return c.json({ error: 'Tenant administrator access is required for this object.' }, c.get('user') ? 403 : 401);
  }

  if (c.env.ASSETS_BUCKET) {
    await c.env.ASSETS_BUCKET.delete(objectKey);
  } else {
    await c.env.DB.prepare(`DELETE FROM storage_objects WHERE object_key = ?`).bind(objectKey).run();
  }
  return c.json({ deleted: true, objectKey });
});
