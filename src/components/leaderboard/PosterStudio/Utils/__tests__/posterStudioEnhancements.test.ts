import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  INSTAGRAM_POSTER_PRESETS,
  ALL_POSTER_DIMENSION_PRESETS,
  formatAspectRatio,
  validateCustomDimensions,
  findMatchingDimensionPreset,
  resizeLayersForDimensions,
} from '../posterDimensions';
import { LayerSchema, type LayerData } from '../../Stores/layerStore';
import { resolveTemplateVariables } from '../resolver';
import {
  MAX_POSTER_ASSET_BYTES,
  choosePreparedImage,
  sanitizeSvgMarkup,
  validatePosterAssetFile,
} from '../imageCompressor';
import {
  buildPdfBlobFromPages,
  buildZipBlobFromFiles,
  sanitizeExportFilename,
} from '../posterExportHelper';
import {
  POSTER_STUDIO_TOUR_STEPS,
  getTourStorageKey,
  hasCompletedOrSkippedAdminTour,
  resetAdminTourState,
  saveAdminTourState,
  type StorageLike,
} from '../../Tour/tourConfig';

test('Instagram poster presets cover 3:4, 4:5, 1:1, 9:16, and 1.91:1', () => {
  const ratios = INSTAGRAM_POSTER_PRESETS.map((p) => p.aspectRatio);
  assert.deepEqual(ratios, ['3:4', '4:5', '1:1', '9:16', '1.91:1']);
  assert.equal(INSTAGRAM_POSTER_PRESETS[0].width, 1080);
  assert.equal(INSTAGRAM_POSTER_PRESETS[0].height, 1440);
  assert.equal(INSTAGRAM_POSTER_PRESETS[1].width, 1080);
  assert.equal(INSTAGRAM_POSTER_PRESETS[1].height, 1350);
  assert.equal(INSTAGRAM_POSTER_PRESETS[2].width, 1080);
  assert.equal(INSTAGRAM_POSTER_PRESETS[2].height, 1080);
  assert.equal(INSTAGRAM_POSTER_PRESETS[3].width, 1080);
  assert.equal(INSTAGRAM_POSTER_PRESETS[3].height, 1920);
  assert.equal(INSTAGRAM_POSTER_PRESETS[4].width, 1080);
  assert.equal(INSTAGRAM_POSTER_PRESETS[4].height, 566);
});

test('validateCustomDimensions enforces safe bounds and rounds values', () => {
  assert.equal(validateCustomDimensions(200, 1080).valid, false);
  assert.equal(validateCustomDimensions(1080, 5000).valid, false);
  assert.equal(validateCustomDimensions(Number.NaN, 1080).valid, false);
  const ok = validateCustomDimensions(1080.4, 1350.6);
  assert.equal(ok.valid, true);
  if (ok.valid) {
    assert.equal(ok.width, 1080);
    assert.equal(ok.height, 1351);
  }
});

test('formatAspectRatio and findMatchingDimensionPreset resolve standard and custom ratios', () => {
  assert.equal(formatAspectRatio(1080, 1440), '3:4');
  assert.equal(formatAspectRatio(1080, 1350), '4:5');
  assert.equal(formatAspectRatio(1080, 566), '1.91:1');
  assert.equal(formatAspectRatio(1600, 800), '2:1');
  assert.equal(findMatchingDimensionPreset(1080, 1440)?.shortLabel, 'IG 3:4');
  assert.ok(ALL_POSTER_DIMENSION_PRESETS.length >= 7);
});

test('Royal Result Editorial template file is removed and templateStore uses Starter Minimal', () => {
  const studioRoot = path.resolve(process.cwd(), 'src/components/leaderboard/PosterStudio');
  assert.equal(fs.existsSync(path.join(studioRoot, 'Templates/royalResultTemplate.ts')), false);
  const storeSource = fs.readFileSync(path.join(studioRoot, 'Stores/templateStore.ts'), 'utf8');
  assert.equal(storeSource.includes("STARTER_MINIMAL_TEMPLATE_ID = 'starter-template'"), true);
  assert.equal(storeSource.includes('loadRoyalResultTemplate'), false);
});

test('resizeLayersForDimensions scales starter layers cleanly across IG 1:1 and 9:16', () => {
  const sampleLayers: LayerData[] = [
    {
      id: 'bg-card',
      type: 'shape',
      shapeKind: 'rounded-rect',
      version: '1.0',
      name: 'Background Card',
      x: 80,
      y: 120,
      width: 920,
      height: 1120,
      rotation: 0,
      scaleX: 1,
      scaleY: 1,
      opacity: 1,
      fill: '#FFFFFF',
      zIndex: 1,
      isVisible: true,
      isLocked: false,
      lockProfile: 'editable',
    },
    {
      id: 'title',
      type: 'text',
      version: '1.0',
      name: 'Event Name',
      text: '{event_name}',
      dynamicBinding: 'event_name',
      x: 100,
      y: 220,
      width: 880,
      height: 80,
      rotation: 0,
      scaleX: 1,
      scaleY: 1,
      opacity: 1,
      fontSize: 48,
      fontFamily: 'Outfit',
      fontWeight: 700,
      fill: '#0F172A',
      align: 'center',
      zIndex: 2,
      isVisible: true,
      isLocked: false,
      lockProfile: 'editable',
    },
  ];

  for (const layer of sampleLayers) {
    assert.equal(LayerSchema.safeParse(layer).success, true);
  }

  const squareLayers = resizeLayersForDimensions(sampleLayers, 1080, 1440, 1080, 1080);
  assert.equal(squareLayers.length, 2);
  assert.ok(squareLayers[0].width >= 4 && squareLayers[0].height >= 4);
  assert.ok((squareLayers[1].fontSize || 0) >= 8);

  const storyLayers = resizeLayersForDimensions(sampleLayers, 1080, 1440, 1080, 1920);
  assert.ok(storyLayers[0].height > 1200);
});

test('validatePosterAssetFile enforces 5 MB file size cap and MIME rules', () => {
  const smallPng = new File([new Uint8Array(1024)], 'icon.png', { type: 'image/png' });
  assert.deepEqual(validatePosterAssetFile(smallPng, { allowSvg: true }), { mimeType: 'image/png', isSvg: false });
  assert.deepEqual(validatePosterAssetFile(smallPng, { allowSvg: false }), { mimeType: 'image/png', isSvg: false });

  const svgIcon = new File(['<svg xmlns="http://www.w3.org/2000/svg"></svg>'], 'logo.svg', { type: 'image/svg+xml' });
  assert.deepEqual(validatePosterAssetFile(svgIcon, { allowSvg: true }), { mimeType: 'image/svg+xml', isSvg: true });
  assert.throws(
    () => validatePosterAssetFile(svgIcon, { allowSvg: false }),
    /SVG files are supported for icons/i,
  );

  const oversized = new File([new Uint8Array(MAX_POSTER_ASSET_BYTES + 1)], 'huge.png', { type: 'image/png' });
  assert.throws(
    () => validatePosterAssetFile(oversized, { allowSvg: false }),
    /exceeds the 5 MB limit/i,
  );
});

test('sanitizeSvgMarkup strips scripts, event handlers, and javascript URIs', () => {
  const malicious = '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><script>alert(2)</script><a href="javascript:alert(3)"><circle cx="10" cy="10" r="8" onclick="evil()" /></a></svg>';
  const clean = sanitizeSvgMarkup(malicious);
  assert.equal(/<script/i.test(clean), false);
  assert.equal(/onload|onclick/i.test(clean), false);
  assert.equal(/javascript:/i.test(clean), false);
  assert.equal(/<circle/i.test(clean), true);
});

test('choosePreparedImage prefers WebP conversion and rejects oversized inflation', () => {
  const original = new File([new Uint8Array(200_000)], 'banner.png', { type: 'image/png' });
  const webpCandidate = new File([new Uint8Array(80_000)], 'banner.webp', { type: 'image/webp' });
  const chosen = choosePreparedImage(original, webpCandidate);
  assert.equal(chosen.type, 'image/webp');
  assert.equal(chosen.size, 80_000);

  const inflatedSameType = new File([new Uint8Array(250_000)], 'banner.png', { type: 'image/png' });
  const fallback = choosePreparedImage(original, inflatedSameType);
  assert.equal(fallback, original);
});

test('resolveTemplateVariables suppresses empty wrapped parentheses like ({unit_3})', () => {
  assert.equal(resolveTemplateVariables('({unit_1})', { unit_1: 'Unit A' }), '(Unit A)');
  assert.equal(resolveTemplateVariables('({unit_3})', { unit_3: '' }), '');
  assert.equal(resolveTemplateVariables('({unit_3})', { unit_3: '   ' }), '');
});

test('sanitizeExportFilename and buildPdfBlobFromPages generate valid PNG/PDF outputs', async () => {
  assert.equal(sanitizeExportFilename('  Pencil Drawing #1 (Senior) ', 'png'), 'pencil-drawing-1-senior.png');
  assert.equal(sanitizeExportFilename('Festival Batch 2026', 'pdf'), 'festival-batch-2026.pdf');

  // Minimal 1x1 transparent PNG data URL
  const tinyPngDataUrl = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
  const pdfBlob = await buildPdfBlobFromPages([
    { dataUrl: tinyPngDataUrl, width: 1080, height: 1440 },
    { dataUrl: tinyPngDataUrl, width: 1080, height: 1080 },
  ]);
  assert.ok(pdfBlob.size > 100);
  const headerText = await pdfBlob.slice(0, 8).text();
  assert.ok(headerText.startsWith('%PDF-'), `Expected %PDF- header, got: ${headerText}`);
});

test('buildZipBlobFromFiles produces a valid PKZIP archive with embedded filenames', async () => {
  assert.equal(sanitizeExportFilename('Festival Batch 2026', 'zip'), 'festival-batch-2026.zip');
  const zipBlob = buildZipBlobFromFiles([
    { filename: 'poster-01.png', data: new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a]) },
    { filename: 'poster-02.png', data: new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x01, 0x02]) },
  ]);
  assert.equal(zipBlob.type, 'application/zip');
  const bytes = new Uint8Array(await zipBlob.arrayBuffer());
  // Local file header signature PK\x03\x04
  assert.equal(bytes[0], 0x50);
  assert.equal(bytes[1], 0x4b);
  assert.equal(bytes[2], 0x03);
  assert.equal(bytes[3], 0x04);
  const rawAscii = new TextDecoder('latin1').decode(bytes);
  assert.ok(rawAscii.includes('poster-01.png'));
  assert.ok(rawAscii.includes('poster-02.png'));
  assert.ok(rawAscii.includes('PK\x05\x06'), 'Expected ZIP End of Central Directory signature');
});

test('Admin User Tour covers all 3 workflows and persists completion/skip state per admin user', () => {
  const groups = new Set(POSTER_STUDIO_TOUR_STEPS.map((step) => step.group));
  assert.equal(groups.has('template-setup'), true);
  assert.equal(groups.has('bulk-generation'), true);
  assert.equal(groups.has('share-download'), true);

  for (const step of POSTER_STUDIO_TOUR_STEPS) {
    assert.ok(step.id.length > 0);
    assert.ok(step.target.length > 0);
    assert.ok(step.title.length > 0);
    assert.ok(step.description.length > 0);
  }

  // Verify share & download steps explicitly document Poster Studio + Media Center / Published Results
  const shareSteps = POSTER_STUDIO_TOUR_STEPS.filter((step) => step.group === 'share-download');
  const combinedShareCopy = shareSteps
    .map((s) => `${s.description} ${(s.locations || []).join(' ')}`)
    .join(' ');
  assert.ok(/PNG/i.test(combinedShareCopy));
  assert.ok(/PDF/i.test(combinedShareCopy));
  assert.ok(/ZIP/i.test(combinedShareCopy));
  assert.ok(/WhatsApp/i.test(combinedShareCopy));
  assert.ok(/Media Center/i.test(combinedShareCopy));

  // Verify persistence per user with in-memory StorageLike
  const store = new Map<string, string>();
  const mockStorage: StorageLike = {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => { store.set(key, value); },
    removeItem: (key) => { store.delete(key); },
  };

  assert.equal(hasCompletedOrSkippedAdminTour('admin-1', mockStorage), false);
  saveAdminTourState('skipped', 'admin-1', mockStorage);
  assert.equal(hasCompletedOrSkippedAdminTour('admin-1', mockStorage), true);
  assert.equal(hasCompletedOrSkippedAdminTour('admin-2', mockStorage), false);
  assert.ok(store.has(getTourStorageKey('admin-1')));

  resetAdminTourState('admin-1', mockStorage);
  assert.equal(hasCompletedOrSkippedAdminTour('admin-1', mockStorage), false);
  saveAdminTourState('completed', 'admin-1', mockStorage);
  assert.equal(hasCompletedOrSkippedAdminTour('admin-1', mockStorage), true);
});

