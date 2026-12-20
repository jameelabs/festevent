import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildStorageUploadAttempts,
  executeResilientStorageUpload,
  isRetryableNetworkUploadError,
  materializeUploadPayload,
} from '../uploadResilience';

test('buildStorageUploadAttempts includes PUT, POST, and same-origin proxy when cross-origin', () => {
  const attempts = buildStorageUploadAttempts({
    primaryBaseUrl: 'https://api.jameelabs.com',
    encodedKey: 'festivals/f1/poster.png',
    windowOrigin: 'https://festevent.jameelabs.com',
  });

  assert.equal(attempts.length, 3);
  assert.deepEqual(attempts[0], {
    url: 'https://api.jameelabs.com/api/storage/object/festivals/f1/poster.png',
    method: 'PUT',
    label: 'primary-put',
  });
  assert.deepEqual(attempts[1], {
    url: 'https://api.jameelabs.com/api/storage/object/festivals/f1/poster.png',
    method: 'POST',
    label: 'primary-post',
  });
  assert.deepEqual(attempts[2], {
    url: 'https://festevent.jameelabs.com/api/storage/object/festivals/f1/poster.png',
    method: 'POST',
    label: 'same-origin-proxy',
  });
});

test('buildStorageUploadAttempts omits same-origin proxy when already same-origin', () => {
  const attempts = buildStorageUploadAttempts({
    primaryBaseUrl: 'https://api.jameelabs.com',
    encodedKey: 'festivals/f1/poster.png',
    windowOrigin: 'https://api.jameelabs.com',
  });

  assert.equal(attempts.length, 2);
  assert.equal(attempts[0].method, 'PUT');
  assert.equal(attempts[1].method, 'POST');
});

test('executeResilientStorageUpload falls back to same-origin proxy after cross-origin Failed to fetch', async () => {
  const attempts = buildStorageUploadAttempts({
    primaryBaseUrl: 'https://api.jameelabs.com',
    encodedKey: 'festivals/f1/bg.png',
    windowOrigin: 'https://festevent.jameelabs.com',
  });

  const called: string[] = [];
  const res = await executeResilientStorageUpload(attempts, async (attempt) => {
    called.push(attempt.label);
    if (attempt.label !== 'same-origin-proxy') {
      throw new TypeError('Failed to fetch');
    }
    return { ok: true, status: 200, body: { ok: true, storageBackend: 'b2', eTag: '"abc"' } };
  });

  assert.equal(res.ok, true);
  assert.equal(res.body.storageBackend, 'b2');
  assert.deepEqual(called, ['primary-put', 'primary-post', 'same-origin-proxy']);
});

test('executeResilientStorageUpload does NOT retry 401/403/412/413 responses', async () => {
  const attempts = buildStorageUploadAttempts({
    primaryBaseUrl: 'https://api.jameelabs.com',
    encodedKey: 'festivals/f1/bg.png',
    windowOrigin: 'https://festevent.jameelabs.com',
  });

  let callCount = 0;
  const res = await executeResilientStorageUpload(attempts, async () => {
    callCount += 1;
    return { ok: false, status: 403, body: { error: 'Forbidden' } };
  });

  assert.equal(res.status, 403);
  assert.equal(callCount, 1);
});

test('isRetryableNetworkUploadError rejects AbortError and accepts Failed to fetch', () => {
  const abortError = new Error('The user aborted a request.');
  abortError.name = 'AbortError';
  assert.equal(isRetryableNetworkUploadError(abortError), false);
  assert.equal(isRetryableNetworkUploadError(new TypeError('Failed to fetch')), true);
});

test('materializeUploadPayload converts Blob and ArrayBuffer to Uint8Array', async () => {
  const bytes = await materializeUploadPayload(new Blob(['hello-b2'], { type: 'text/plain' }));
  assert.ok(bytes instanceof Uint8Array);
  assert.equal(new TextDecoder().decode(bytes), 'hello-b2');

  const fromBuf = await materializeUploadPayload(new Uint8Array([1, 2, 3]).buffer);
  assert.deepEqual(Array.from(fromBuf), [1, 2, 3]);
});
