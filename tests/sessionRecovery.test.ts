import test from 'node:test';
import assert from 'node:assert/strict';
import {
  decodeJwtExp,
  isAuthRejectedError,
  isNetworkFailureError,
  isSessionAccessTokenExpired,
} from '../src/core/utils/sessionUtils';

function makeUnsignedJwt(payload: Record<string, unknown>): string {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${header}.${body}.signature`;
}

test('decodeJwtExp extracts numeric exp claim and handles malformed tokens', () => {
  const token = makeUnsignedJwt({ sub: 'u1', exp: 1893456000 });
  assert.equal(decodeJwtExp(token), 1893456000);
  assert.equal(decodeJwtExp('not-a-jwt'), null);
  assert.equal(decodeJwtExp(null), null);
});

test('isSessionAccessTokenExpired checks expires_at and JWT exp with clock skew', () => {
  const nowMs = 1_700_000_000_000; // 1700000000 sec
  const futureToken = makeUnsignedJwt({ sub: 'u1', exp: 1_700_003_600 });
  const expiredToken = makeUnsignedJwt({ sub: 'u1', exp: 1_699_999_000 });

  assert.equal(
    isSessionAccessTokenExpired({ access_token: futureToken }, nowMs),
    false,
  );
  assert.equal(
    isSessionAccessTokenExpired({ access_token: expiredToken }, nowMs),
    true,
  );
  assert.equal(
    isSessionAccessTokenExpired({ access_token: 'opaque', expires_at: 1_700_000_010 }, nowMs, 30),
    true,
  );
  assert.equal(
    isSessionAccessTokenExpired({ access_token: 'opaque', expires_at: 1_700_001_000 }, nowMs, 30),
    false,
  );
  // Opaque token without expires_at is not treated as locally expired
  assert.equal(
    isSessionAccessTokenExpired({ access_token: 'opaque-token' }, nowMs),
    false,
  );
});

test('isAuthRejectedError and isNetworkFailureError classify API errors accurately', () => {
  assert.equal(isAuthRejectedError({ status: 401, message: 'Unauthorized' }), true);
  assert.equal(isAuthRejectedError({ code: 'UNAUTHORIZED', message: 'Authentication required to read profiles.' }), true);
  assert.equal(isAuthRejectedError({ code: 'SESSION_REVOKED', message: 'Session has been revoked.' }), true);
  assert.equal(isAuthRejectedError({ code: 'NETWORK_ERROR', message: 'Failed to fetch' }), false);

  assert.equal(isNetworkFailureError({ code: 'NETWORK_ERROR', message: 'Failed to fetch' }), true);
  assert.equal(isNetworkFailureError({ message: 'TypeError: Failed to fetch' }), true);
  assert.equal(isNetworkFailureError({ status: 401, code: 'UNAUTHORIZED', message: 'Unauthorized' }), false);
});
