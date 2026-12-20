export type TourStepGroup = 'template-setup' | 'bulk-generation' | 'share-download';

export type TourSurfaceState =
  | 'templates'
  | 'uploads'
  | 'canvas'
  | 'inspector'
  | 'results'
  | 'header';

export interface AdminTourStep {
  id: string;
  group: TourStepGroup;
  groupLabel: string;
  title: string;
  description: string;
  locations?: readonly string[];
  target: string;
  fallbackTarget?: string;
  surface: TourSurfaceState;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const POSTER_STUDIO_TOUR_VERSION = 'v1';

export const POSTER_STUDIO_TOUR_STEPS: readonly AdminTourStep[] = [
  // ── Group 1: Template Setup ────────────────────────────────────────
  {
    id: 'pick-template',
    group: 'template-setup',
    groupLabel: 'Template Setup',
    title: 'Pick or Create a Base Template',
    description:
      'Start by selecting a saved festival template or creating a new one from Starter Minimal. Use the canvas size button in the top bar anytime to switch Instagram or print aspect ratios.',
    target: 'templates-panel',
    fallbackTarget: 'tab-templates',
    surface: 'templates',
  },
  {
    id: 'uploads-library',
    group: 'template-setup',
    groupLabel: 'Template Setup',
    title: 'Upload & Reuse Backgrounds and Icons',
    description:
      'Upload backgrounds or transparent PNG/SVG icons (up to 5 MB; automatically compressed to WebP with transparency preserved). Every upload is saved to your persistent library so you can reuse or swap assets across devices.',
    target: 'uploads-panel',
    fallbackTarget: 'tab-uploads',
    surface: 'uploads',
  },
  {
    id: 'canvas-interaction',
    group: 'template-setup',
    groupLabel: 'Template Setup',
    title: 'Drag & Preview Directly on the Canvas',
    description:
      'Tap or drag any text, icon, or graphic straight on the live poster preview. Use the Zoom and Fit controls at the bottom-right to inspect details cleanly on desktop or touch screens.',
    target: 'canvas-stage',
    surface: 'canvas',
  },
  {
    id: 'minimal-properties',
    group: 'template-setup',
    groupLabel: 'Template Setup',
    title: 'Fine-Tune Text, Images & Mobile Nudge Controls',
    description:
      'Adjust text content, font, size, color, alignment, opacity, or swap icons here. On mobile, tap any element to use the Size slider and directional Nudge pad (↑ ↓ ← →) inside the bottom sheet while watching the canvas above.',
    target: 'layer-inspector',
    fallbackTarget: 'tab-text',
    surface: 'inspector',
  },
  {
    id: 'save-template',
    group: 'template-setup',
    groupLabel: 'Template Setup',
    title: 'Save Your Template',
    description:
      'Click Save to store your layout and background in your festival templates library. Use Undo, Redo, or Reset anytime to safely revert edits.',
    target: 'save-template',
    fallbackTarget: 'export-menu',
    surface: 'header',
  },

  // ── Group 2: Bulk Poster Generation ────────────────────────────────
  {
    id: 'select-results-batch',
    group: 'bulk-generation',
    groupLabel: 'Bulk Poster Generation',
    title: 'Select Multiple Programs & Results',
    description:
      'Open Results to click any event for a single poster, or click Load Pending Frames / + Frame to queue up to 6 competition results into a batch.',
    target: 'results-batch-actions',
    fallbackTarget: 'tab-results',
    surface: 'results',
  },
  {
    id: 'batch-generate',
    group: 'bulk-generation',
    groupLabel: 'Bulk Poster Generation',
    title: 'Preview & Batch-Generate Posters',
    description:
      'Open Batch Mode (in the top bar on desktop, or under ⋯ More on mobile) to review all queued frames rendered with your active template, make quick text edits, and publish or download the entire batch in one step.',
    target: 'batch-toggle',
    fallbackTarget: 'more-menu',
    surface: 'header',
  },

  // ── Group 3: Share & Download Locations ────────────────────────────
  {
    id: 'studio-download-share',
    group: 'share-download',
    groupLabel: 'Share & Download',
    title: 'Download & Share Directly from Poster Studio',
    description:
      'Open Export to download or share immediately without leaving the editor, or switch to Batch Mode for multi-poster bundles:',
    locations: [
      'Export → Download PNG or Download PDF (single high-res poster)',
      'Export → Share Poster (native share sheet or WhatsApp share)',
      'Batch Mode → Export ZIP or Export PDF (all queued posters in one file)',
    ],
    target: 'export-menu',
    surface: 'header',
  },
  {
    id: 'results-media-center-locations',
    group: 'share-download',
    groupLabel: 'Share & Download',
    title: 'Download & Share in Media Center & Published Results',
    description:
      'Every poster you publish is also stored for your team and audience outside Poster Studio:',
    locations: [
      'Leaderboard → Media Center: Download saved posters, share directly to WhatsApp with your preset caption, or Re-edit in Poster Studio.',
      'Results / Published Portal: Auto-published posters appear alongside official published results for instant viewing and sharing.',
    ],
    target: 'tab-results',
    fallbackTarget: 'export-menu',
    surface: 'header',
  },
];

export function getTourStorageKey(userId?: string | null): string {
  const safeUser = (userId || 'default').trim() || 'default';
  return `posterStudio_adminTour_${POSTER_STUDIO_TOUR_VERSION}:${safeUser}`;
}

function getDefaultStorage(): StorageLike | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function hasCompletedOrSkippedAdminTour(
  userId?: string | null,
  storage: StorageLike | null = getDefaultStorage(),
): boolean {
  if (!storage) return true;
  try {
    const raw = storage.getItem(getTourStorageKey(userId));
    if (!raw) return false;
    const parsed = JSON.parse(raw) as { status?: string };
    return parsed?.status === 'completed' || parsed?.status === 'skipped';
  } catch {
    return false;
  }
}

export function saveAdminTourState(
  status: 'completed' | 'skipped',
  userId?: string | null,
  storage: StorageLike | null = getDefaultStorage(),
): void {
  if (!storage) return;
  try {
    storage.setItem(
      getTourStorageKey(userId),
      JSON.stringify({ status, updatedAt: new Date().toISOString() }),
    );
  } catch {
    // Ignore storage quota or private-mode failures
  }
}

export function resetAdminTourState(
  userId?: string | null,
  storage: StorageLike | null = getDefaultStorage(),
): void {
  if (!storage) return;
  try {
    storage.removeItem(getTourStorageKey(userId));
  } catch {
    // Ignore
  }
}
