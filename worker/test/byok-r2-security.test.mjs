import test from 'node:test';
import assert from 'node:assert/strict';

import {
  decryptSecret,
  encryptSecret,
  maskApiKey,
  normalizePublicDomain,
  normalizeStorageKey,
  signStorageDownloadToken,
  signStorageUploadToken,
  verifyStorageDownloadToken,
  verifyStorageUploadToken,
} from '../src/utils/secretCrypto.ts';
import { isAllowedOrigin } from '../src/utils/cors.ts';
import {
  canManageTenantAiKeys,
  normalizeAiProvider,
  resolveTargetTenantId,
  validateTenantApiKeyInput,
} from '../src/utils/aiPolicy.ts';

test('encryptSecret and decryptSecret round-trip with unique IVs and reject wrong master key', async () => {
  const master = 'test-jwt-secret-1234567890';
  const plaintext = 'AIzaSyD-ExampleTenantKey-9876543210';

  const enc1 = await encryptSecret(plaintext, master);
  const enc2 = await encryptSecret(plaintext, master);

  assert.ok(enc1.startsWith('enc:v1:'));
  assert.notEqual(enc1, enc2, 'Each encryption must use a fresh random IV');
  assert.ok(!enc1.includes(plaintext), 'Ciphertext must not expose raw API key');

  const dec1 = await decryptSecret(enc1, master);
  const dec2 = await decryptSecret(enc2, master);
  assert.equal(dec1, plaintext);
  assert.equal(dec2, plaintext);

  await assert.rejects(() => decryptSecret(enc1, 'wrong-secret'), 'Wrong secret must fail AES-GCM auth tag');
  assert.equal(await decryptSecret('legacy-plain-key', master), 'legacy-plain-key');
});

test('maskApiKey hides the secret interior while preserving short prefix/suffix hints', () => {
  const masked = maskApiKey('AIzaSyD-ExampleTenantKey-9876');
  assert.equal(masked, 'AIzaSy••••9876');
  assert.ok(!masked.includes('ExampleTenantKey'));
  assert.equal(maskApiKey('short1'), 'sh••••t1');
  assert.equal(maskApiKey(''), '••••••••');
});

test('normalizeStorageKey blocks path traversal and control characters', () => {
  assert.equal(normalizeStorageKey('/festivals/f1/posters/a.png'), 'festivals/f1/posters/a.png');
  assert.equal(normalizeStorageKey('templates\\main\\card.png'), 'templates/main/card.png');
  assert.equal(normalizeStorageKey('../etc/passwd'), '');
  assert.equal(normalizeStorageKey('festivals/../../secret'), '');
  assert.equal(normalizeStorageKey('bad\u0000key.png'), '');
});

test('normalizePublicDomain strips protocols and trailing slashes', () => {
  assert.equal(normalizePublicDomain('https://assets.festevent.org/'), 'assets.festevent.org');
  assert.equal(normalizePublicDomain('http://cdn.example.com///'), 'cdn.example.com');
  assert.equal(normalizePublicDomain('assets.festevent.org'), 'assets.festevent.org');
  assert.equal(normalizePublicDomain(''), '');
});

test('signStorageUploadToken binds signature to exact objectKey and expiry', async () => {
  const secret = 'worker-jwt-secret-key';
  const now = 1_800_000_000;
  const exp = now + 900;
  const sig = await signStorageUploadToken('festivals/f1/logo.png', exp, secret);

  assert.equal(
    await verifyStorageUploadToken('festivals/f1/logo.png', String(exp), sig, secret, now + 10),
    true,
  );
  assert.equal(
    await verifyStorageUploadToken('festivals/f1/other.png', String(exp), sig, secret, now + 10),
    false,
    'Signature must not validate for a different objectKey',
  );
  assert.equal(
    await verifyStorageUploadToken('festivals/f1/logo.png', String(exp), sig, secret, exp + 1),
    false,
    'Expired upload token must be rejected',
  );
  assert.equal(
    await verifyStorageUploadToken('festivals/f1/logo.png', String(exp), 'tampered', secret, now + 10),
    false,
  );
});

test('signed download tokens bind to GET, object key, and expiry', async () => {
  const secret = 'worker-jwt-secret-key';
  const now = 1_800_000_000;
  const exp = now + 900;
  const key = 'tenants/t1/private/report.pdf';
  const sig = await signStorageDownloadToken(key, exp, secret);

  assert.equal(await verifyStorageDownloadToken(key, String(exp), sig, secret, now + 10), true);
  assert.equal(await verifyStorageDownloadToken(`${key}.other`, String(exp), sig, secret, now + 10), false);
  assert.equal(await verifyStorageDownloadToken(key, String(exp), sig, secret, exp + 1), false);
  assert.equal(await verifyStorageUploadToken(key, String(exp), sig, secret, now + 10), false);
});

test('isAllowedOrigin accepts Cloudflare Pages, localhost, and configured custom DNS domains/subdomains', () => {
  assert.equal(isAllowedOrigin('https://festevent.pages.dev', '', 'ourdomain.com'), true);
  assert.equal(isAllowedOrigin('https://preview-123.festevent.pages.dev', '', 'ourdomain.com'), true);
  assert.equal(isAllowedOrigin('https://campus1.myfest.org', '', 'myfest.org'), true);
  assert.equal(isAllowedOrigin('https://myfest.org', '', 'https://myfest.org/'), true);
  assert.equal(isAllowedOrigin('https://evil-myfest.org', '', 'myfest.org'), false);
  assert.equal(isAllowedOrigin('https://attacker.example', 'https://festevent.pages.dev', 'myfest.org'), false);
});

test('Tenant BYOK AI helpers enforce strict tenant isolation and input validation', () => {
  const tenantAdmin = {
    id: 'u1',
    email: 'admin@tenant1.org',
    username: 'admin1',
    role: 'admin',
    tenant_id: 'tenant-1',
    is_superadmin: false,
    full_name: 'Admin One',
    organisation_id: 'org-1',
    user_metadata: {},
    app_metadata: {},
    created_at: '2026-01-01T00:00:00Z',
  };
  const teamLeader = { ...tenantAdmin, role: 'team_leader' };
  const superAdmin = { ...tenantAdmin, role: 'superadmin', is_superadmin: true };

  assert.equal(canManageTenantAiKeys(null), false);
  assert.equal(canManageTenantAiKeys(teamLeader), false);
  assert.equal(canManageTenantAiKeys(tenantAdmin), true);
  assert.equal(canManageTenantAiKeys(superAdmin), true);

  // Non-superadmin cannot access another tenant's keys even if requestedTenantId is passed
  assert.equal(resolveTargetTenantId(tenantAdmin, 'tenant-2'), 'tenant-1');
  assert.equal(resolveTargetTenantId(superAdmin, 'tenant-2'), 'tenant-2');

  assert.equal(normalizeAiProvider('GEMINI'), 'gemini');
  assert.equal(normalizeAiProvider('unknown'), null);

  assert.equal(validateTenantApiKeyInput('gemini', 'short').ok, false);
  assert.equal(validateTenantApiKeyInput('gemini', 'AIza key with spaces').ok, false);
  const valid = validateTenantApiKeyInput('gemini', 'AIzaSyTenantOwnedKey12345', 'Main Festival Key');
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.provider, 'gemini');
    assert.equal(valid.label, 'Main Festival Key');
  }
});

test('storage upload URLs and custom public domain URLs normalize cleanly', async () => {
  const cleanDomain = normalizePublicDomain('https://assets.myfest.org/');
  const key = normalizeStorageKey('/festivals/f1/poster.png');
  const exp = Math.floor(Date.now() / 1000) + 900;
  const sig = await signStorageUploadToken(key, exp, 'test-worker-secret');
  const uploadUrl = `https://api.myfest.org/api/storage/object/${key}?exp=${exp}&sig=${encodeURIComponent(sig)}`;

  assert.equal(`https://${cleanDomain}/${key}`, 'https://assets.myfest.org/festivals/f1/poster.png');
  assert.match(uploadUrl, /^https:\/\/api\.myfest\.org\/api\/storage\/object\/festivals\/f1\/poster\.png\?exp=\d+&sig=/);
  assert.equal(await verifyStorageUploadToken(key, String(exp), sig, 'test-worker-secret'), true);
});
