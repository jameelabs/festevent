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
  const keyId = env.B2_KEY_ID!;
  const applicationKey = env.B2_APPLICATION_KEY!;
  const region = env.B2_REGION!;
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
  const headers = new Headers();
  if (contentType) headers.set('Content-Type', contentType);
  const startedAt = performance.now();
  try {
    const signedRequest = await getB2Client(env).sign(url, {
      method,
      headers,
      ...(body ? { body } : {}),
      redirect: 'error',
    });
    return await fetch(signedRequest);
  } finally {
    if (env.__requestMetrics) {
      env.__requestMetrics.b2Ms += performance.now() - startedAt;
    }
  }
}
