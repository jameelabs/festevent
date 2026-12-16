import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_EDITORIAL_BRAND,
  normalizeHexColor,
  mixHexColors,
  getContrastInk,
  buildTenantEditorialPalette,
} from '../publicEditorialTheme';

test('normalizeHexColor expands 3-digit hex, normalizes 6-digit hex, and falls back safely', () => {
  assert.equal(normalizeHexColor('#abc'), '#AABBCC');
  assert.equal(normalizeHexColor('  #0b70b8 '), '#0B70B8');
  assert.equal(normalizeHexColor('not-a-color'), DEFAULT_EDITORIAL_BRAND);
  assert.equal(normalizeHexColor(null), DEFAULT_EDITORIAL_BRAND);
  assert.equal(normalizeHexColor(undefined), DEFAULT_EDITORIAL_BRAND);
});

test('getContrastInk returns dark ink on bright surfaces and white ink on dark surfaces', () => {
  assert.equal(getContrastInk('#FCD919'), '#1B1A19');
  assert.equal(getContrastInk('#FFFFFF'), '#1B1A19');
  assert.equal(getContrastInk('#1B1A19'), '#FFFFFF');
  assert.equal(getContrastInk('#0B70B8'), '#FFFFFF');
});

test('mixHexColors blends cleanly and clamps out-of-range weights', () => {
  assert.equal(mixHexColors('#000000', '#FFFFFF', 0), '#000000');
  assert.equal(mixHexColors('#000000', '#FFFFFF', 1), '#FFFFFF');
  assert.equal(mixHexColors('#000000', '#FFFFFF', 0.5), '#808080');
  assert.equal(mixHexColors('#000000', '#FFFFFF', 2.5), '#FFFFFF');
});

test('buildTenantEditorialPalette preserves signature editorial surfaces and tints gradients by tenant brand', () => {
  const defaultPalette = buildTenantEditorialPalette();
  const tealTenantPalette = buildTenantEditorialPalette('#0C8B69');

  assert.equal(defaultPalette.canvas, '#FDF8F2');
  assert.equal(defaultPalette.yellow, '#FCD919');
  assert.equal(defaultPalette.lime, '#B1D577');
  assert.equal(defaultPalette.plum, '#9A7BB5');
  assert.equal(defaultPalette.brand, DEFAULT_EDITORIAL_BRAND);

  assert.equal(tealTenantPalette.brand, '#0C8B69');
  assert.notEqual(tealTenantPalette.heroGradientCss, defaultPalette.heroGradientCss);
  assert.notEqual(tealTenantPalette.bandGradientCss, defaultPalette.bandGradientCss);
  assert.match(tealTenantPalette.heroGradientCss, /^linear-gradient\(/);
  assert.match(tealTenantPalette.bandGradientCss, /^linear-gradient\(/);
  assert.match(tealTenantPalette.footerGradientCss, /^linear-gradient\(/);
});
