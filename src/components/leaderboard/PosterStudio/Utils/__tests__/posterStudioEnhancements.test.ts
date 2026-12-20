import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INSTAGRAM_POSTER_PRESETS,
  ALL_POSTER_DIMENSION_PRESETS,
  formatAspectRatio,
  validateCustomDimensions,
  findMatchingDimensionPreset,
  resizeLayersForDimensions,
} from '../posterDimensions';
import {
  ROYAL_RESULT_TEMPLATE,
  ROYAL_RESULT_TEMPLATE_ID,
  ROYAL_RESULT_SAMPLE_VARIABLES,
  createRoyalResultTemplate,
} from '../../Templates/royalResultTemplate';
import { LayerSchema } from '../../Stores/layerStore';
import { resolveTemplateVariables } from '../resolver';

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

test('Royal Result Editorial template passes LayerSchema validation and contains key editorial elements', () => {
  assert.equal(ROYAL_RESULT_TEMPLATE.id, ROYAL_RESULT_TEMPLATE_ID);
  assert.equal(ROYAL_RESULT_TEMPLATE.width, 1080);
  assert.equal(ROYAL_RESULT_TEMPLATE.height, 1440);
  assert.equal(ROYAL_RESULT_TEMPLATE.aspect_ratio, '3:4');
  assert.ok(ROYAL_RESULT_TEMPLATE.layers.length >= 20);

  for (const layer of ROYAL_RESULT_TEMPLATE.layers) {
    const parsed = LayerSchema.safeParse(layer);
    assert.equal(
      parsed.success,
      true,
      `Layer "${layer.id}" failed LayerSchema validation: ${!parsed.success ? parsed.error.message : ''}`,
    );
  }

  const shapeKinds = new Set(
    ROYAL_RESULT_TEMPLATE.layers
      .filter((l) => l.type === 'shape')
      .map((l) => l.shapeKind),
  );
  assert.equal(shapeKinds.has('fountain-pen'), true);
  assert.equal(shapeKinds.has('concentric-2'), true);
  assert.equal(shapeKinds.has('concentric-3'), true);

  const bindings = new Set(
    ROYAL_RESULT_TEMPLATE.layers
      .map((l) => l.dynamicBinding)
      .filter(Boolean),
  );
  for (const expected of ['result_no', 'category_name', 'event_name', 'name_1', 'unit_1', 'name_2', 'unit_2', 'name_3', 'unit_3']) {
    assert.equal(bindings.has(expected), true, `Missing dynamicBinding ${expected}`);
  }
});

test('resizeLayersForDimensions scales Royal Result template cleanly to IG 1:1 and IG 9:16', () => {
  const squareTpl = createRoyalResultTemplate({ width: 1080, height: 1080, aspectRatio: '1:1' });
  assert.equal(squareTpl.layers.length, ROYAL_RESULT_TEMPLATE.layers.length);
  for (const layer of squareTpl.layers) {
    assert.ok(layer.width >= 4);
    assert.ok(layer.height >= 4);
    if (layer.type === 'text') {
      assert.ok((layer.fontSize || 0) >= 8);
    }
  }

  // Circular / illustration graphics should preserve their aspect ratio when resized
  const origPen = ROYAL_RESULT_TEMPLATE.layers.find((l) => l.shapeKind === 'fountain-pen')!;
  const squarePen = squareTpl.layers.find((l) => l.shapeKind === 'fountain-pen')!;
  const origRatio = origPen.width / origPen.height;
  const squareRatio = squarePen.width / squarePen.height;
  assert.ok(Math.abs(origRatio - squareRatio) < 0.05);

  const storyLayers = resizeLayersForDimensions(
    ROYAL_RESULT_TEMPLATE.layers,
    1080,
    1440,
    1080,
    1920,
  );
  const storyBg = storyLayers.find((l) => l.id === 'rr_bg_navy')!;
  assert.ok(storyBg.height > 1200);
});

test('resolveTemplateVariables suppresses empty wrapped parentheses like ({unit_3})', () => {
  assert.equal(resolveTemplateVariables('({unit_1})', ROYAL_RESULT_SAMPLE_VARIABLES), '(Isfahan)');
  assert.equal(resolveTemplateVariables('({unit_3})', { unit_3: '' }), '');
  assert.equal(resolveTemplateVariables('({unit_3})', { unit_3: '   ' }), '');
});
