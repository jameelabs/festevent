import test from 'node:test';
import assert from 'node:assert/strict';
import {
  base64ToUint8Array,
  parseChunkedSentinel,
  reassembleChunksToBytes,
  splitBufferForD1,
} from '../../../worker/src/utils/storageFallback';
import {
  buildCertificatePrintHtml,
  buildIdCardsPrintHtml,
  sanitizeCssColor,
  sanitizeSafeImageSrc,
} from './credentialHtmlTemplates';

test('splitBufferForD1 stores payloads <= chunk threshold inline and round-trips cleanly', () => {
  const src = new Uint8Array(1024);
  for (let i = 0; i < src.length; i++) src[i] = i % 251;
  const encoded = splitBufferForD1(src.buffer, 4096);
  assert.equal(encoded.mode, 'inline');
  if (encoded.mode === 'inline') {
    assert.equal(parseChunkedSentinel(encoded.bodyBase64), null);
    const decoded = base64ToUint8Array(encoded.bodyBase64);
    assert.deepEqual(decoded, src);
  }
});

test('splitBufferForD1 chunks multi-MB payloads safely under D1 1MB limit and reassembles identically', () => {
  const totalBytes = 1_200_000; // 1.2 MB PNG/WebP
  const src = new Uint8Array(totalBytes);
  for (let i = 0; i < totalBytes; i++) src[i] = (i * 31 + 7) & 0xff;

  const encoded = splitBufferForD1(src.buffer);
  assert.equal(encoded.mode, 'chunked');
  if (encoded.mode === 'chunked') {
    assert.equal(encoded.chunks.length, 3);
    assert.equal(parseChunkedSentinel(encoded.sentinel), 3);
    for (const chunk of encoded.chunks) {
      assert.ok(chunk.length < 700_000, 'each base64 chunk must stay well below D1 1MB limit');
    }
    const restored = reassembleChunksToBytes(encoded.chunks);
    assert.equal(restored.byteLength, totalBytes);
    assert.deepEqual(restored, src);
  }
});

test('sanitizeCssColor and sanitizeSafeImageSrc block unsafe CSS/XSS payloads', () => {
  assert.equal(sanitizeCssColor('#0F766E', '#000000'), '#0F766E');
  assert.equal(sanitizeCssColor('red; background:url(javascript:alert(1))', '#000000'), '#000000');
  assert.equal(sanitizeSafeImageSrc('https://cdn.example.com/bg.png'), 'https://cdn.example.com/bg.png');
  assert.equal(sanitizeSafeImageSrc('data:image/png;base64,iVBORw0KGgo='), 'data:image/png;base64,iVBORw0KGgo=');
  assert.equal(sanitizeSafeImageSrc('javascript:alert(1)'), null);
  assert.equal(sanitizeSafeImageSrc('data:image/svg+xml;base64,PHN2Zz4='), null);
  assert.equal(sanitizeSafeImageSrc('https://evil.com/a.png" onload="alert(1)'), null);
});

test('buildCertificatePrintHtml honors Canva-style design options and escapes untrusted input', () => {
  const html = buildCertificatePrintHtml(
    [
      {
        id: 'cert-12345678',
        participantName: 'Ameen <script>alert(1)</script>',
        chestNumber: '101',
        organisationName: 'Al-Falah Unit',
        categoryCode: 'J',
        itemName: 'Elocution',
        awardKind: 'achievement',
        rank: 1,
        grade: 'A',
      },
    ],
    {
      festivalName: 'Kalolsavam 2026',
      subtitle: 'OFFICIAL CERTIFICATE',
      template: 'classic_gold',
      signatoryLeft: 'Director',
      signatoryRight: 'Convener',
      issueDate: '18 Dec 2026',
      accentColor: '#7C3AED',
      surfaceColor: '#FFFDF8',
      textColor: '#111827',
      borderStyle: 'solid',
      fontStyle: 'editorial',
      backgroundImageUrl: 'data:image/png;base64,iVBORw0KGgo=',
      showQr: true,
      showDate: true,
    },
  );

  assert.ok(html.includes('#7C3AED'));
  assert.ok(html.includes('8px solid #7C3AED'));
  assert.ok(html.includes('Ameen &lt;script&gt;alert(1)&lt;/script&gt;'));
  assert.ok(!html.includes('<script>alert(1)</script>'));
  assert.ok(html.includes('cert-bg-img'));
  assert.ok(html.includes('1st Place'));
});

test('buildIdCardsPrintHtml supports classic_band, lanyard_portrait, and minimal_split layouts', () => {
  const card = {
    id: 'pass-001',
    fullName: 'Dr. Ananya Menon',
    codeNumber: 'JDG-001',
    roleLabel: 'Judge',
    organisationName: 'Stage 1 Jury',
    categoryCode: 'S',
    accentColor: '#7C3AED',
  };

  const portraitHtml = buildIdCardsPrintHtml([card], {
    festivalName: 'Kalolsavam 2026',
    subtitle: 'OFFICIAL PASS',
    layout: 'lanyard_portrait',
    headerColor: '#0F766E',
    showQr: true,
    showCategory: true,
  });
  assert.ok(portraitHtml.includes('id-card--portrait'));
  assert.ok(portraitHtml.includes('id-slot'));
  assert.ok(portraitHtml.includes('#0F766E'));

  const minimalHtml = buildIdCardsPrintHtml([card], {
    festivalName: 'Kalolsavam 2026',
    subtitle: 'OFFICIAL PASS',
    layout: 'minimal_split',
    showQr: false,
  });
  assert.ok(minimalHtml.includes('id-card--minimal'));
  assert.ok(!minimalHtml.includes('<svg'));
});
