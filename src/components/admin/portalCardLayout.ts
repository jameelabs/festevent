export const PORTAL_CARD_GAP = 12;
export const PORTAL_CARD_MIN_WIDTH = 252;
export const PORTAL_CARD_MAX_COLUMNS = 5;

export const STAGE_CARD_ACCENTS = [
  { backgroundColor: '#E8F2FF', borderColor: '#B8D8FF', icon: '#007AFF' },
  { backgroundColor: '#E4F6F0', borderColor: '#A7E3D0', icon: '#0C8B69' },
  { backgroundColor: '#FEF4DF', borderColor: '#FCE0A2', icon: '#F2A723' },
  { backgroundColor: '#FDECE6', borderColor: '#F8C5B4', icon: '#E85A28' },
  { backgroundColor: '#E6F2FB', borderColor: '#B3D7F2', icon: '#0B70B8' },
] as const;

export function getPortalCardAccent(index: number) {
  return STAGE_CARD_ACCENTS[index % STAGE_CARD_ACCENTS.length];
}

export function getPortalCardColumns(availableWidth: number, gap = PORTAL_CARD_GAP) {
  return Math.max(1, Math.min(
    PORTAL_CARD_MAX_COLUMNS,
    Math.floor((availableWidth + gap) / (PORTAL_CARD_MIN_WIDTH + gap)),
  ));
}

export function getPortalCardWidth(availableWidth: number, columns: number, isWeb: boolean, gap = PORTAL_CARD_GAP) {
  if (isWeb) return `calc((100% - ${(columns - 1) * gap}px) / ${columns})` as any;
  return Math.floor((availableWidth - (columns - 1) * gap) / columns);
}
