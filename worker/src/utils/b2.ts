import type { Env } from '../types';

const encoder = new TextEncoder();

function toHex(bytes: ArrayBuffer): string {
  return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function sha256(value: string | ArrayBuffer): Promise<string> {
  return toHex(await crypto.subtle.digest('SHA-256', typeof value === 'string' ? encoder.encode(value) : value));
}

async function hmac(key: ArrayBuffer | Uint8Array, value: string): Promise<ArrayBuffer> {
  const imported = await crypto.subtle.importKey(
    'raw',
    key instanceof Uint8Array ? key : new Uint8Array(key),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  return crypto.subtle.sign('HMAC', imported, encoder.encode(value));
}

function encodeObjectKey(objectKey: string): string {
  return objectKey
    .split('/')
    .map((segment) => encodeURIComponent(segment).replace(/[!'()*]/g, (char) =>
      `%${char.charCodeAt(0).toString(16).toUpperCase()}`))
    .join('/');
}

export function isB2Selected(env: Env): boolean {
  return Boolean(env.B2_BUCKET_NAME || env.B2_REGION || env.B2_KEY_ID || env.B2_APPLICATION_KEY);
}

export function isB2Configured(env: Env): boolean {
  return Boolean(env.B2_BUCKET_NAME?.trim() && env.B2_REGION?.trim() && env.B2_KEY_ID?.trim() && env.B2_APPLICATION_KEY?.trim());
}

export async function fetchB2Object(
  env: Env,
  method: 'GET' | 'HEAD' | 'PUT' | 'DELETE',
  objectKey: string,
  body?: ArrayBuffer,
  contentType?: string,
): Promise<Response> {
  if (!isB2Configured(env)) {
    throw new Error('Backblaze B2 storage is not fully configured.');
  }

  const region = env.B2_REGION!;
  const bucket = env.B2_BUCKET_NAME!;
  const host = `s3.${region}.backblazeb2.com`;
  const url = new URL(`https://${host}/${encodeURIComponent(bucket)}/${encodeObjectKey(objectKey)}`);
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const payloadHash = await sha256(body ?? '');
  const canonicalHeaders = `host:${host}\nx-amz-content-sha256:${payloadHash}\nx-amz-date:${amzDate}\n`;
  const signedHeaders = 'host;x-amz-content-sha256;x-amz-date';
  const canonicalRequest = [
    method,
    url.pathname,
    '',
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n');
  const scope = `${dateStamp}/${region}/s3/aws4_request`;
  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    scope,
    await sha256(canonicalRequest),
  ].join('\n');

  const dateKey = await hmac(encoder.encode(`AWS4${env.B2_APPLICATION_KEY!}`), dateStamp);
  const regionKey = await hmac(dateKey, region);
  const serviceKey = await hmac(regionKey, 's3');
  const signingKey = await hmac(serviceKey, 'aws4_request');
  const signature = toHex(await hmac(signingKey, stringToSign));
  const headers = new Headers({
    Authorization: `AWS4-HMAC-SHA256 Credential=${env.B2_KEY_ID!}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
    'x-amz-content-sha256': payloadHash,
    'x-amz-date': amzDate,
  });
  if (contentType) headers.set('Content-Type', contentType);

  return fetch(url, {
    method,
    headers,
    ...(body ? { body } : {}),
    redirect: 'error',
  });
}
