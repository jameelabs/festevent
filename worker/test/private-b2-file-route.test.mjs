import test from 'node:test';
import assert from 'node:assert/strict';
import { Hono } from 'hono';

import { publicFileRoutes } from '../src/routes/storage.ts';

function createApp(isPublic) {
  const app = new Hono();
  app.route('/file', publicFileRoutes);
  const env = {
    DB: {
      prepare(sql) {
        return {
          bind() {
            const first = async () => (sql.includes('file_metadata') && isPublic ? { is_public: 1 } : null);
            return {
              first,
              all: async () => {
                const row = await first();
                return { results: row ? [row] : [] };
              },
            };
          },
        };
      },
      async batch(statements) {
        return Promise.all(statements.map((stmt) => stmt.all()));
      },
    },
    JWT_SECRET: 'test-secret',
    B2_BUCKET_NAME: 'private-bucket',
    B2_REGION: 'us-west-004',
    B2_KEY_ID: 'test-key-id',
    B2_APPLICATION_KEY: 'test-application-key',
  };
  return { app, env };
}

function withCache(cache, run) {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'caches');
  Object.defineProperty(globalThis, 'caches', {
    configurable: true,
    value: { default: cache },
  });
  return Promise.resolve()
    .then(run)
    .finally(() => {
      if (original) Object.defineProperty(globalThis, 'caches', original);
      else Reflect.deleteProperty(globalThis, 'caches');
    });
}

test('public file cache hit avoids a B2 fetch and returns the cached file', async () => {
  const cached = new Response('cached-image', {
    headers: { 'Cache-Control': 'public, max-age=31536000' },
  });
  let upstreamCalls = 0;
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    upstreamCalls += 1;
    throw new Error('cache hit must not fetch B2');
  };

  try {
    await withCache({
      match: async (request) => {
        assert.equal(request.url, 'https://api.example/file/festivals/f1/posters/a.png');
        return cached;
      },
      put: async () => assert.fail('cache hit must not write cache'),
    }, async () => {
      const { app, env } = createApp(true);
      const response = await app.fetch(
        new Request('https://api.example/file/festivals/f1/posters/a.png'),
        env,
        { waitUntil() {} },
      );
      assert.equal(response.status, 200);
      assert.equal(await response.text(), 'cached-image');
      assert.equal(upstreamCalls, 0);
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('cache miss signs a private B2 request and caches public content for one year', async () => {
  let cachedRequest;
  let cachedResponse;
  let signedRequest;
  const waitUntilPromises = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (request, init) => {
    signedRequest = new Request(request, init);
    return new Response('poster-bytes', {
      headers: { 'Content-Type': 'image/webp', ETag: '"poster-etag"' },
    });
  };

  try {
    await withCache({
      match: async () => undefined,
      put: async (request, response) => {
        cachedRequest = request;
        cachedResponse = response;
      },
    }, async () => {
      const { app, env } = createApp(true);
      const response = await app.fetch(
        new Request('https://api.example/file/festivals/f1/posters/a.webp'),
        env,
        { waitUntil: (promise) => waitUntilPromises.push(promise) },
      );
      await Promise.all(waitUntilPromises);

      assert.equal(response.status, 200);
      assert.equal(response.headers.get('Cache-Control'), 'public, max-age=31536000, immutable');
      assert.equal(response.headers.get('Content-Type'), 'image/webp');
      assert.equal(await response.text(), 'poster-bytes');
      assert.equal(signedRequest.method, 'GET');
      assert.equal(signedRequest.url, 'https://s3.us-west-004.backblazeb2.com/private-bucket/festivals/f1/posters/a.webp');
      assert.match(signedRequest.headers.get('Authorization'), /^AWS4-HMAC-SHA256 Credential=test-key-id\//);
      assert.equal(cachedRequest.url, 'https://api.example/file/festivals/f1/posters/a.webp');
      assert.equal(cachedResponse.headers.get('Cache-Control'), 'public, max-age=31536000, immutable');
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('private objects cannot be accessed through the shared file cache', async () => {
  let cacheLookups = 0;
  let upstreamCalls = 0;
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    upstreamCalls += 1;
    throw new Error('private object must not reach B2');
  };

  try {
    await withCache({
      match: async () => {
        cacheLookups += 1;
        return new Response('must-not-leak');
      },
      put: async () => assert.fail('private object must not be cached'),
    }, async () => {
      const { app, env } = createApp(false);
      const response = await app.fetch(
        new Request('https://api.example/file/tenants/t1/private/report.pdf'),
        env,
        { waitUntil() {} },
      );
      assert.equal(response.status, 404);
      assert.equal(cacheLookups, 0);
      assert.equal(upstreamCalls, 0);
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
});
