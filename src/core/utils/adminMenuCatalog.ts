export type CanvaHomeCategoryId = 'all' | 'core' | 'stage' | 'results' | 'print' | 'settings';

export type AdminToolCategoryId = Exclude<CanvaHomeCategoryId, 'all'>;

export type AdminMenuIconKey =
  | 'layout-dashboard'
  | 'users'
  | 'list-music'
  | 'list-checks'
  | 'calendar-days'
  | 'sparkles'
  | 'panels-top-left'
  | 'building-2'
  | 'file-spreadsheet'
  | 'megaphone'
  | 'user-check'
  | 'scale'
  | 'globe-2'
  | 'user-round-cog'
  | 'mic'
  | 'eye'
  | 'trophy'
  | 'bar-chart-3'
  | 'sliders-horizontal'
  | 'clipboard-list'
  | 'medal'
  | 'image'
  | 'images'
  | 'gavel'
  | 'badge-plus'
  | 'settings'
  | 'calendar'
  | 'tag'
  | 'calculator'
  | 'palette'
  | 'key-round'
  | 'printer'
  | 'award'
  | 'credit-card'
  | 'book-open';

export type AdminFeatureModuleKey =
  | 'team_leader_management'
  | 'judge_portal'
  | 'stage_management'
  | 'smart_announcer'
  | 'poster_studio'
  | 'media_center';

export type AdminMenuTool = {
  id: string;
  label: string;
  shortLabel: string;
  subtitle: string;
  path: string;
  sectionLabel: string;
  category: AdminToolCategoryId;
  iconKey: AdminMenuIconKey;
  accentColor: string;
  softBg: string;
  darkBg: string;
  quickLaunch?: boolean;
  featureModule?: AdminFeatureModuleKey;
  requiresCommunicationFlag?: boolean;
  keywords: string[];
};

export type CanvaHomeCategoryMeta = {
  id: CanvaHomeCategoryId;
  label: string;
};

export const CANVA_HOME_CATEGORIES: CanvaHomeCategoryMeta[] = [
  { id: 'all', label: 'All Tools' },
  { id: 'core', label: 'Festival Setup' },
  { id: 'stage', label: 'Stage & Judging' },
  { id: 'results', label: 'Results & Media' },
  { id: 'print', label: 'Print & Portals' },
  { id: 'settings', label: 'Settings & Rules' },
];

export const ADMIN_MENU_TOOLS: AdminMenuTool[] = [
  {
    id: 'participants',
    label: 'Participants',
    shortLabel: 'Participants',
    subtitle: 'Register students, chest numbers & verification',
    path: '/(admin)/participants',
    sectionLabel: 'Participants',
    category: 'core',
    iconKey: 'users',
    accentColor: '#007AFF',
    softBg: '#E8F2FF',
    darkBg: 'rgba(10, 132, 255, 0.18)',
    quickLaunch: true,
    keywords: ['students', 'candidates', 'registration', 'chest numbers', 'roster'],
  },
  {
    id: 'programs',
    label: 'Programs',
    shortLabel: 'Programs',
    subtitle: 'Assign participants to individual & group events',
    path: '/(admin)/participants/programs',
    sectionLabel: 'Programs',
    category: 'core',
    iconKey: 'list-music',
    accentColor: '#6E38B8',
    softBg: '#F2EBFA',
    darkBg: 'rgba(139, 92, 246, 0.20)',
    quickLaunch: true,
    keywords: ['entries', 'registrations', 'program desk', 'substitutions'],
  },
  {
    id: 'competitions',
    label: 'Competitions',
    shortLabel: 'Competitions',
    subtitle: 'View all added competitions & enable handbook items',
    path: '/(admin)/settings/items',
    sectionLabel: 'Festival Settings',
    category: 'core',
    iconKey: 'list-checks',
    accentColor: '#0F766E',
    softBg: '#E6F7F5',
    darkBg: 'rgba(20, 184, 166, 0.18)',
    quickLaunch: true,
    keywords: ['item activation', 'items', 'events', 'handbook', 'custom competition', 'added'],
  },
  {
    id: 'teams',
    label: 'Teams',
    shortLabel: 'Teams',
    subtitle: 'Manage units, houses, departments & team stats',
    path: '/(admin)/organisations',
    sectionLabel: 'Teams',
    category: 'core',
    iconKey: 'building-2',
    accentColor: '#0B70B8',
    softBg: '#E6F2FA',
    darkBg: 'rgba(14, 165, 233, 0.18)',
    quickLaunch: true,
    keywords: ['organisations', 'units', 'colleges', 'houses', 'schools'],
  },
  {
    id: 'bulk-import',
    label: 'Bulk Import',
    shortLabel: 'Import',
    subtitle: 'Import participants & entries from Excel or CSV',
    path: '/(admin)/bulk-import',
    sectionLabel: 'Bulk Import',
    category: 'core',
    iconKey: 'file-spreadsheet',
    accentColor: '#0C8B69',
    softBg: '#E4F6F0',
    darkBg: 'rgba(16, 185, 129, 0.18)',
    quickLaunch: false,
    keywords: ['excel', 'csv', 'upload', 'spreadsheet', 'batch'],
  },
  {
    id: 'schedule-venues',
    label: 'Schedule & Venues',
    shortLabel: 'Schedule',
    subtitle: 'Build stage timetables, dates & venue slots',
    path: '/(admin)/schedule',
    sectionLabel: 'Schedules',
    category: 'stage',
    iconKey: 'calendar-days',
    accentColor: '#E85A28',
    softBg: '#FDEEE8',
    darkBg: 'rgba(232, 90, 40, 0.20)',
    quickLaunch: true,
    keywords: ['timetable', 'stages', 'venues', 'slots', 'time'],
  },
  {
    id: 'auto-schedule',
    label: 'Auto-Schedule & Conflicts',
    shortLabel: 'Auto-Schedule',
    subtitle: 'Detect clashes & generate conflict-free schedules',
    path: '/(admin)/schedule/conflicts',
    sectionLabel: 'Schedules',
    category: 'stage',
    iconKey: 'sparkles',
    accentColor: '#7C3AED',
    softBg: '#F3EEFF',
    darkBg: 'rgba(124, 58, 237, 0.20)',
    quickLaunch: false,
    keywords: ['conflicts', 'clash', 'automatic', 'optimizer'],
  },
  {
    id: 'stage-management',
    label: 'Stage Management',
    shortLabel: 'Stage',
    subtitle: 'Floor check-in, code-letter draws & live cues',
    path: '/stage-management',
    sectionLabel: 'Stage Management',
    category: 'stage',
    iconKey: 'panels-top-left',
    accentColor: '#D97706',
    softBg: '#FEF4DF',
    darkBg: 'rgba(245, 158, 11, 0.18)',
    quickLaunch: true,
    featureModule: 'stage_management',
    keywords: ['check-in', 'code letters', 'floor', 'venue', 'live stage'],
  },
  {
    id: 'judges',
    label: 'Judge Management',
    shortLabel: 'Judges',
    subtitle: 'Create judge panels, access tokens & approvals',
    path: '/(admin)/judges',
    sectionLabel: 'Judge Management',
    category: 'stage',
    iconKey: 'user-check',
    accentColor: '#2563EB',
    softBg: '#EBF2FF',
    darkBg: 'rgba(37, 99, 235, 0.20)',
    quickLaunch: true,
    featureModule: 'judge_portal',
    keywords: ['judging', 'adjudicators', 'tokens', 'approvals', 'marks'],
  },
  {
    id: 'judge-portal',
    label: 'Open Judge Portal',
    shortLabel: 'Judge Portal',
    subtitle: 'Launch the live scoring portal for judges',
    path: '/judge',
    sectionLabel: 'Judge Portal',
    category: 'stage',
    iconKey: 'scale',
    accentColor: '#4F46E5',
    softBg: '#EEF0FF',
    darkBg: 'rgba(99, 102, 241, 0.20)',
    quickLaunch: false,
    featureModule: 'judge_portal',
    keywords: ['score', 'evaluate', 'mark sheet', 'portal'],
  },
  {
    id: 'appeals',
    label: 'Appeals',
    shortLabel: 'Appeals',
    subtitle: 'Review team appeals & record jury decisions',
    path: '/(admin)/appeals',
    sectionLabel: 'Appeals',
    category: 'stage',
    iconKey: 'gavel',
    accentColor: '#DC2626',
    softBg: '#FEF2F2',
    darkBg: 'rgba(220, 38, 38, 0.18)',
    quickLaunch: true,
    keywords: ['disputes', 're-evaluation', 'jury', 'protest'],
  },
  {
    id: 'grace-marks',
    label: 'Grace Marks',
    shortLabel: 'Grace Marks',
    subtitle: 'Apply approved bonus & grace mark adjustments',
    path: '/(admin)/grace-marks',
    sectionLabel: 'Grace Marks',
    category: 'stage',
    iconKey: 'badge-plus',
    accentColor: '#059669',
    softBg: '#E8FAF3',
    darkBg: 'rgba(5, 150, 105, 0.18)',
    quickLaunch: false,
    keywords: ['bonus', 'marks', 'adjustments', 'scores'],
  },
  {
    id: 'communication',
    label: 'Communication Center',
    shortLabel: 'Broadcast',
    subtitle: 'Send announcements & push updates to teams',
    path: '/(admin)/communication',
    sectionLabel: 'Communication Center',
    category: 'stage',
    iconKey: 'megaphone',
    accentColor: '#0284C7',
    softBg: '#E6F5FD',
    darkBg: 'rgba(2, 132, 199, 0.18)',
    quickLaunch: false,
    requiresCommunicationFlag: true,
    keywords: ['notifications', 'messages', 'announcements', 'alerts'],
  },
  {
    id: 'unit-rankings',
    label: 'Unit Rankings',
    shortLabel: 'Leaderboard',
    subtitle: 'Overall team standings & championship table',
    path: '/(admin)/settings/leaderboard/unit-rankings',
    sectionLabel: 'Leaderboard Management',
    category: 'results',
    iconKey: 'bar-chart-3',
    accentColor: '#B57100',
    softBg: '#FEF4DF',
    darkBg: 'rgba(242, 167, 35, 0.18)',
    quickLaunch: true,
    keywords: ['standings', 'leaderboard', 'championship', 'points', 'team rank'],
  },
  {
    id: 'item-results',
    label: 'Item Results',
    shortLabel: 'Results',
    subtitle: 'Publish winners, grades & item-wise scores',
    path: '/(admin)/settings/leaderboard/item-results',
    sectionLabel: 'Leaderboard Management',
    category: 'results',
    iconKey: 'clipboard-list',
    accentColor: '#0C8B69',
    softBg: '#E4F6F0',
    darkBg: 'rgba(12, 139, 105, 0.18)',
    quickLaunch: true,
    keywords: ['winners', 'grades', 'positions', 'publish', 'results'],
  },
  {
    id: 'result-tally',
    label: 'Result Tally & Publish',
    shortLabel: 'Tally & Publish',
    subtitle: 'Check live team points as you add results & publish to the public',
    path: '/(admin)/settings/leaderboard/result-tally',
    sectionLabel: 'Leaderboard Management',
    category: 'results',
    iconKey: 'list-checks',
    accentColor: '#00854D',
    softBg: '#D1FAE5',
    darkBg: 'rgba(0, 133, 77, 0.18)',
    quickLaunch: true,
    keywords: ['tally', 'publish', 'points', 'team score', 'results', 'leaderboard', 'preview'],
  },
  {
    id: 'individual-rankings',
    label: 'Individual Rankings',
    shortLabel: 'Champions',
    subtitle: 'Track Kala Prathibha & top individual scorers',
    path: '/(admin)/settings/leaderboard/individual-rankings',
    sectionLabel: 'Leaderboard Management',
    category: 'results',
    iconKey: 'medal',
    accentColor: '#EA580C',
    softBg: '#FFF1E6',
    darkBg: 'rgba(234, 88, 12, 0.18)',
    quickLaunch: false,
    keywords: ['kalaprathibha', 'kalathilakam', 'individual champion', 'top students'],
  },
  {
    id: 'leaderboard-controls',
    label: 'Leaderboard Controls',
    shortLabel: 'Controls',
    subtitle: 'Control public visibility & live freeze switches',
    path: '/(admin)/settings/leaderboard/controls',
    sectionLabel: 'Leaderboard Management',
    category: 'results',
    iconKey: 'sliders-horizontal',
    accentColor: '#475569',
    softBg: '#F1F5F9',
    darkBg: 'rgba(100, 116, 139, 0.22)',
    quickLaunch: false,
    keywords: ['visibility', 'freeze', 'public leaderboard', 'settings'],
  },
  {
    id: 'poster-studio',
    label: 'Poster Studio',
    shortLabel: 'Posters',
    subtitle: 'Design & export winner announcement posters',
    path: '/(admin)/settings/leaderboard/poster-studio',
    sectionLabel: 'Leaderboard Management',
    category: 'results',
    iconKey: 'image',
    accentColor: '#C026D3',
    softBg: '#FCEBFF',
    darkBg: 'rgba(192, 38, 211, 0.18)',
    quickLaunch: true,
    featureModule: 'poster_studio',
    keywords: ['design', 'graphics', 'social media', 'winner poster', 'canva'],
  },
  {
    id: 'media-center',
    label: 'Media Center',
    shortLabel: 'Media',
    subtitle: 'Curate event photos, galleries & highlights',
    path: '/(admin)/settings/leaderboard/media-center',
    sectionLabel: 'Leaderboard Management',
    category: 'results',
    iconKey: 'images',
    accentColor: '#DB2777',
    softBg: '#FCEBF3',
    darkBg: 'rgba(219, 39, 119, 0.18)',
    quickLaunch: false,
    featureModule: 'media_center',
    keywords: ['photos', 'gallery', 'press', 'uploads'],
  },
  {
    id: 'certificates',
    label: 'QR Certificates',
    shortLabel: 'Certificates',
    subtitle: 'Generate verifiable QR award & merit certificates',
    path: '/(admin)/certificates',
    sectionLabel: 'Reports & printouts',
    category: 'print',
    iconKey: 'award',
    accentColor: '#0C8B69',
    softBg: '#E4F6F0',
    darkBg: 'rgba(12, 139, 105, 0.18)',
    quickLaunch: true,
    keywords: ['awards', 'merit', 'qr', 'print', 'pdf'],
  },
  {
    id: 'id-cards',
    label: 'ID Card Generator',
    shortLabel: 'ID Cards',
    subtitle: 'Print candidate, judge & volunteer passes',
    path: '/(admin)/id-cards',
    sectionLabel: 'Reports & printouts',
    category: 'print',
    iconKey: 'credit-card',
    accentColor: '#007AFF',
    softBg: '#E8F2FF',
    darkBg: 'rgba(0, 122, 255, 0.18)',
    quickLaunch: true,
    keywords: ['badges', 'passes', 'lanyards', 'print'],
  },
  {
    id: 'reports',
    label: 'Reports & Printouts',
    shortLabel: 'Reports',
    subtitle: 'Print call sheets, mark lists & summary sheets',
    path: '/(admin)/reports',
    sectionLabel: 'Reports & printouts',
    category: 'print',
    iconKey: 'printer',
    accentColor: '#334155',
    softBg: '#EFF3F8',
    darkBg: 'rgba(148, 163, 184, 0.18)',
    quickLaunch: false,
    keywords: ['print', 'pdf', 'call sheet', 'mark sheet', 'tabulation'],
  },
  {
    id: 'forms-exports',
    label: 'Sheets Export & Forms',
    shortLabel: 'Exports',
    subtitle: 'Export Excel/CSV datasets & printable A4 forms',
    path: '/(admin)/forms-exports',
    sectionLabel: 'Reports & printouts',
    category: 'print',
    iconKey: 'file-spreadsheet',
    accentColor: '#15803D',
    softBg: '#EAF8EE',
    darkBg: 'rgba(21, 128, 61, 0.18)',
    quickLaunch: false,
    keywords: ['excel', 'csv', 'sheets', 'forms', 'download'],
  },
  {
    id: 'team-leaders',
    label: 'Team Leader Management',
    shortLabel: 'Team Leaders',
    subtitle: 'Issue logins & permissions for unit coordinators',
    path: '/(admin)/team-leaders',
    sectionLabel: 'Portals',
    category: 'print',
    iconKey: 'user-round-cog',
    accentColor: '#0284C7',
    softBg: '#E6F5FD',
    darkBg: 'rgba(2, 132, 199, 0.18)',
    quickLaunch: false,
    featureModule: 'team_leader_management',
    keywords: ['portals', 'coordinators', 'credentials', 'unit login'],
  },
  {
    id: 'smart-announcer',
    label: 'Smart Announcer',
    shortLabel: 'Announcer',
    subtitle: 'Live stage announcer deck & result scripts',
    path: '/(admin)/smart-announcer',
    sectionLabel: 'Portals',
    category: 'print',
    iconKey: 'mic',
    accentColor: '#9333EA',
    softBg: '#F4EBFF',
    darkBg: 'rgba(147, 51, 234, 0.18)',
    quickLaunch: false,
    featureModule: 'smart_announcer',
    keywords: ['mic', 'announcements', 'queue', 'anchor'],
  },
  {
    id: 'festival-viewer',
    label: 'Festival Viewer',
    shortLabel: 'Public Site',
    subtitle: 'Configure public festival website & share links',
    path: '/(admin)/festival-viewer',
    sectionLabel: 'Portals',
    category: 'print',
    iconKey: 'eye',
    accentColor: '#0F766E',
    softBg: '#E6F7F5',
    darkBg: 'rgba(15, 118, 110, 0.18)',
    quickLaunch: false,
    keywords: ['website', 'domain', 'public page', 'viewer', 'links'],
  },
  {
    id: 'festival-calendar',
    label: 'Festival Calendar',
    shortLabel: 'Calendar',
    subtitle: 'Manage active editions, sub-fests & dates',
    path: '/(admin)/settings/calendar',
    sectionLabel: 'Festival Settings',
    category: 'settings',
    iconKey: 'calendar',
    accentColor: '#2563EB',
    softBg: '#EBF2FF',
    darkBg: 'rgba(37, 99, 235, 0.18)',
    quickLaunch: false,
    keywords: ['editions', 'sub-fests', 'dates', 'festival setup'],
  },
  {
    id: 'categories',
    label: 'Categories',
    shortLabel: 'Categories',
    subtitle: 'Configure divisions & General Categories A / B',
    path: '/(admin)/settings/categories',
    sectionLabel: 'Festival Settings',
    category: 'settings',
    iconKey: 'tag',
    accentColor: '#0D9488',
    softBg: '#E6F8F6',
    darkBg: 'rgba(13, 148, 136, 0.18)',
    quickLaunch: false,
    keywords: ['divisions', 'general category', 'sub-junior', 'junior', 'senior'],
  },
  {
    id: 'points-grading',
    label: 'Points & Grading',
    shortLabel: 'Points',
    subtitle: 'Set rank points, grade thresholds & caps',
    path: '/(admin)/settings/points',
    sectionLabel: 'Festival Settings',
    category: 'settings',
    iconKey: 'calculator',
    accentColor: '#B45309',
    softBg: '#FEF4E2',
    darkBg: 'rgba(180, 83, 9, 0.18)',
    quickLaunch: false,
    keywords: ['grades', 'matrix', 'points', 'rank'],
  },
  {
    id: 'scoring-rules',
    label: 'Scoring Rules',
    shortLabel: 'Scoring Rules',
    subtitle: 'Customize judge rubric weights & tie-breakers',
    path: '/(admin)/settings/scoring-rules',
    sectionLabel: 'Festival Settings',
    category: 'settings',
    iconKey: 'scale',
    accentColor: '#4338CA',
    softBg: '#ECEEFF',
    darkBg: 'rgba(67, 56, 202, 0.18)',
    quickLaunch: false,
    keywords: ['rubric', 'tie breaker', 'rules', 'judging'],
  },
  {
    id: 'appearance',
    label: 'Appearance',
    shortLabel: 'Theme',
    subtitle: 'Light/dark mode, brand colors & sidebar style',
    path: '/(admin)/settings/appearance',
    sectionLabel: 'Festival Settings',
    category: 'settings',
    iconKey: 'palette',
    accentColor: '#DB2777',
    softBg: '#FCEBF3',
    darkBg: 'rgba(219, 39, 119, 0.18)',
    quickLaunch: false,
    keywords: ['dark mode', 'light mode', 'colors', 'branding'],
  },
  {
    id: 'api-keys',
    label: 'AI Settings & API Keys',
    shortLabel: 'API Keys',
    subtitle: 'Manage workspace integrations & keys',
    path: '/(admin)/settings/api-keys',
    sectionLabel: 'Festival Settings',
    category: 'settings',
    iconKey: 'key-round',
    accentColor: '#475569',
    softBg: '#F1F5F9',
    darkBg: 'rgba(100, 116, 139, 0.20)',
    quickLaunch: false,
    keywords: ['integrations', 'keys', 'api', 'ai'],
  },
  {
    id: 'how-to',
    label: 'How To Guide',
    shortLabel: 'How To',
    subtitle: 'Bilingual English & Malayalam step-by-step manual',
    path: '/(admin)/how-to',
    sectionLabel: 'How To',
    category: 'settings',
    iconKey: 'book-open',
    accentColor: '#0284C7',
    softBg: '#E6F5FD',
    darkBg: 'rgba(2, 132, 199, 0.18)',
    quickLaunch: false,
    keywords: ['manual', 'help', 'tutorial', 'videos', 'guide'],
  },
];

export function getVisibleAdminMenuTools(options?: {
  modules?: Partial<Record<AdminFeatureModuleKey, boolean>>;
  communicationEnabled?: boolean;
}): AdminMenuTool[] {
  const modules = options?.modules ?? {};
  const communicationEnabled = options?.communicationEnabled ?? false;

  return ADMIN_MENU_TOOLS.filter((tool) => {
    if (tool.requiresCommunicationFlag && !communicationEnabled) {
      return false;
    }
    if (tool.featureModule && modules[tool.featureModule] === false) {
      return false;
    }
    return true;
  });
}

export function filterAdminMenuTools(
  tools: AdminMenuTool[],
  options?: {
    category?: CanvaHomeCategoryId;
    query?: string;
  },
): AdminMenuTool[] {
  const category = options?.category ?? 'all';
  const normalizedQuery = (options?.query ?? '').trim().toLowerCase();

  return tools.filter((tool) => {
    if (category !== 'all' && tool.category !== category) {
      return false;
    }
    if (!normalizedQuery) return true;
    const haystack = [
      tool.label,
      tool.shortLabel,
      tool.subtitle,
      tool.sectionLabel,
      ...tool.keywords,
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(normalizedQuery);
  });
}

export function getCanvaQuickLaunchTools(tools: AdminMenuTool[]): AdminMenuTool[] {
  return tools.filter((tool) => tool.quickLaunch);
}

export function groupAdminToolsByCategory(
  tools: AdminMenuTool[],
): { category: AdminToolCategoryId; label: string; tools: AdminMenuTool[] }[] {
  const order: { id: AdminToolCategoryId; label: string }[] = [
    { id: 'core', label: 'Festival Setup' },
    { id: 'stage', label: 'Stage & Judging' },
    { id: 'results', label: 'Results & Media' },
    { id: 'print', label: 'Print & Portals' },
    { id: 'settings', label: 'Settings & Rules' },
  ];

  return order
    .map((group) => ({
      category: group.id,
      label: group.label,
      tools: tools.filter((tool) => tool.category === group.id),
    }))
    .filter((group) => group.tools.length > 0);
}

/**
 * Resolves the desktop sidebar's initial expanded state from a saved preference
 * and viewport width. Defaults to expanded on standard desktop (>= 1180px) so
 * the expandable sidebar is immediately discoverable and readable.
 */
export function resolveInitialSidebarExpanded(
  savedValue: string | null | undefined,
  viewportWidth: number,
): boolean {
  if (savedValue === 'true') return true;
  if (savedValue === 'false') return false;
  return viewportWidth >= 1180;
}
