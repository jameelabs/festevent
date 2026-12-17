import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getResponsiveDeviceTier,
  getResponsiveDrawerWidth,
  getResponsiveModalLayout,
  getToolsModeGridSpec,
} from '../src/core/utils/responsiveWidget';

test('getResponsiveDeviceTier classifies phone, tablet, laptop, desktop, and wide screens', () => {
  assert.equal(getResponsiveDeviceTier(390), 'phone');
  assert.equal(getResponsiveDeviceTier(768), 'tablet');
  assert.equal(getResponsiveDeviceTier(1024), 'laptop');
  assert.equal(getResponsiveDeviceTier(1440), 'desktop');
  assert.equal(getResponsiveDeviceTier(1920), 'wide');
});

test('formWide and detail modals expand generously on big screens and never shrink on desktop', () => {
  const phone = getResponsiveModalLayout(390, 844, 'formWide');
  const tablet = getResponsiveModalLayout(768, 1024, 'formWide');
  const laptop = getResponsiveModalLayout(1024, 768, 'formWide');
  const desktop = getResponsiveModalLayout(1440, 900, 'formWide');
  const wide = getResponsiveModalLayout(1920, 1080, 'formWide');

  assert.equal(phone.isPhone, true);
  assert.equal(phone.columns, 1);
  assert.ok(phone.width <= 390 - 24 && phone.width >= 320);

  assert.equal(tablet.columns, 2);
  assert.ok(tablet.width >= 700 && tablet.width <= 768 - 40);

  assert.ok(laptop.width >= 820);
  assert.ok(desktop.width >= 900, `Expected desktop formWide width >= 900, got ${desktop.width}`);
  assert.ok(wide.width >= 960, `Expected wide formWide width >= 960, got ${wide.width}`);
  assert.ok(desktop.width > tablet.width, 'Desktop modal must be wider than tablet modal');

  const detailDesktop = getResponsiveModalLayout(1440, 900, 'detail');
  const detailTablet = getResponsiveModalLayout(768, 1024, 'detail');
  assert.ok(detailDesktop.width >= 880, `Expected desktop detail width >= 880, got ${detailDesktop.width}`);
  assert.ok(detailDesktop.width > detailTablet.width, 'Desktop detail modal must be wider than tablet');
  assert.ok(detailDesktop.maxHeight >= 760, 'Desktop detail modal must not be squashed to 380px');
});

test('bottom-sheet phone option adapts to full-width bottom sheet on phone and centered dialog on desktop', () => {
  const phoneSheet = getResponsiveModalLayout(390, 844, 'formMedium', { allowBottomSheetOnPhone: true });
  const desktopDialog = getResponsiveModalLayout(1440, 900, 'formMedium', { allowBottomSheetOnPhone: true });

  assert.equal(phoneSheet.useBottomSheet, true);
  assert.equal(phoneSheet.width, 390);
  assert.equal(desktopDialog.useBottomSheet, false);
  assert.ok(desktopDialog.width >= 800 && desktopDialog.width <= 840);
});

test('drawer width and Tools Mode grid spec scale cleanly from phone to wide desktop', () => {
  assert.equal(getResponsiveDrawerWidth(390), 390);
  assert.ok(getResponsiveDrawerWidth(768) >= 500 && getResponsiveDrawerWidth(768) <= 560);
  assert.ok(getResponsiveDrawerWidth(1440) >= 620 && getResponsiveDrawerWidth(1440) <= 680);

  const phoneTools = getToolsModeGridSpec(390);
  const tabletTools = getToolsModeGridSpec(768);
  const desktopTools = getToolsModeGridSpec(1440);

  assert.equal(phoneTools.useWrappedQuickLaunch, false);
  assert.equal(tabletTools.useWrappedQuickLaunch, true);
  assert.equal(desktopTools.useWrappedQuickLaunch, true);
  assert.ok(desktopTools.heroPaddingX > phoneTools.heroPaddingX);
  assert.ok(desktopTools.containerMaxWidth >= 1520);
});
