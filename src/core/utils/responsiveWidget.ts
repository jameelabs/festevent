export type ResponsiveDeviceTier = 'phone' | 'tablet' | 'laptop' | 'desktop' | 'wide';

export type ResponsiveModalVariant =
  | 'confirm'
  | 'formCompact'
  | 'formMedium'
  | 'formWide'
  | 'detail'
  | 'sheet';

export type ResponsiveModalLayout = {
  tier: ResponsiveDeviceTier;
  isPhone: boolean;
  isTablet: boolean;
  isDesktop: boolean;
  isShortViewport: boolean;
  width: number;
  maxHeight: number;
  outerPadding: number;
  headerPaddingX: number;
  headerPaddingY: number;
  bodyPaddingX: number;
  bodyPaddingY: number;
  footerPaddingX: number;
  footerPaddingY: number;
  borderRadius: number;
  useBottomSheet: boolean;
  columns: 1 | 2;
};

export function getResponsiveDeviceTier(viewportWidth: number): ResponsiveDeviceTier {
  if (viewportWidth < 640) return 'phone';
  if (viewportWidth < 900) return 'tablet';
  if (viewportWidth < 1200) return 'laptop';
  if (viewportWidth < 1600) return 'desktop';
  return 'wide';
}

const TARGET_MAX_WIDTH: Record<ResponsiveModalVariant, Record<ResponsiveDeviceTier, number>> = {
  confirm: {
    phone: 440,
    tablet: 480,
    laptop: 500,
    desktop: 520,
    wide: 540,
  },
  formCompact: {
    phone: 560,
    tablet: 620,
    laptop: 680,
    desktop: 740,
    wide: 780,
  },
  formMedium: {
    phone: 600,
    tablet: 680,
    laptop: 760,
    desktop: 820,
    wide: 880,
  },
  formWide: {
    phone: 620,
    tablet: 740,
    laptop: 840,
    desktop: 920,
    wide: 980,
  },
  detail: {
    phone: 620,
    tablet: 740,
    laptop: 820,
    desktop: 900,
    wide: 960,
  },
  sheet: {
    phone: 640,
    tablet: 560,
    laptop: 620,
    desktop: 680,
    wide: 740,
  },
};

export function getResponsiveModalLayout(
  viewportWidth: number,
  viewportHeight: number,
  variant: ResponsiveModalVariant = 'formMedium',
  options?: { allowBottomSheetOnPhone?: boolean },
): ResponsiveModalLayout {
  const safeW = Math.max(320, Math.round(viewportWidth || 1024));
  const safeH = Math.max(480, Math.round(viewportHeight || 800));
  const tier = getResponsiveDeviceTier(safeW);
  const isPhone = tier === 'phone';
  const isTablet = tier === 'tablet';
  const isDesktop = tier === 'laptop' || tier === 'desktop' || tier === 'wide';
  const isShortViewport = safeH < 680;
  const useBottomSheet = isPhone && (options?.allowBottomSheetOnPhone ?? false);

  const outerPadding = isPhone ? (useBottomSheet ? 0 : 12) : isTablet ? 20 : 28;
  const availableW = Math.max(280, safeW - outerPadding * 2);
  const desiredMaxW = TARGET_MAX_WIDTH[variant][tier];

  let computedWidth: number;
  if (variant === 'sheet') {
    if (isPhone) {
      computedWidth = safeW;
    } else {
      computedWidth = Math.min(desiredMaxW, Math.round(safeW * (isTablet ? 0.72 : 0.56)), availableW);
    }
  } else if (useBottomSheet) {
    computedWidth = safeW;
  } else {
    computedWidth = Math.min(desiredMaxW, availableW);
  }

  const verticalMargin = isPhone ? (useBottomSheet ? 24 : 24) : isShortViewport ? 28 : 48;
  const maxHeight =
    variant === 'sheet'
      ? safeH
      : Math.max(320, Math.min(safeH - verticalMargin, Math.round(safeH * (isPhone ? 0.92 : 0.9))));

  const columns: 1 | 2 =
    variant === 'confirm' || isPhone ? 1 : 2;

  return {
    tier,
    isPhone,
    isTablet,
    isDesktop,
    isShortViewport,
    width: computedWidth,
    maxHeight,
    outerPadding,
    headerPaddingX: isPhone ? 16 : isDesktop ? 24 : 20,
    headerPaddingY: isPhone || isShortViewport ? 12 : 16,
    bodyPaddingX: isPhone ? 16 : isDesktop ? 24 : 20,
    bodyPaddingY: isPhone || isShortViewport ? 14 : 20,
    footerPaddingX: isPhone ? 16 : isDesktop ? 24 : 20,
    footerPaddingY: isPhone || isShortViewport ? 12 : 16,
    borderRadius: useBottomSheet ? 20 : isPhone ? 16 : 18,
    useBottomSheet,
    columns,
  };
}

export function getResponsiveDrawerWidth(viewportWidth: number): number {
  const safeW = Math.max(320, Math.round(viewportWidth || 1024));
  if (safeW < 640) return safeW;
  if (safeW < 900) return Math.min(540, Math.round(safeW * 0.72));
  if (safeW < 1280) return Math.min(600, Math.round(safeW * 0.54));
  return Math.min(660, Math.round(safeW * 0.46));
}

export function getToolsModeGridSpec(viewportWidth: number): {
  minCardWidth: number;
  gap: number;
  quickTileWidth: number;
  quickIconSize: number;
  heroPaddingX: number;
  heroPaddingY: number;
  containerPaddingX: number;
  containerMaxWidth: number;
  useWrappedQuickLaunch: boolean;
} {
  const safeW = Math.max(320, Math.round(viewportWidth || 1024));
  if (safeW < 480) {
    return {
      minCardWidth: 260,
      gap: 10,
      quickTileWidth: 68,
      quickIconSize: 46,
      heroPaddingX: 14,
      heroPaddingY: 18,
      containerPaddingX: 12,
      containerMaxWidth: 1520,
      useWrappedQuickLaunch: false,
    };
  }
  if (safeW < 768) {
    return {
      minCardWidth: 220,
      gap: 12,
      quickTileWidth: 72,
      quickIconSize: 48,
      heroPaddingX: 18,
      heroPaddingY: 20,
      containerPaddingX: 16,
      containerMaxWidth: 1520,
      useWrappedQuickLaunch: false,
    };
  }
  if (safeW < 1024) {
    return {
      minCardWidth: 224,
      gap: 14,
      quickTileWidth: 72,
      quickIconSize: 50,
      heroPaddingX: 24,
      heroPaddingY: 24,
      containerPaddingX: 20,
      containerMaxWidth: 1520,
      useWrappedQuickLaunch: true,
    };
  }
  if (safeW < 1400) {
    return {
      minCardWidth: 236,
      gap: 14,
      quickTileWidth: 66,
      quickIconSize: 48,
      heroPaddingX: 28,
      heroPaddingY: 28,
      containerPaddingX: 24,
      containerMaxWidth: 1520,
      useWrappedQuickLaunch: true,
    };
  }
  return {
    minCardWidth: 248,
    gap: 16,
    quickTileWidth: 66,
    quickIconSize: 48,
    heroPaddingX: 30,
    heroPaddingY: 28,
    containerPaddingX: 28,
    containerMaxWidth: 1560,
    useWrappedQuickLaunch: true,
  };
}
