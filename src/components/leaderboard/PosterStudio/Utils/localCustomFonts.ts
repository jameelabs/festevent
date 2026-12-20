import { loadFont, type FontDefinition } from './fontLoader';

export interface LocalCustomFontRecord {
  id: string;
  family: string;
  category: 'English' | 'Malayalam';
  dataUrl: string;
  fileName: string;
  addedAt: string;
}

const STORAGE_KEY = 'festevent_poster_custom_fonts_v1';
const CUSTOM_FONT_EVENT = 'poster-studio:custom-fonts-changed';

export function readLocalCustomFonts(): LocalCustomFontRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is LocalCustomFontRecord =>
        item
        && typeof item.id === 'string'
        && typeof item.family === 'string'
        && typeof item.dataUrl === 'string',
    );
  } catch {
    return [];
  }
}

export function saveLocalCustomFont(record: LocalCustomFontRecord): void {
  if (typeof window === 'undefined') return;
  const existing = readLocalCustomFonts().filter(
    (item) => item.family.toLowerCase() !== record.family.toLowerCase(),
  );
  const next = [record, ...existing].slice(0, 12);
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota overflow; the font is still registered in document.fonts for this session.
  }
  window.dispatchEvent(new CustomEvent(CUSTOM_FONT_EVENT));
}

export function removeLocalCustomFont(idOrFamily: string): void {
  if (typeof window === 'undefined') return;
  const next = readLocalCustomFonts().filter(
    (item) => item.id !== idOrFamily && item.family !== idOrFamily,
  );
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  window.dispatchEvent(new CustomEvent(CUSTOM_FONT_EVENT));
}

export function notifyCustomFontsChanged(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(CUSTOM_FONT_EVENT));
  }
}

export function subscribeCustomFontsChanged(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener(CUSTOM_FONT_EVENT, listener);
  return () => window.removeEventListener(CUSTOM_FONT_EVENT, listener);
}

export function localFontsToDefinitions(records: LocalCustomFontRecord[]): (FontDefinition & { isCustom: true; localId: string })[] {
  return records.map((record) => ({
    family: record.family,
    url: record.dataUrl,
    cacheKey: `local-font:${record.id}`,
    category: 'Custom Fonts',
    isCustom: true as const,
    localId: record.id,
  }));
}

export async function primeLocalCustomFonts(): Promise<void> {
  const records = readLocalCustomFonts();
  await Promise.allSettled(localFontsToDefinitions(records).map((font) => loadFont(font)));
}
