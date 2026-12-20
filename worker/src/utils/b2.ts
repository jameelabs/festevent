import type { Env } from '../types';
import { AwsClient } from 'aws4fetch';

function encodeObjectKey(objectKey: string): string {
  return objectKey
    .split('/')
    .map((segment) => encodeURIComponent(segment).replace(/[!'()*]/g, (char) =>
      `%${char.charCodeAt(0).toString(16).toUpperCase()}`))
    .join('/');
}

let client: { keyId: string; applicationKey: string; region: string; aws: AwsClient } | undefined;

function getB2Client(env: Env): AwsClient {
  const keyId = env.B2_KEY_ID!.trim();
  const applicationKey = env.B2_APPLICATION_KEY!.trim();
  const region = env.B2_REGION!.trim();
  if (
    !client
    || client.keyId !== keyId
    || client.applicationKey !== applicationKey
    || client.region !== region
  ) {
    client = {
      keyId,
      applicationKey,
      region,
      aws: new AwsClient({
        accessKeyId: keyId,
        secretAccessKey: applicationKey,
        service: 's3',
        region,
        retries: 0,
      }),
    };
  }
  return client.aws;
}

export function isB2Selected(env: Env): boolean {
  return Boolean(
    env.B2_BUCKET_NAME?.trim()
    || env.B2_REGION?.trim()
    || env.B2_KEY_ID?.trim()
    || env.B2_APPLICATION_KEY?.trim(),
  );
}

export function isB2Configured(env: Env): boolean {
  return Boolean(
    env.B2_BUCKET_NAME?.trim()
    && env.B2_REGION?.trim()
    && env.B2_KEY_ID?.trim()
    && env.B2_APPLICATION_KEY?.trim(),
  );
}

async function sha256BufferHex(buffer: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', buffer);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

export async function extractB2ErrorDetail(response: Response): Promise<string> {
  try {
    const raw = (await response.text()).trim();
    if (!raw) return `HTTP ${response.status}`;
    const code = raw.match(/<Code>([^<]+)<\/Code>/i)?.[1]?.trim();
    const message = raw.match(/<Message>([^<]+)<\/Message>/i)?.[1]?.trim();
    if (code && message) return `HTTP ${response.status} (${code}): ${message}`;
    if (code || message) return `HTTP ${response.status}: ${code || message}`;
    return `HTTP ${response.status}: ${raw.slice(0, 180)}`;
  } catch {
    return `HTTP ${response.status}`;
  }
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

  const region = env.B2_REGION!.trim();
  const bucket = env.B2_BUCKET_NAME!.trim();
  const host = `s3.${region}.backblazeb2.com`;
  const url = new URL(`https://${host}/${encodeURIComponent(bucket)}/${encodeObjectKey(objectKey)}`);
  const headers = new Headers();
  if (contentType) headers.set('Content-Type', contentType);
  let requestBody: Uint8Array | undefined;
  if (method === 'PUT' && body) {
    requestBody = new Uint8Array(body);
    headers.set('x-amz-content-sha256', await sha256BufferHex(body));
  }
  const startedAt = performance.now();
  try {
    let lastError: unknown = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const signedRequest = await getB2Client(env).sign(url, {
          method,
          headers,
          ...(requestBody ? { body: requestBody } : {}),
          redirect: 'error',
        });
        const response = await fetch(signedRequest);
        if (response.ok || (response.status < 500 && response.status !== 429) || attempt === 1) {
          return response;
        }
      } catch (err) {
        lastError = err;
        if (attempt === 1) throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    throw lastError instanceof Error ? lastError : new Error('Backblaze B2 request failed.');
  } finally {
    if (env.__requestMetrics) {
      env.__requestMetrics.b2Ms += performance.now() - startedAt;
    }
  }
}
