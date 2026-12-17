export type ManualLanguage = 'en' | 'ml';

export type ManualRole = 'all' | 'admin' | 'team';

export type ManualCategory = 'all' | 'setup' | 'operations' | 'judging' | 'outputs' | 'portals';

export interface BilingualText {
  en: string;
  ml: string;
}

export interface ManualStep {
  title: BilingualText;
  description: BilingualText;
}

export interface ManualFlowFrame {
  id: string;
  label: BilingualText;
  narration: BilingualText;
  hotspot: {
    xPct: number;
    yPct: number;
    tag: string;
  };
}

export interface ManualChapter {
  id: string;
  role: 'admin' | 'team';
  category: Exclude<ManualCategory, 'all'>;
  order: number;
  badge: BilingualText;
  title: BilingualText;
  summary: BilingualText;
  readMinutes: number;
  durationLabel: string;
  screenshotUrl: string;
  screenshotCaption: BilingualText;
  actionRoute?: string;
  actionLabel?: BilingualText;
  keywords: string[];
  steps: ManualStep[];
  flowFrames: ManualFlowFrame[];
  proTip: BilingualText;
}

export interface VideoTutorialItem {
  id: string;
  chapterId: string;
  role: 'admin' | 'team';
  duration: string;
  thumbnailUrl: string;
  title: BilingualText;
  description: BilingualText;
  topics: BilingualText[];
  videoUrl: string;
  isCustom?: boolean;
}

export const MANUAL_CATEGORIES: { id: ManualCategory; label: BilingualText }[] = [
  { id: 'all', label: { en: 'All Modules', ml: 'എല്ലാ വിഭാഗങ്ങളും' } },
  { id: 'setup', label: { en: 'Setup & Rules', ml: 'സജ്ജീകരണം' } },
  { id: 'operations', label: { en: 'Registration & Stage', ml: 'രജിസ്ട്രേഷനും സ്റ്റേജും' } },
  { id: 'judging', label: { en: 'Judging & Appeals', ml: 'ജഡ്ജിംഗും അപ്പീലും' } },
  { id: 'outputs', label: { en: 'Results & Docs', ml: 'റിസൾട്ടും രേഖകളും' } },
  { id: 'portals', label: { en: 'Public & Team Portals', ml: 'പബ്ലിക് & ടീം പോർട്ടൽ' } },
];

export const MANUAL_UI_COPY = {
  pageTitle: {
    en: 'How-To Guide & Interactive Walkthroughs',
    ml: 'ഉപയോഗ സഹായിയും ഇന്ററാക്ടീവ് വീഡിയോ ഗൈഡും',
  },
  pageSubtitle: {
    en: 'Complete visual manual with screen previews, animated user-flow walkthroughs, and video tutorials for every festival module.',
    ml: 'ഫെസ്റ്റിവലിലെ എല്ലാ സൗകര്യങ്ങളും എളുപ്പത്തിൽ പഠിക്കാനുള്ള സ്ക്രീൻഷോട്ടുകളും ആനിമേറ്റഡ് യൂസർ-ഫ്ലോ വീഡിയോകളും.',
  },
  searchPlaceholder: {
    en: 'Search categories, bulk import, judges, certificates, appeals, logout…',
    ml: 'കാറ്റഗറി, ബൾക്ക് ഇംപോർട്ട്, ജഡ്ജ്, സർട്ടിഫിക്കറ്റ്, അപ്പീൽ തിരയുക…',
  },
  guidesTab: {
    en: 'Visual Manual',
    ml: 'വിഷ്വൽ മാനുവൽ',
  },
  videosTab: {
    en: 'User-Flow Videos',
    ml: 'വീഡിയോ ട്യൂട്ടോറിയലുകൾ',
  },
  allRoles: {
    en: 'All Roles',
    ml: 'എല്ലാവർക്കും',
  },
  adminRole: {
    en: 'Festival Admin',
    ml: 'അഡ്മിൻ',
  },
  teamRole: {
    en: 'Team Leader',
    ml: 'ടീം ലീഡർ',
  },
  proTipLabel: {
    en: 'Quick Tip',
    ml: 'പ്രധാന സൂചന',
  },
  stepsHeading: {
    en: 'Step-by-Step Instructions',
    ml: 'ഘട്ടം ഘട്ടമായുള്ള നിർദ്ദേശങ്ങൾ',
  },
  watchTutorial: {
    en: 'Watch Video',
    ml: 'വീഡിയോ കാണുക',
  },
  openInteractiveWalkthrough: {
    en: 'Play Interactive Flow',
    ml: 'ഇന്ററാക്ടീവ് ഫ്ലോ കാണുക',
  },
  addCustomVideo: {
    en: 'Add Video Link',
    ml: 'വീഡിയോ ചേർക്കുക',
  },
  noResultsTitle: {
    en: 'No matching guide found',
    ml: 'അനുയോജ്യമായ ഗൈഡ് കണ്ടെത്തിയില്ല',
  },
  noResultsBody: {
    en: 'Try searching for Categories, Bulk Import, Schedule, Judging, Certificates, Appeals, or Team Portal.',
    ml: 'കാറ്റഗറി, ബൾക്ക് ഇംപോർട്ട്, ഷെഡ്യൂൾ, ജഡ്ജിംഗ്, സർട്ടിഫിക്കറ്റ് അല്ലെങ്കിൽ ടീം പോർട്ടൽ എന്ന് തിരയുക.',
  },
  startTourButton: {
    en: 'Live Screen Tour',
    ml: 'സ്ക്രീൻ ടൂർ',
  },
  progressLabel: {
    en: 'Setup Mastery',
    ml: 'പഠന പുരോഗതി',
  },
  markComplete: {
    en: 'Mark Completed',
    ml: 'പൂർത്തിയായി',
  },
  completedBadge: {
    en: 'Completed',
    ml: 'പൂർത്തിയായി',
  },
} as const;

export const USER_MANUAL_CHAPTERS: ManualChapter[] = [
  {
    id: 'getting-started',
    role: 'admin',
    category: 'setup',
    order: 1,
    badge: { en: 'Start Here', ml: 'തുടക്കം' },
    title: {
      en: 'Workspace, Simple/Advanced Dashboard & Multi-Fest Calendar',
      ml: 'വർക്ക്സ്പേസ്, ഡാഷ്ബോർഡ് & മൾട്ടി-ഫെസ്റ്റ് കലണ്ടർ',
    },
    summary: {
      en: 'Configure your festival calendar, manage sub-fests, switch dashboard metrics, and safely sign out from any device.',
      ml: 'ഫെസ്റ്റിവൽ കലണ്ടർ സജീവമാക്കാനും സബ്-ഫെസ്റ്റുകളും ഡാഷ്ബോർഡും നിയന്ത്രിക്കാനും ലോഗൗട്ട് ചെയ്യാനും.',
    },
    readMinutes: 2,
    durationLabel: '01:45',
    screenshotUrl: '/images/howto/workspace-categories.jpg',
    screenshotCaption: {
      en: 'Admin Workspace with Festival Calendar, Live Metrics, and Categories Setup',
      ml: 'അഡ്മിൻ വർക്ക്സ്പേസ്: ഫെസ്റ്റിവൽ കലണ്ടറും പ്രധാന ക്രമീകരണങ്ങളും',
    },
    actionRoute: '/(admin)/settings/calendar',
    actionLabel: { en: 'Open Festival Calendar', ml: 'ഫെസ്റ്റിവൽ കലണ്ടർ തുറക്കുക' },
    keywords: [
      'setup', 'start', 'calendar', 'dashboard', 'multi-fest', 'sub-fest', 'logout', 'sign out',
      'തുടക്കം', 'കലണ്ടർ', 'ഡാഷ്ബോർഡ്', 'ലോഗൗട്ട്',
    ],
    steps: [
      {
        title: { en: '1. Activate your Festival or Sub-Fest', ml: '1. ഫെസ്റ്റിവൽ / സബ്-ഫെസ്റ്റ് സജീവമാക്കുക' },
        description: {
          en: 'Open Festival Settings → Festival Calendar to set your active festival title, dates, venue city, and multi-fest calendar editions.',
          ml: 'Festival Settings → Festival Calendar തുറന്ന് ഫെസ്റ്റിവലിന്റെ പേര്, തീയതി, സബ്-ഫെസ്റ്റ് വിവരങ്ങൾ എന്നിവ സജീവമാക്കുക.',
        },
      },
      {
        title: { en: '2. Track Live Readiness on Dashboard', ml: '2. ഡാഷ്ബോർഡിൽ തത്സമയ സ്ഥിതി കാണുക' },
        description: {
          en: 'Your Dashboard displays total participants, active items, scheduled stages, pending judge approvals, and quick shortcuts across phone, tablet, and desktop.',
          ml: 'ഡാഷ്ബോർഡിൽ ആകെ മത്സരാർത്ഥികൾ, ഇനങ്ങൾ, ഷെഡ്യൂളുകൾ, അപ്രൂവലുകൾ എന്നിവ എല്ലാ സ്ക്രീനിലും വ്യക്തമായി കാണാം.',
        },
      },
      {
        title: { en: '3. Create Teams / Units & Sign Out Safely', ml: '3. ടീമുകൾ ചേർക്കലും സുരക്ഷിത ലോഗൗട്ടും' },
        description: {
          en: 'Add competing schools, colleges, or houses under Teams. When finished on a shared computer, click Logout in the Dashboard header or Sign out in the sidebar menu.',
          ml: 'Teams മെനുവിൽ മത്സരിക്കുന്ന യൂണിറ്റുകൾ ചേർക്കുക. ജോലി കഴിഞ്ഞാൽ ഡാഷ്ബോർഡിലെയോ സൈഡ്ബാറിലെയോ Logout ബട്ടൺ ഉപയോഗിച്ച് സുരക്ഷിതമായി പുറത്തുകടക്കുക.',
        },
      },
    ],
    flowFrames: [
      {
        id: 'gs-1',
        label: { en: 'Open Navigation Sidebar', ml: 'സൈഡ്ബാർ മെനു തുറക്കുക' },
        narration: {
          en: 'Use the left navigation rail on desktop or the bottom More drawer on mobile to reach every festival module.',
          ml: 'ഡെസ്ക്ടോപ്പിൽ ഇടത് സൈഡ്ബാറും മൊബൈലിൽ താഴെയുള്ള More മെനുവും വഴി എല്ലാ വിഭാഗങ്ങളിലേക്കും പോകാം.',
        },
        hotspot: { xPct: 14, yPct: 32, tag: '01' },
      },
      {
        id: 'gs-2',
        label: { en: 'Verify Active Festival & Calendar', ml: 'ആക്ടീവ് ഫെസ്റ്റിവൽ പരിശോധിക്കുക' },
        narration: {
          en: 'Check the active festival badge and dates at the top header before importing data or opening team registrations.',
          ml: 'രജിസ്ട്രേഷൻ തുടങ്ങുന്നതിന് മുമ്പ് മുകളിലുള്ള ആക്ടീവ് ഫെസ്റ്റിവലും തീയതിയും ശരിയാണെന്ന് ഉറപ്പാക്കുക.',
        },
        hotspot: { xPct: 45, yPct: 16, tag: '02' },
      },
      {
        id: 'gs-3',
        label: { en: 'Configure Core Settings', ml: 'പ്രധാന സെറ്റിംഗ്സ് സജ്ജീകരിക്കുക' },
        narration: {
          en: 'Complete Categories, Items, and Points rules in order so every downstream form inherits clean defaults.',
          ml: 'കാറ്റഗറികൾ, ഇനങ്ങൾ, പോയിന്റ് നിയമങ്ങൾ എന്നിവ ക്രമത്തിൽ സജ്ജീകരിക്കുക.',
        },
        hotspot: { xPct: 62, yPct: 52, tag: '03' },
      },
      {
        id: 'gs-4',
        label: { en: 'Quick Logout & Session Safety', ml: 'സുരക്ഷിത ലോഗൗട്ട്' },
        narration: {
          en: 'Sign out cleanly from the header or sidebar footer whenever handing over a registration desk laptop.',
          ml: 'ഷെയർഡ് കമ്പ്യൂട്ടർ ഉപയോഗിക്കുമ്പോൾ മുകളിലെ Logout ബട്ടൺ വഴി സുരക്ഷിതമായി സൈൻ ഔട്ട് ചെയ്യുക.',
        },
        hotspot: { xPct: 86, yPct: 16, tag: '04' },
      },
    ],
    proTip: {
      en: 'Use the Live Screen Tour button at the top of this page to highlight interactive controls directly on your admin screens.',
      ml: 'മുകളിലുള്ള സ്ക്രീൻ ടൂർ ബട്ടൺ അമർത്തിയാൽ ഏത് പേജിലെയും ഓരോ ഓപ്ഷനും നേരിട്ട് പരിചയപ്പെടാം.',
    },
  },
  {
    id: 'categories',
    role: 'admin',
    category: 'setup',
    order: 2,
    badge: { en: 'Essential', ml: 'അത്യാവശ്യം' },
    title: {
      en: 'Add Categories & Toggle General Category (GN)',
      ml: 'കാറ്റഗറികൾ ചേർക്കലും ജനറൽ കാറ്റഗറി (GN) ON/OFF ചെയ്യലും',
    },
    summary: {
      en: 'Create LP, UP, HS, HSS, Junior, Senior, or custom divisions with 1-click starter packs and instant General Category control.',
      ml: 'LP, UP, HS, HSS, ജൂനിയർ, സീനിയർ കാറ്റഗറികൾ ഒറ്റ ക്ലിക്കിൽ ചേർക്കാനും ജനറൽ കാറ്റഗറി (GN) നിയന്ത്രിക്കാനും.',
    },
    readMinutes: 2,
    durationLabel: '02:10',
    screenshotUrl: '/images/howto/workspace-categories.jpg',
    screenshotCaption: {
      en: 'Categories Settings with General Category ON/OFF switch and Quick Starter Packs',
      ml: 'കാറ്റഗറി സെറ്റിംഗ്സും ജനറൽ കാറ്റഗറി സ്വിച്ചും',
    },
    actionRoute: '/(admin)/settings/categories',
    actionLabel: { en: 'Open Categories Settings', ml: 'കാറ്റഗറി സെറ്റിംഗ്സ് തുറക്കുക' },
    keywords: [
      'category', 'categories', 'general', 'gn', 'general category a', 'general category b', 'multiple general', 'lp', 'up', 'hs', 'hss', 'junior', 'senior', 'starter pack',
      'കാറ്റഗറി', 'ജനറൽ', 'ജനറൽ കാറ്റഗറി A', 'ജനറൽ കാറ്റഗറി B',
    ],
    steps: [
      {
        title: { en: '1. Open Festival Settings → Categories', ml: '1. Festival Settings → Categories തുറക്കുക' },
        description: {
          en: 'Navigate to Festival Settings → Categories. First add your standard student divisions (such as LP, UP, HS, HSS, Junior, Senior) using Quick Starter Packs or custom entries.',
          ml: 'സൈഡ്ബാറിലെ Festival Settings → Categories തുറക്കുക. ആദ്യം വിദ്യാർത്ഥികളുടെ സാധാരണ ഡിവിഷനുകൾ (ഉദാ. LP, UP, HS, HSS, Junior, Senior) Quick Starter Pack വഴിയോ നേരിട്ടോ ചേർക്കുക.',
        },
      },
      {
        title: { en: '2. Turn General Category (GN) ON or Add Multiple General Categories', ml: '2. ജനറൽ കാറ്റഗറി (GN) ON ആക്കുകയോ ഒന്നിലധികം ജനറൽ കാറ്റഗറികൾ ചേർക്കുകയോ ചെയ്യുക' },
        description: {
          en: 'Flip the General Category toggle ON. Use the classic GN (all divisions) or tap "+ Add General Category (A, B…)" to create combined groups such as General Category A (HS + HSS) and General Category B (Junior + Senior).',
          ml: 'General Category സ്വിച്ച് ON ആക്കുക. എല്ലാവർക്കും കൂടിയുള്ള GN കൂടാതെ "+ Add General Category (A, B…)" ഉപയോഗിച്ച് General Category A (HS + HSS), General Category B (Junior + Senior) എന്നിങ്ങനെ ഒന്നിലധികം ജനറൽ കാറ്റഗറികൾ നിർമ്മിക്കാം.',
        },
      },
      {
        title: { en: '3. Pick Which Divisions Each General Category Combines', ml: '3. ഓരോ ജനറൽ കാറ്റഗറിയിലും ഉൾപ്പെടേണ്ട ഡിവിഷനുകൾ തിരഞ്ഞെടുക്കുക' },
        description: {
          en: 'When creating or editing a General Category, pick "Selected Divisions" and tick the checkboxes (for example HS + HSS, or Junior + Senior) or use a 1-click Combined Preset.',
          ml: 'പുതിയ General Category ചേർക്കുമ്പോൾ "Selected Divisions" തിരഞ്ഞെടുത്ത് ഉൾപ്പെടേണ്ട ഡിവിഷനുകൾ (HS + HSS അല്ലെങ്കിൽ Junior + Senior) ടിക് ചെയ്യുക, അല്ലെങ്കിൽ 1-ക്ലിക്ക് പ്രീസെറ്റ് ഉപയോഗിക്കുക.',
        },
      },
      {
        title: { en: '4. Assign Items & Manage Divisions', ml: '4. ഇനങ്ങൾക്ക് കാറ്റഗറി നൽകലും നിയന്ത്രണവും' },
        description: {
          en: 'Assign items in Item Activation Settings to General Category A or B — only students from the chosen divisions will be eligible. Edit, archive, or delete categories anytime.',
          ml: 'Item Activation Settings-ൽ മത്സര ഇനങ്ങൾക്ക് General Category A / B തിരഞ്ഞെടുത്താൽ, അതിൽ ഉൾപ്പെട്ട ഡിവിഷനുകളിലെ വിദ്യാർത്ഥികൾക്ക് മാത്രമേ പങ്കെടുക്കാൻ സാധിക്കൂ.',
        },
      },
    ],
    flowFrames: [
      {
        id: 'cat-1',
        label: { en: 'Toggle General Categories ON', ml: 'ജനറൽ കാറ്റഗറി ON/OFF ചെയ്യുക' },
        narration: {
          en: 'Flip the top General Category switch ON to enable open GN events and custom General Categories (A, B…).',
          ml: 'മുകളിലുള്ള General Category സ്വിച്ച് ON ആക്കിയാൽ GN-യും ഒന്നിലധികം ജനറൽ കാറ്റഗറികളും സജീവമാകും.',
        },
        hotspot: { xPct: 76, yPct: 24, tag: '01' },
      },
      {
        id: 'cat-2',
        label: { en: 'One-Click Divisions & Combined General Presets', ml: 'സ്റ്റാർട്ടർ പാക്കും ജനറൽ പ്രീസെറ്റുകളും' },
        narration: {
          en: 'Add standard divisions (LP/UP/HS/HSS or Junior/Senior), then tap presets like General Category A (HS + HSS) or B (Junior + Senior).',
          ml: 'LP/UP/HS/HSS ചേർത്ത ശേഷം General Category A (HS + HSS), General Category B (Junior + Senior) പ്രീസെറ്റുകൾ ഒറ്റ ക്ലിക്കിൽ ചേർക്കാം.',
        },
        hotspot: { xPct: 38, yPct: 44, tag: '02' },
      },
      {
        id: 'cat-3',
        label: { en: 'Choose Combined Divisions', ml: 'ഉൾപ്പെടേണ്ട ഡിവിഷനുകൾ ടിക് ചെയ്യുക' },
        narration: {
          en: 'Switch Category Type to General Category, enter a name & code (e.g. gen_a), and check the exact divisions to combine.',
          ml: 'Category Type "General Category" ആക്കി, പേരും കോഡും (ഉദാ. gen_a) നൽകി, ഉൾപ്പെടുത്തേണ്ട ഡിവിഷനുകൾ ടിക് ചെയ്ത് സേവ് ചെയ്യുക.',
        },
        hotspot: { xPct: 78, yPct: 58, tag: '03' },
      },
      {
        id: 'cat-4',
        label: { en: 'Manage Active Divisions', ml: 'കാറ്റഗറികൾ നിയന്ത്രിക്കുക' },
        narration: {
          en: 'Inspect each General Category badge and combined divisions summary, or edit, archive, and delete categories cleanly.',
          ml: 'ഓരോ കാറ്റഗറിയും ഏതൊക്കെ ഡിവിഷനുകൾ ഉൾക്കൊള്ളുന്നു എന്ന് ലിസ്റ്റിൽ കാണാനും എഡിറ്റ്/ആർക്കൈവ്/ഡിലീറ്റ് ചെയ്യാനും സാധിക്കും.',
        },
        hotspot: { xPct: 54, yPct: 78, tag: '04' },
      },
    ],
    proTip: {
      en: 'Keep student division codes short (lp, up, hs, hss, junior, senior) and use gen_a / gen_b for combined General Categories so eligibility and bulk imports stay crystal clear.',
      ml: 'വിദ്യാർത്ഥികളുടെ ഡിവിഷനുകൾക്ക് ചെറിയ കോഡുകൾ (lp, up, hs, hss, junior, senior) നൽകി, General Category A/B-ക്ക് gen_a, gen_b എന്നിവ ഉപയോഗിക്കുക.',
    },
  },
  {
    id: 'items-points',
    role: 'admin',
    category: 'setup',
    order: 3,
    badge: { en: 'Rules & Forms', ml: 'നിയമങ്ങളും ഫോമുകളും' },
    title: {
      en: 'Programme Activation, Points Grading & Ready-to-Go Forms',
      ml: 'മത്സര ഇനങ്ങൾ, പോയിന്റ് നിയമങ്ങൾ & റെഡിമെയ്ഡ് ഫോമുകൾ',
    },
    summary: {
      en: 'Activate competition items, set individual/group grade & rank points (A+, A, B, 1st/2nd/3rd), and print registration forms.',
      ml: 'മത്സര ഇനങ്ങൾ സജീവമാക്കാനും ഗ്രേഡ്/റാങ്ക് പോയിന്റുകളും പ്രിന്റബിൾ രജിസ്ട്രേഷൻ ഫോമുകളും തയ്യാറാക്കാനും.',
    },
    readMinutes: 3,
    durationLabel: '02:05',
    screenshotUrl: '/images/howto/workspace-categories.jpg',
    screenshotCaption: {
      en: 'Item Activation, Grade/Rank Points Matrix, and Festival Registration Forms',
      ml: 'ഇനങ്ങളുടെ ക്രമീകരണവും പോയിന്റ് ടേബിളും',
    },
    actionRoute: '/(admin)/settings/items',
    actionLabel: { en: 'Open Item Activation', ml: 'ഐറ്റം ആക്ടിവേഷൻ തുറക്കുക' },
    keywords: [
      'items', 'programmes', 'programs', 'points', 'grading', 'forms', 'a+', 'rank', 'skill',
      'ഇനങ്ങൾ', 'പോയിന്റ്', 'ഫോം',
    ],
    steps: [
      {
        title: { en: '1. Activate or Add Competition Items', ml: '1. മത്സര ഇനങ്ങൾ സജീവമാക്കുക' },
        description: {
          en: 'Open Festival Settings → Item Activation to turn on handbook competitions (Stage / Off-Stage, Individual / Group) or create custom items.',
          ml: 'Festival Settings → Item Activation വഴി സ്റ്റേജ്/ഓഫ്-സ്റ്റേജ്, വ്യക്തിഗത/ഗ്രൂപ്പ് ഇനങ്ങൾ തിരഞ്ഞെടുക്കുകയോ പുതിയവ ചേർക്കുകയോ ചെയ്യുക.',
        },
      },
      {
        title: { en: '2. Configure Points & Grading Rules', ml: '2. പോയിന്റുകളും ഗ്രേഡുകളും നിശ്ചയിക്കുക' },
        description: {
          en: 'Open Festival Settings → Points & Grading to configure 1st/2nd/3rd rank points, A+/A/B/C grade thresholds, and Kalaprathibha/Kalathilakam rules.',
          ml: 'Points & Grading പേജിൽ 1, 2, 3 സ്ഥാനങ്ങൾക്കും A+, A, B ഗ്രേഡുകൾക്കുമുള്ള പോയിന്റുകൾ സേവ് ചെയ്യുക.',
        },
      },
      {
        title: { en: '3. Download Ready-to-Go Festival Forms', ml: '3. റെഡിമെയ്ഡ് രജിസ്ട്രേഷൻ ഫോമുകൾ പ്രിന്റ് ചെയ്യുക' },
        description: {
          en: 'Open Festival Forms to print clean registration sheets, topic slips, substitution requests, and stage call sheets pre-filled with your festival branding.',
          ml: 'Festival Forms തുറന്ന് നിങ്ങളുടെ ഫെസ്റ്റിവൽ ലോഗോയോട് കൂടിയ രജിസ്ട്രേഷൻ ഫോമുകളും കോൾ ഷീറ്റുകളും പ്രിന്റ് ചെയ്യാം.',
        },
      },
    ],
    flowFrames: [
      {
        id: 'ip-1',
        label: { en: 'Filter Stage & Off-Stage Items', ml: 'സ്റ്റേജ് & ഓഫ്-സ്റ്റേജ് ഇനങ്ങൾ' },
        narration: {
          en: 'Toggle handbook competitions on or off per category, or click Add Item for custom events.',
          ml: 'ഓരോ കാറ്റഗറിക്കും ആവശ്യമുള്ള ഇനങ്ങൾ ON ആക്കുകയോ പുതിയ ഇനം ചേർക്കുകയോ ചെയ്യുക.',
        },
        hotspot: { xPct: 32, yPct: 36, tag: '01' },
      },
      {
        id: 'ip-2',
        label: { en: 'Configure Individual vs Group Points', ml: 'വ്യക്തിഗത / ഗ്രൂപ്പ് പോയിന്റുകൾ' },
        narration: {
          en: 'Set separate point tables for Individual and Group competitions so overall team totals calculate automatically.',
          ml: 'വ്യക്തിഗത ഇനങ്ങൾക്കും ഗ്രൂപ്പ് ഇനങ്ങൾക്കും പ്രത്യേകം പോയിന്റുകൾ നിശ്ചയിക്കാം.',
        },
        hotspot: { xPct: 65, yPct: 48, tag: '02' },
      },
      {
        id: 'ip-3',
        label: { en: 'Set Participation Limits per Candidate', ml: 'മത്സരാർത്ഥിയുടെ ഇന പരിധി' },
        narration: {
          en: 'Limit max stage and off-stage entries per student so Team Leaders cannot accidentally over-register.',
          ml: 'ഒരു വിദ്യാർത്ഥിക്ക് പങ്കെടുക്കാവുന്ന പരമാവധി ഇനങ്ങൾ നിശ്ചയിച്ചാൽ അമിത രജിസ്ട്രേഷൻ തടയാം.',
        },
        hotspot: { xPct: 48, yPct: 68, tag: '03' },
      },
      {
        id: 'ip-4',
        label: { en: 'Print Ready-to-Go Forms', ml: 'ഫോമുകൾ പ്രിന്റ് ചെയ്യുക' },
        narration: {
          en: 'Generate printable forms for offline desks and team coordinators directly from Festival Forms.',
          ml: 'ഓഫ്‌ലൈൻ രജിസ്ട്രേഷൻ ഡെസ്കുകൾക്കായി റെഡിമെയ്ഡ് ഫോമുകൾ ഒറ്റ ക്ലിക്കിൽ പ്രിന്റ് ചെയ്യാം.',
        },
        hotspot: { xPct: 82, yPct: 26, tag: '04' },
      },
    ],
    proTip: {
      en: 'Save your Points & Grading table before approving any judge marks so unit totals and individual champions update instantly.',
      ml: 'മാർക്കുകൾ അപ്രൂവ് ചെയ്യുന്നതിന് മുമ്പ് Points & Grading സേവ് ചെയ്യുന്നത് കൃത്യമായ പോയിന്റ് കണക്കാക്കലിന് സഹായിക്കും.',
    },
  },
  {
    id: 'candidates-registration',
    role: 'admin',
    category: 'operations',
    order: 4,
    badge: { en: 'Candidates', ml: 'മത്സരാർത്ഥികൾ' },
    title: {
      en: 'Candidates, Chest Numbers, Topic Registration & Substitutions',
      ml: 'മത്സരാർത്ഥികൾ, ചെസ്റ്റ് നമ്പർ, ടോപ്പിക് രജിസ്ട്രേഷൻ & സബ്സ്റ്റിറ്റ്യൂഷൻ',
    },
    summary: {
      en: 'Manage participant profiles, auto-generate sequential chest numbers, collect essay/speech topics, and approve candidate substitutions.',
      ml: 'മത്സരാർത്ഥികളെ ചേർക്കാനും ചെസ്റ്റ് നമ്പർ നൽകാനും പ്രസംഗം/രചന വിഷയങ്ങളും സബ്സ്റ്റിറ്റ്യൂഷനുകളും നിയന്ത്രിക്കാനും.',
    },
    readMinutes: 3,
    durationLabel: '02:25',
    screenshotUrl: '/images/howto/bulk-import.jpg',
    screenshotCaption: {
      en: 'Candidate Directory, Auto Chest Number Generator, Topics & Substitutions',
      ml: 'മത്സരാർത്ഥികളുടെ ലിസ്റ്റും ചെസ്റ്റ് നമ്പർ ജനറേറ്ററും',
    },
    actionRoute: '/(admin)/participants',
    actionLabel: { en: 'Open Participants', ml: 'മത്സരാർത്ഥികൾ തുറക്കുക' },
    keywords: [
      'candidate', 'participants', 'chest number', 'topic', 'substitution', 'registration', 'delete',
      'മത്സരാർത്ഥി', 'ചെസ്റ്റ് നമ്പർ', 'ടോപ്പിക്', 'സബ്സ്റ്റിറ്റ്യൂഷൻ',
    ],
    steps: [
      {
        title: { en: '1. Register Candidates & Assign Programmes', ml: '1. മത്സരാർത്ഥികളെ രജിസ്റ്റർ ചെയ്യുക' },
        description: {
          en: 'Open Participants to add students individually under their Team and Category, or assign them to multiple Individual and Group competitions.',
          ml: 'Participants തുറന്ന് ഓരോ വിദ്യാർത്ഥിയെയും ശരിയായ ടീമിലും കാറ്റഗറിയിലും ചേർത്ത് മത്സര ഇനങ്ങൾ നൽകുക.',
        },
      },
      {
        title: { en: '2. Auto-Generate Chest Numbers', ml: '2. ചെസ്റ്റ് നമ്പർ ഓട്ടോ-ജനറേറ്റ് ചെയ്യുക' },
        description: {
          en: 'Open Participants → Chest Numbers to assign clean category-wise prefixes (e.g., LP101, HS201) and print chest cards in one click.',
          ml: 'Participants → Chest Numbers വഴി കാറ്റഗറി തിരിച്ചുള്ള ചെസ്റ്റ് നമ്പറുകൾ ഒറ്റ ക്ലിക്കിൽ നൽകി പ്രിന്റ് ചെയ്യാം.',
        },
      },
      {
        title: { en: '3. Manage Topics & Candidate Substitutions', ml: '3. ടോപ്പിക്കുകളും സബ്സ്റ്റിറ്റ്യൂഷനുകളും നിയന്ത്രിക്കുക' },
        description: {
          en: 'Use Topic Registration to record song/speech/essay titles, and Substitutions to swap an absent student cleanly with full audit history.',
          ml: 'ഗാനം/പ്രസംഗം തുടങ്ങിയവയുടെ വിഷയങ്ങൾ Topic Registration-ലും ഒഴിവാക്കപ്പെട്ടവരുടെ പകരം മാറ്റൽ Substitutions-ലും രേഖപ്പെടുത്താം.',
        },
      },
    ],
    flowFrames: [
      {
        id: 'cr-1',
        label: { en: 'Filter by Team & Category', ml: 'ടീം & കാറ്റഗറി ഫിൽട്ടർ' },
        narration: {
          en: 'Quickly slice participants by school/unit, category division, or chest number status.',
          ml: 'ടീം, കാറ്റഗറി അല്ലെങ്കിൽ ചെസ്റ്റ് നമ്പർ അനുസരിച്ച് മത്സരാർത്ഥികളെ വേഗത്തിൽ തിരയാം.',
        },
        hotspot: { xPct: 28, yPct: 24, tag: '01' },
      },
      {
        id: 'cr-2',
        label: { en: 'Generate Sequential Chest Numbers', ml: 'ചെസ്റ്റ് നമ്പർ നിർമ്മിക്കുക' },
        narration: {
          en: 'Assign sequential numbers across every category without duplicates and print tear-off chest cards.',
          ml: 'ആവർത്തനമില്ലാതെ എല്ലാ കാറ്റഗറിക്കും ക്രമത്തിൽ ചെസ്റ്റ് നമ്പർ നൽകി കാർഡുകൾ പ്രിന്റ് ചെയ്യുക.',
        },
        hotspot: { xPct: 74, yPct: 30, tag: '02' },
      },
      {
        id: 'cr-3',
        label: { en: 'Record Performance Topics', ml: 'വിഷയങ്ങൾ രേഖപ്പെടുത്തുക' },
        narration: {
          en: 'Capture song titles, speech topics, or script names so announcers and judges see accurate details on stage.',
          ml: 'പ്രസംഗം, ഗാനം എന്നിവയുടെ വിഷയങ്ങൾ മുൻകൂട്ടി രേഖപ്പെടുത്തിയാൽ അനൗൺസർക്ക് വേദിയിൽ എളുപ്പമാകും.',
        },
        hotspot: { xPct: 48, yPct: 58, tag: '03' },
      },
      {
        id: 'cr-4',
        label: { en: 'Approve Last-Minute Substitutions', ml: 'സബ്സ്റ്റിറ്റ്യൂഷൻ അംഗീകരിക്കുക' },
        narration: {
          en: 'Replace an unavailable student before check-in while automatically keeping chest numbers and team caps valid.',
          ml: 'അസൗകര്യമുള്ള മത്സരാർത്ഥിക്ക് പകരം പുതിയ ആളെ സുരക്ഷിതമായി മാറ്റാൻ Substitutions ഉപയോഗിക്കുക.',
        },
        hotspot: { xPct: 78, yPct: 74, tag: '04' },
      },
    ],
    proTip: {
      en: 'Wait until registration closes before running final Chest Number Generation so numbering stays tightly sequential with zero gaps.',
      ml: 'രജിസ്ട്രേഷൻ പൂർത്തിയായ ശേഷം ചെസ്റ്റ് നമ്പർ ജനറേറ്റ് ചെയ്താൽ നമ്പറുകൾക്കിടയിൽ ഒഴിവുകൾ വരാതെ ക്രമത്തിലിരിക്കും.',
    },
  },
  {
    id: 'bulk-import',
    role: 'admin',
    category: 'operations',
    order: 5,
    badge: { en: 'Time Saver', ml: 'സമയം ലാഭിക്കാം' },
    title: {
      en: 'Bulk Import via Excel (.xlsx), CSV & Google Sheets',
      ml: 'Excel (.xlsx), CSV, Google Sheets ബൾക്ക് ഇംപോർട്ട്',
    },
    summary: {
      en: 'Import hundreds of Participants, Items, Venues, or Schedules in seconds with live row validation and error previews.',
      ml: 'നൂറുകണക്കിന് മത്സരാർത്ഥികൾ, ഇനങ്ങൾ, വേദികൾ, ഷെഡ്യൂളുകൾ എന്നിവ നിമിഷങ്ങൾക്കകം അപ്‌ലോഡ് ചെയ്യാം.',
    },
    readMinutes: 3,
    durationLabel: '02:40',
    screenshotUrl: '/images/howto/bulk-import.jpg',
    screenshotCaption: {
      en: 'Bulk Import Center showing Upload Dropzone, Live Column Mapping & Validation Preview',
      ml: 'ബൾക്ക് ഇംപോർട്ട് സെന്റർ: ഫയൽ അപ്‌ലോഡും പ്രിവ്യൂ പരിശോധനയും',
    },
    actionRoute: '/(admin)/bulk-import',
    actionLabel: { en: 'Open Bulk Import Center', ml: 'ബൾക്ക് ഇംപോർട്ട് തുറക്കുക' },
    keywords: [
      'import', 'bulk', 'csv', 'excel', 'xlsx', 'google sheet', 'template', 'upload',
      'ബൾക്ക്', 'ഇംപോർട്ട്', 'എക്സൽ',
    ],
    steps: [
      {
        title: { en: '1. Select Dataset & Download Template', ml: '1. വിഭാഗം തിരഞ്ഞെടുത്ത് ടെംപ്ലേറ്റ് ഡൗൺലോഡ് ചെയ്യുക' },
        description: {
          en: 'Open Bulk Import, pick Participants, Items, Venues, or Schedules, and download the pre-formatted Excel (.xlsx) or CSV template.',
          ml: 'Bulk Import തുറന്ന് Participants, Items, Venues, അല്ലെങ്കിൽ Schedules തിരഞ്ഞെടുത്ത് .xlsx / .csv ടെംപ്ലേറ്റ് ഡൗൺലോഡ് ചെയ്യുക.',
        },
      },
      {
        title: { en: '2. Upload Your File or Paste a Shared Google Sheet Link', ml: '2. ഫയൽ അപ്‌ലോഡ് അല്ലെങ്കിൽ Google Sheet ലിങ്ക്' },
        description: {
          en: 'Click "Choose Excel / CSV File" directly from your computer or phone — or paste any public Google Sheet URL ("Anyone with the link can view").',
          ml: '"Choose Excel / CSV File" ക്ലിക്ക് ചെയ്ത് ഫയൽ തിരഞ്ഞെടുക്കുകയോ പബ്ലിക് ആക്കിയ Google Sheet ലിങ്ക് പേസ്റ്റ് ചെയ്യുകയോ ചെയ്യുക.',
        },
      },
      {
        title: { en: '3. Verify Validation Preview & Commit Import', ml: '3. പ്രിവ്യൂ പരിശോധിച്ച് ഇംപോർട്ട് പൂർത്തിയാക്കുക' },
        description: {
          en: 'Review the Valid vs Invalid row breakdown, verify mapped columns, and click Commit Import. All lists refresh automatically upon completion.',
          ml: 'ശരിയായ വരികളും പിഴവുള്ള വരികളും പ്രിവ്യൂവിൽ പരിശോധിച്ച ശേഷം Commit Import ക്ലിക്ക് ചെയ്യുക.',
        },
      },
    ],
    flowFrames: [
      {
        id: 'bi-1',
        label: { en: 'Pick Target Module & Template', ml: 'ടെംപ്ലേറ്റ് ഡൗൺലോഡ് ചെയ്യുക' },
        narration: {
          en: 'Select Participants, Items, Venues, or Schedules and download the matching template with sample rows.',
          ml: 'ആവശ്യമുള്ള വിഭാഗം തിരഞ്ഞെടുത്ത് സാമ്പിൾ വരികൾ അടങ്ങിയ ടെംപ്ലേറ്റ് ഡൗൺലോഡ് ചെയ്യുക.',
        },
        hotspot: { xPct: 24, yPct: 24, tag: '01' },
      },
      {
        id: 'bi-2',
        label: { en: 'Upload Excel / CSV or Google Sheet', ml: 'ഫയൽ അപ്‌ലോഡ് ചെയ്യുക' },
        narration: {
          en: 'Pick an .xlsx or .csv file from any device, or fetch directly from a shared Google Sheet link.',
          ml: '.xlsx അല്ലെങ്കിൽ .csv ഫയൽ അപ്‌ലോഡ് ചെയ്യുകയോ Google Sheet ലിങ്ക് നൽകുകയോ ചെയ്യുക.',
        },
        hotspot: { xPct: 50, yPct: 44, tag: '02' },
      },
      {
        id: 'bi-3',
        label: { en: 'Inspect Row-by-Row Validation', ml: 'വരികൾ പരിശോധിക്കുക' },
        narration: {
          en: 'Green rows are ready to import; amber/red rows explain exactly which team, category, or field needs fixing.',
          ml: 'പച്ച നിറത്തിലുള്ള വരികൾ ഇംപോർട്ടിന് തയ്യാറാണ്; പിഴവുള്ളവയിൽ എന്ത് തിരുത്തണമെന്ന് വ്യക്തമായി കാണാം.',
        },
        hotspot: { xPct: 46, yPct: 68, tag: '03' },
      },
      {
        id: 'bi-4',
        label: { en: 'Commit & Sync Automatically', ml: 'ഇംപോർട്ട് സ്ഥിരീകരിക്കുക' },
        narration: {
          en: 'Click Commit Import to write all valid rows cleanly and refresh your dashboard counters immediately.',
          ml: 'Commit Import അമർത്തിയാൽ എല്ലാ ശരിയായ ഡാറ്റയും സേവ് ചെയ്ത് ഡാഷ്ബോർഡ് ഉടൻ അപ്ഡേറ്റ് ആകും.',
        },
        hotspot: { xPct: 82, yPct: 82, tag: '04' },
      },
    ],
    proTip: {
      en: 'Follow this import sequence for zero lookup errors: Teams & Categories first → Items & Venues second → Participants & Schedules last.',
      ml: 'പിഴവുകൾ ഒഴിവാക്കാൻ ആദ്യം Teams & Categories, പിന്നെ Items & Venues, അവസാനം Participants & Schedules എന്ന ക്രമത്തിൽ ഇംപോർട്ട് ചെയ്യുക.',
    },
  },
  {
    id: 'scheduling',
    role: 'admin',
    category: 'operations',
    order: 6,
    badge: { en: 'Clash-Free', ml: 'ക്ലാഷ്-ഫ്രീ' },
    title: {
      en: 'Venues, Auto-Schedule & Conflict Checker / Manager',
      ml: 'വേദികൾ, ഓട്ടോ-ഷെഡ്യൂൾ & കോൺഫ്ലിക്റ്റ് മാനേജർ',
    },
    summary: {
      en: 'Create stages, auto-generate clash-free timetables, detect double-booked candidates or venues, and resolve conflicts instantly.',
      ml: 'സ്റ്റേജുകൾ ചേർക്കാനും ക്ലാഷില്ലാത്ത ടൈംടേബിൾ തയ്യാറാക്കാനും സമയ തടസ്സങ്ങൾ കണ്ടെത്തി പരിഹരിക്കാനും.',
    },
    readMinutes: 3,
    durationLabel: '02:30',
    screenshotUrl: '/images/howto/schedule-conflicts.jpg',
    screenshotCaption: {
      en: 'Clash-Free Multi-Stage Timetable with Live Conflict Detection & Quick Resolution',
      ml: 'മൾട്ടി-സ്റ്റേജ് ടൈംടേബിളും കോൺഫ്ലിക്റ്റ് ചെക്കറും',
    },
    actionRoute: '/(admin)/schedule',
    actionLabel: { en: 'Open Schedule & Conflicts', ml: 'ഷെഡ്യൂൾ തുറക്കുക' },
    keywords: [
      'schedule', 'auto schedule', 'timetable', 'venue', 'stage', 'conflict', 'clash', 'delete venue',
      'ഷെഡ്യൂൾ', 'വേദി', 'സ്റ്റേജ്', 'കോൺഫ്ലിക്റ്റ്',
    ],
    steps: [
      {
        title: { en: '1. Create & Manage Venues (Stages)', ml: '1. വേദികൾ (സ്റ്റേജുകൾ) ചേർക്കുക' },
        description: {
          en: 'Open Schedules → Venues to add Stage 1, Auditorium, or off-stage rooms. You can edit or delete unused venues anytime with safe confirmation.',
          ml: 'Schedules → Venues തുറന്ന് Stage 1, ഓഡിറ്റോറിയം, ഓഫ്-സ്റ്റേജ് മുറികൾ എന്നിവ ചേർക്കാനും മാറ്റാനും ഡിലീറ്റ് ചെയ്യാനും കഴിയും.',
        },
      },
      {
        title: { en: '2. Run Auto-Schedule or Add Slots Manually', ml: '2. ഓട്ടോ-ഷെഡ്യൂൾ അല്ലെങ്കിൽ മാനുവൽ സമയം' },
        description: {
          en: 'Use Auto-Schedule to distribute competitions across stages automatically while minimizing participant overlap, or fine-tune start/end times manually.',
          ml: 'Auto-Schedule ഉപയോഗിച്ചാൽ മത്സരാർത്ഥികൾക്ക് സമയ തടസ്സം വരാത്ത രീതിയിൽ എല്ലാ സ്റ്റേജിലേക്കും സമയം തനിയെ ക്രമീകരിക്കും.',
        },
      },
      {
        title: { en: '3. Resolve Clashes in Conflicts Manager', ml: '3. കോൺഫ്ലിക്റ്റ് മാനേജറിൽ തടസ്സങ്ങൾ പരിഹരിക്കുക' },
        description: {
          en: 'Open Conflict Checker to inspect flagged venue overlaps or students booked in two events at once, then shift the slot in one tap.',
          ml: 'ഒരേ സമയം രണ്ട് മത്സരങ്ങളിൽ പങ്കെടുക്കേണ്ട വിദ്യാർത്ഥികളെയോ സ്റ്റേജ് ക്ലാഷുകളെയോ Conflict Checker കാണിച്ചുതരും.',
        },
      },
    ],
    flowFrames: [
      {
        id: 'sc-1',
        label: { en: 'Set Up Stages & Off-Stage Rooms', ml: 'വേദികൾ സജ്ജീകരിക്കുക' },
        narration: {
          en: 'Add each physical stage with capacity and location notes; edit or delete unused venues cleanly.',
          ml: 'ഓരോ വേദിയുടെയും പേരും സ്ഥലവും ചേർക്കുക; ആവശ്യമില്ലാത്തവ എളുപ്പത്തിൽ നീക്കം ചെയ്യാം.',
        },
        hotspot: { xPct: 22, yPct: 26, tag: '01' },
      },
      {
        id: 'sc-2',
        label: { en: 'Build Multi-Stage Timeline', ml: 'മൾട്ടി-സ്റ്റേജ് ടൈംലൈൻ' },
        narration: {
          en: 'View all stages side-by-side by day and start time, or run Auto-Schedule for instant timetable generation.',
          ml: 'എല്ലാ സ്റ്റേജുകളിലെയും മത്സരങ്ങൾ ഒരേ സ്ക്രീനിൽ ദിവസം തിരിച്ച് കാണാനും ക്രമീകരിക്കാനും സാധിക്കും.',
        },
        hotspot: { xPct: 50, yPct: 48, tag: '02' },
      },
      {
        id: 'sc-3',
        label: { en: 'Inspect Flagged Conflicts', ml: 'സമയ തടസ്സങ്ങൾ പരിശോധിക്കുക' },
        narration: {
          en: 'Red conflict badges highlight overlapping participant registrations or double-booked venues automatically.',
          ml: 'ചുവപ്പ് അടയാളങ്ങൾ വഴി ഒരേ സമയത്ത് വരുന്ന ക്ലാഷുകൾ തനിയെ കണ്ടെത്തും.',
        },
        hotspot: { xPct: 78, yPct: 38, tag: '03' },
      },
      {
        id: 'sc-4',
        label: { en: 'Shift Slot & Publish Agenda', ml: 'സമയം മാറ്റി പബ്ലിഷ് ചെയ്യുക' },
        narration: {
          en: 'Adjust any conflicting slot and publish the verified agenda directly to Team Leaders and the Public Portal.',
          ml: 'തടസ്സം പരിഹരിച്ച ശേഷം ടൈംടേബിൾ ടീം ലീഡർമാർക്കും പൊതുജനങ്ങൾക്കും കാണാവുന്ന രീതിയിൽ പ്രസിദ്ധീകരിക്കാം.',
        },
        hotspot: { xPct: 80, yPct: 78, tag: '04' },
      },
    ],
    proTip: {
      en: 'Run the Conflict Checker once right after registration closes and again the evening before Event Day to guarantee a smooth stage flow.',
      ml: 'രജിസ്ട്രേഷൻ കഴിഞ്ഞയുടനെയും മത്സരത്തിന് തലേദിവസവും Conflict Checker പരിശോധിക്കുന്നത് സ്റ്റേജ് വൈകുന്നത് ഒഴിവാക്കും.',
    },
  },
  {
    id: 'stage-checkin',
    role: 'admin',
    category: 'operations',
    order: 7,
    badge: { en: 'Event Day', ml: 'മത്സര ദിവസം' },
    title: {
      en: 'Green Room Check-In, Code Letters & Smart Announcer',
      ml: 'ഗ്രീൻ റൂം ചെക്ക്-ഇൻ, കോഡ് ലെറ്റർ & സ്മാർട്ട് അനൗൺസർ',
    },
    summary: {
      en: 'Mark reporting participants, shuffle unbiased A/B/C code letters for judges, and broadcast stage calls via Smart Announcer.',
      ml: 'ഹാജരായവരെ ചെക്ക്-ഇൻ ചെയ്യാനും നിഷ്പക്ഷ കോഡ് ലെറ്ററുകൾ നൽകാനും അനൗൺസ്മെന്റുകൾ നടത്താനും.',
    },
    readMinutes: 2,
    durationLabel: '01:55',
    screenshotUrl: '/images/howto/schedule-conflicts.jpg',
    screenshotCaption: {
      en: 'Stage Operations: Live Check-In, Unbiased Code Letter Shuffler & Announcer Desk',
      ml: 'സ്റ്റേജ് ഓപ്പറേഷൻസ്: ചെക്ക്-ഇൻ, കോഡ് ലെറ്റർ, അനൗൺസർ ഡെസ്ക്',
    },
    actionRoute: '/(admin)/stage-management',
    actionLabel: { en: 'Open Stage Management', ml: 'സ്റ്റേജ് മാനേജ്മെന്റ് തുറക്കുക' },
    keywords: [
      'stage', 'check-in', 'checkin', 'code letter', 'announcer', 'green room', 'call sheet',
      'ചെക്ക്-ഇൻ', 'കോഡ് ലെറ്റർ', 'അനൗൺസർ',
    ],
    steps: [
      {
        title: { en: '1. Mark Present Participants at Check-In', ml: '1. ഹാജരായവരെ ചെക്ക്-ഇൻ ചെയ്യുക' },
        description: {
          en: 'Open Stage Management or tap any scheduled event → Check-In to mark reported participants by Chest Number.',
          ml: 'Stage Management തുറന്ന് മത്സരത്തിന് റിപ്പോർട്ട് ചെയ്തവരെ ചെസ്റ്റ് നമ്പർ നോക്കി Check-In അടയാളപ്പെടുത്തുക.',
        },
      },
      {
        title: { en: '2. Shuffle & Lock Unbiased Code Letters', ml: '2. കോഡ് ലെറ്റർ ഷഫിൾ ചെയ്ത് ലോക്ക് ചെയ്യുക' },
        description: {
          en: 'Open Code Letters once check-in finishes, shuffle anonymous codes (A, B, C…), and lock them so judges never see student or school names.',
          ml: 'എല്ലാവരും ഹാജരായ ശേഷം Code Letters ഷഫിൾ ചെയ്ത് ലോക്ക് ചെയ്യുക. ജഡ്ജിമാർക്ക് കോഡ് ലെറ്റർ മാത്രമേ കാണാൻ കഴിയൂ.',
        },
      },
      {
        title: { en: '3. Run Live Stage Calls in Announcer Desk', ml: '3. അനൗൺസർ ഡെസ്ക് ഉപയോഗിക്കുക' },
        description: {
          en: 'Stage announcers can view current/next performers, code letters, and urgent reporting calls on any tablet or phone.',
          ml: 'അടുത്തതായി സ്റ്റേജിൽ കയറേണ്ടവരുടെ വിവരങ്ങളും അറിയിപ്പുകളും അനൗൺസർ ഡെസ്കിൽ തത്സമയം കാണാം.',
        },
      },
    ],
    flowFrames: [
      {
        id: 'st-1',
        label: { en: 'Select Active Stage Event', ml: 'മത്സര ഇനം തിരഞ്ഞെടുക്കുക' },
        narration: {
          en: 'Pick the stage and ongoing competition from the live Stage Management queue.',
          ml: 'നിലവിൽ നടക്കുന്ന സ്റ്റേജും മത്സര ഇനവും തിരഞ്ഞെടുക്കുക.',
        },
        hotspot: { xPct: 28, yPct: 28, tag: '01' },
      },
      {
        id: 'st-2',
        label: { en: 'Mark Attendance by Chest No.', ml: 'ഹാജർ രേഖപ്പെടുത്തുക' },
        narration: {
          en: 'Tap each reporting participant as Present; absent entries stay cleanly excluded from judging sheets.',
          ml: 'റിപ്പോർട്ട് ചെയ്തവരെ Present അടയാളപ്പെടുത്തുക; എത്താത്തവർ ജഡ്ജിംഗ് ലിസ്റ്റിൽ നിന്ന് ഒഴിവാകും.',
        },
        hotspot: { xPct: 52, yPct: 52, tag: '02' },
      },
      {
        id: 'st-3',
        label: { en: 'Shuffle & Lock Code Letters', ml: 'കോഡ് ലെറ്റർ ലോക്ക് ചെയ്യുക' },
        narration: {
          en: 'Randomize anonymous A/B/C code letters and lock to ensure 100% impartial judging.',
          ml: 'നിഷ്പക്ഷമായ വിധിനിർണ്ണയത്തിനായി A, B, C കോഡ് ലെറ്ററുകൾ ക്രമരഹിതമായി നൽകി ലോക്ക് ചെയ്യുക.',
        },
        hotspot: { xPct: 76, yPct: 44, tag: '03' },
      },
      {
        id: 'st-4',
        label: { en: 'Hand Off to Announcer & Judges', ml: 'ജഡ്ജിമാർക്കും അനൗൺസർക്കും കൈമാറുക' },
        narration: {
          en: 'Once locked, the exact sequence appears automatically on both the Announcer Desk and Judge Portal.',
          ml: 'ലോക്ക് ചെയ്താലുടൻ ആ ക്രമം അനൗൺസർക്കും ജഡ്ജിമാരുടെ ഫോണിലും തത്സമയം ലഭിക്കും.',
        },
        hotspot: { xPct: 78, yPct: 76, tag: '04' },
      },
    ],
    proTip: {
      en: 'Lock Code Letters only after the final reporting call so late arrivals do not require manual code re-assignment.',
      ml: 'അവസാന കോൾ കഴിഞ്ഞ ശേഷം മാത്രം Code Letters ലോക്ക് ചെയ്യുക.',
    },
  },
  {
    id: 'judging',
    role: 'admin',
    category: 'judging',
    order: 8,
    badge: { en: 'Digital Judging', ml: 'ഡിജിറ്റൽ ജഡ്ജിംഗ്' },
    title: {
      en: 'Judges Directory, Access Tokens & Online Judge Dashboard',
      ml: 'ജഡ്ജിമാരുടെ നിയന്ത്രണം, ആക്സസ് ടോക്കൺ & ജഡ്ജ് ഡാഷ്ബോർഡ്',
    },
    summary: {
      en: 'Add or delete judges safely, issue instant phone scoring links/tokens, and let judges enter criteria scores digitally.',
      ml: 'ജഡ്ജിമാരെ ചേർക്കാനും ഡിലീറ്റ് ചെയ്യാനും, മൊബൈൽ സ്കോറിംഗ് ലിങ്ക് നൽകാനും ഓൺലൈൻ മാർക്ക് രേഖപ്പെടുത്താനും.',
    },
    readMinutes: 3,
    durationLabel: '02:35',
    screenshotUrl: '/images/howto/digital-judging.jpg',
    screenshotCaption: {
      en: 'Digital Judge Scoring Sheet with Anonymous Code Letters & Criteria Sliders',
      ml: 'കോഡ് ലെറ്റർ അടിസ്ഥാനമാക്കിയുള്ള ഡിജിറ്റൽ ജഡ്ജിംഗ് സ്ക്രീൻ',
    },
    actionRoute: '/(admin)/judges',
    actionLabel: { en: 'Open Judge Management', ml: 'ജഡ്ജ് മാനേജ്മെന്റ് തുറക്കുക' },
    keywords: [
      'judge', 'judging', 'digital judging', 'token', 'delete judge', 'scoring', 'marks',
      'ജഡ്ജ്', 'ജഡ്ജിംഗ്', 'മാർക്ക്',
    ],
    steps: [
      {
        title: { en: '1. Add Judges & Manage Directory', ml: '1. ജഡ്ജിമാരെ ചേർക്കലും നീക്കം ചെയ്യലും' },
        description: {
          en: 'Open Judge Management to create judge profiles. Need to clean up a test or replaced judge? Use the Delete button — judges without submitted marks are removed cleanly with confirmation.',
          ml: 'Judge Management തുറന്ന് ജഡ്ജിമാരെ ചേർക്കുക. മാർക്ക് സബ്മിറ്റ് ചെയ്യാത്ത ജഡ്ജിമാരെ Delete ബട്ടൺ വഴി സുരക്ഷിതമായി നീക്കം ചെയ്യാം.',
        },
      },
      {
        title: { en: '2. Assign Scheduled Events & Share Access Token', ml: '2. ഇനങ്ങൾ അസൈൻ ചെയ്ത് ലിങ്ക് നൽകുക' },
        description: {
          en: 'Assign judges to one or more scheduled competitions and copy/share their secure Judge Portal login or 1-tap access token.',
          ml: 'ഓരോ ജഡ്ജിക്കും നിശ്ചിത മത്സരങ്ങൾ അസൈൻ ചെയ്ത് സുരക്ഷിതമായ Judge Portal ലോഗിൻ അല്ലെങ്കിൽ ടോക്കൺ ലിങ്ക് നൽകുക.',
        },
      },
      {
        title: { en: '3. Judges Score Anonymously on Phone or Tablet', ml: '3. മൊബൈലിൽ കോഡ് ലെറ്റർ വഴി മാർക്ക് ഇടൽ' },
        description: {
          en: 'Judges see only Code Letters (A, B, C…), enter criteria scores, review live totals and ranks, and tap Final Submit.',
          ml: 'ജഡ്ജിമാർ ഫോണിൽ കോഡ് ലെറ്റർ മാത്രം കണ്ട് ഓരോ മാനദണ്ഡത്തിനും മാർക്ക് നൽകി Final Submit അമർത്തുന്നു.',
        },
      },
    ],
    flowFrames: [
      {
        id: 'jd-1',
        label: { en: 'Create & Assign Judge Panel', ml: 'ജഡ്ജ് പാനൽ തയ്യാറാക്കുക' },
        narration: {
          en: 'Add 1–3 judges per competition from Judge Management and delete any duplicate or unused judge records anytime.',
          ml: 'ഓരോ ഇനത്തിനും ജഡ്ജിമാരെ ചേർക്കുക; ആവശ്യമില്ലാത്ത ജഡ്ജിമാരെ സുരക്ഷിതമായി ഡിലീറ്റ് ചെയ്യാം.',
        },
        hotspot: { xPct: 24, yPct: 24, tag: '01' },
      },
      {
        id: 'jd-2',
        label: { en: 'Anonymous Code Letter Scoring', ml: 'കോഡ് ലെറ്റർ സ്കോറിംഗ്' },
        narration: {
          en: 'Judges open their mobile Judge Dashboard and score strictly by Code Letter without seeing team names.',
          ml: 'ടീമിന്റെ പേര് കാണാതെ കോഡ് ലെറ്റർ മാത്രം നോക്കി ജഡ്ജിമാർ മാർക്ക് രേഖപ്പെടുത്തുന്നു.',
        },
        hotspot: { xPct: 48, yPct: 48, tag: '02' },
      },
      {
        id: 'jd-3',
        label: { en: 'Auto Total & Grade Calculation', ml: 'ഓട്ടോ ടോട്ടൽ & ഗ്രേഡ്' },
        narration: {
          en: 'Criteria marks sum automatically and preview A+/A/B grades and tie alerts before submission.',
          ml: 'ഓരോ വിഭാഗത്തിന്റെയും മാർക്കുകൾ തനിയെ കൂട്ടി ഗ്രേഡും സ്ഥാനവും കണക്കാക്കുന്നു.',
        },
        hotspot: { xPct: 76, yPct: 52, tag: '03' },
      },
      {
        id: 'jd-4',
        label: { en: 'Submit to Admin Verification Queue', ml: 'അഡ്മിൻ പരിശോധനയ്ക്ക് അയയ്ക്കുക' },
        narration: {
          en: 'Submitting locks the judge sheet and alerts the Admin immediately for final approval.',
          ml: 'സബ്മിറ്റ് ചെയ്താലുടൻ മാർക്ക് ഷീറ്റ് അഡ്മിന്റെ അപ്രൂവൽ ലിസ്റ്റിൽ എത്തും.',
        },
        hotspot: { xPct: 82, yPct: 82, tag: '04' },
      },
    ],
    proTip: {
      en: 'Judges who already submitted official marks are protected from accidental deletion so your audit log stays intact.',
      ml: 'ഔദ്യോഗിക മാർക്കുകൾ സബ്മിറ്റ് ചെയ്ത ജഡ്ജിമാരെ അബദ്ധത്തിൽ ഡിലീറ്റ് ആകാതിരിക്കാൻ സിസ്റ്റം സ്വയം സംരക്ഷിക്കുന്നു.',
    },
  },
  {
    id: 'verification-appeals',
    role: 'admin',
    category: 'judging',
    order: 9,
    badge: { en: 'Quality Control', ml: 'പരിശോധന & അപ്പീൽ' },
    title: {
      en: 'Score Verification, Appeals Management & Grace Marks',
      ml: 'സ്കോർ വെരിഫിക്കേഷൻ, അപ്പീൽ മാനേജ്മെന്റ് & ഗ്രേസ് മാർക്ക്',
    },
    summary: {
      en: 'Verify judge submissions side-by-side, approve or reject team appeals with reasons, and record audited grace points.',
      ml: 'ജഡ്ജിമാരുടെ മാർക്കുകൾ പരിശോധിച്ച് അപ്രൂവ് ചെയ്യാനും ടീം അപ്പീലുകളും ഗ്രേസ് മാർക്കുകളും കൈകാര്യം ചെയ്യാനും.',
    },
    readMinutes: 2,
    durationLabel: '02:00',
    screenshotUrl: '/images/howto/digital-judging.jpg',
    screenshotCaption: {
      en: 'Score Verification Queue, Appeals Decision Workflow & Grace Marks Audit',
      ml: 'മാർക്ക് അപ്രൂവൽ, അപ്പീൽ തീരുമാനം, ഗ്രേസ് മാർക്ക് നിയന്ത്രണം',
    },
    actionRoute: '/(admin)/appeals',
    actionLabel: { en: 'Open Appeals Desk', ml: 'അപ്പീൽ ഡെസ്ക് തുറക്കുക' },
    keywords: [
      'approval', 'verify', 'verification', 'appeal', 'appeals', 'grace marks', 'audit', 'delete appeal',
      'അപ്രൂവൽ', 'അപ്പീൽ', 'ഗ്രേസ് മാർക്ക്',
    ],
    steps: [
      {
        title: { en: '1. Verify & Approve Submitted Judge Marks', ml: '1. ജഡ്ജിമാരുടെ മാർക്കുകൾ അപ്രൂവ് ചെയ്യുക' },
        description: {
          en: 'Open Judge Management → Approvals to compare scores across all panel judges, resolve ties if needed, and click Approve to lock the official result.',
          ml: 'Judge Management → Approvals വഴി എല്ലാ ജഡ്ജിമാരുടെയും മാർക്കുകൾ ഒത്തുനോക്കി Approve അമർത്തിയാൽ ഫലം ഔദ്യോഗികമാകും.',
        },
      },
      {
        title: { en: '2. Review, Approve, Reject, or Delete Appeals', ml: '2. അപ്പീലുകൾ പരിശോധിച്ച് തീരുമാനമെടുക്കുക' },
        description: {
          en: 'Open Appeals Management to view requests filed by Team Leaders (or file one on desk). Record the Appeal Committee verdict, approve/reject, or delete invalid entries.',
          ml: 'ടീം ലീഡർമാർ നൽകിയ അപ്പീലുകൾ Appeals Management-ൽ കണ്ട് അംഗീകരിക്കുകയോ നിരസിക്കുകയോ ആവശ്യമില്ലാത്തവ ഡിലീറ്റ് ചെയ്യുകയോ ചെയ്യാം.',
        },
      },
      {
        title: { en: '3. Award Audited Grace Marks', ml: '3. ഗ്രേസ് മാർക്ക് രേഖപ്പെടുത്തുക' },
        description: {
          en: 'If an appeal grants bonus or adjustment points, add them in Grace Marks so every point change stays transparent in the leaderboard.',
          ml: 'അപ്പീൽ വഴി അനുവദിച്ച ബോണസ് പോയിന്റുകൾ Grace Marks-ൽ ചേർത്താൽ ലീഡർബോർഡിൽ തനിയെ പ്രതിഫലിക്കും.',
        },
      },
    ],
    flowFrames: [
      {
        id: 'va-1',
        label: { en: 'Inspect Pending Judge Sheets', ml: 'പെൻഡിംഗ് മാർക്ക് ഷീറ്റുകൾ' },
        narration: {
          en: 'Check side-by-side judge totals and spot large score spreads before approving.',
          ml: 'ജഡ്ജിമാർ നൽകിയ മാർക്കുകൾ താരതമ്യം ചെയ്ത് കൃത്യത ഉറപ്പാക്കുക.',
        },
        hotspot: { xPct: 30, yPct: 32, tag: '01' },
      },
      {
        id: 'va-2',
        label: { en: 'Approve & Lock Official Result', ml: 'ഔദ്യോഗിക ഫലം ലോക്ക് ചെയ്യുക' },
        narration: {
          en: 'Click Approve to reveal real participant names, calculate grade/rank points, and update team standings.',
          ml: 'Approve അമർത്തുമ്പോൾ യഥാർത്ഥ പേരുകളും പോയിന്റുകളും തനിയെ കണക്കാക്കും.',
        },
        hotspot: { xPct: 74, yPct: 42, tag: '02' },
      },
      {
        id: 'va-3',
        label: { en: 'Process Team Appeals', ml: 'ടീം അപ്പീലുകൾ പരിഗണിക്കുക' },
        narration: {
          en: 'Filter Pending appeals, add official jury remarks, and mark Approved, Rejected, or Delete duplicates.',
          ml: 'പെൻഡിംഗ് അപ്പീലുകളിൽ ജൂറി കുറിപ്പ് ചേർത്ത് Approved അല്ലെങ്കിൽ Rejected അടയാളപ്പെടുത്തുക.',
        },
        hotspot: { xPct: 50, yPct: 66, tag: '03' },
      },
      {
        id: 'va-4',
        label: { en: 'Sync Grace Points to Standings', ml: 'ഗ്രേസ് മാർക്ക് ചേർക്കുക' },
        narration: {
          en: 'Record approved appeal adjustments in Grace Marks for a complete audit trail.',
          ml: 'അനുവദിച്ച ഗ്രേസ് മാർക്കുകൾ ചേർക്കുന്നതോടെ ടീം സ്കോർ ഉടൻ പുതുക്കപ്പെടും.',
        },
        hotspot: { xPct: 80, yPct: 78, tag: '04' },
      },
    ],
    proTip: {
      en: 'Always write a concise jury remark when approving or rejecting an appeal — Team Leaders immediately see the official decision in their portal.',
      ml: 'അപ്പീൽ തീരുമാനത്തോടൊപ്പം ചെറിയൊരു ജൂറി കുറിപ്പ് ചേർത്താൽ ടീം ലീഡർമാർക്ക് വ്യക്തമായ മറുപടി ലഭിക്കും.',
    },
  },
  {
    id: 'leaderboard',
    role: 'admin',
    category: 'outputs',
    order: 10,
    badge: { en: 'Live Results', ml: 'ലൈവ് റിസൾട്ട്' },
    title: {
      en: 'Live Leaderboard, Result Publishing & Congratulation Posters',
      ml: 'ലൈവ് ലീഡർബോർഡ്, റിസൾട്ട് പബ്ലിഷിംഗ് & പോസ്റ്റർ സ്റ്റുഡിയോ',
    },
    summary: {
      en: 'Control public leaderboard visibility (including Suspense Mode), publish verified winners, and export congratulation posters.',
      ml: 'ലീഡർബോർഡ് ലൈവായി പ്രസിദ്ധീകരിക്കാനും സസ്പെൻസ് മോഡ് നിയന്ത്രിക്കാനും വിജയികളുടെ പോസ്റ്ററുകൾ നിർമ്മിക്കാനും.',
    },
    readMinutes: 2,
    durationLabel: '02:05',
    screenshotUrl: '/images/howto/public-portal.jpg',
    screenshotCaption: {
      en: 'Live Leaderboard Standings, Suspense Controls & Instant Winner Poster Studio',
      ml: 'ലൈവ് ലീഡർബോർഡും റിസൾട്ട് പോസ്റ്റർ സ്റ്റുഡിയോയും',
    },
    actionRoute: '/(admin)/settings/leaderboard/controls',
    actionLabel: { en: 'Open Leaderboard Controls', ml: 'ലീഡർബോർഡ് കൺട്രോൾസ് തുറക്കുക' },
    keywords: [
      'leaderboard', 'results', 'poster', 'congratulation', 'ranking', 'publish', 'suspense',
      'ലീഡർബോർഡ്', 'റിസൾട്ട്', 'പോസ്റ്റർ',
    ],
    steps: [
      {
        title: { en: '1. Control Public Visibility & Suspense Mode', ml: '1. പബ്ലിക് വിസിബിലിറ്റിയും സസ്പെൻസ് മോഡും' },
        description: {
          en: 'Open Leaderboard Management → Leaderboard Controls to toggle public visibility for team totals, individual champions, and item-wise results.',
          ml: 'Leaderboard Controls വഴി ടീം പോയിന്റുകളും വ്യക്തിഗത ചാമ്പ്യൻഷിപ്പും പൊതുജനങ്ങൾക്ക് എപ്പോൾ കാണിക്കണമെന്ന് നിയന്ത്രിക്കാം.',
        },
      },
      {
        title: { en: '2. Generate Instant Congratulation Posters', ml: '2. വിജയികളുടെ പോസ്റ്ററുകൾ ഒറ്റ ക്ലിക്കിൽ' },
        description: {
          en: 'Open Poster Studio, pick any published competition, choose a template, and download high-resolution social-media posters with winners, grades, and team badges.',
          ml: 'Poster Studio-യിൽ ഫലം വന്ന ഏത് ഇനവും തിരഞ്ഞെടുത്ത് വിജയികളുടെ പേരും ഗ്രേഡും അടങ്ങിയ പോസ്റ്ററുകൾ ഡൗൺലോഡ് ചെയ്യാം.',
        },
      },
    ],
    flowFrames: [
      {
        id: 'lb-1',
        label: { en: 'Verify Live Team Standings', ml: 'ടീം പോയിന്റുകൾ പരിശോധിക്കുക' },
        narration: {
          en: 'Review real-time Team and Category leaderboards automatically summed from approved results and grace marks.',
          ml: 'അപ്രൂവ് ചെയ്ത ഫലങ്ങളിൽ നിന്ന് തനിയെ തയ്യാറാകുന്ന ടീം പോയിന്റ് പട്ടിക പരിശോധിക്കുക.',
        },
        hotspot: { xPct: 32, yPct: 34, tag: '01' },
      },
      {
        id: 'lb-2',
        label: { en: 'Toggle Public Visibility / Suspense', ml: 'സസ്പെൻസ് മോഡ് നിയന്ത്രിക്കുക' },
        narration: {
          en: 'Pause public score updates during the final hours of a close contest while still approving scores backstage.',
          ml: 'അവസാന ഘട്ടത്തിൽ സസ്പെൻസ് നിലനിർത്താൻ പബ്ലിക് അപ്ഡേറ്റ് താൽക്കാലികമായി മറച്ചുവയ്ക്കാം.',
        },
        hotspot: { xPct: 76, yPct: 26, tag: '02' },
      },
      {
        id: 'lb-3',
        label: { en: 'Design Congratulation Posters', ml: 'പോസ്റ്റർ തയ്യാറാക്കുക' },
        narration: {
          en: 'Open Poster Studio to auto-fill winner names, ranks, grades, and festival branding into ready-made layouts.',
          ml: 'Poster Studio തുറന്നാൽ വിജയികളുടെ വിവരങ്ങൾ തനിയെ ചേർത്ത മനോഹരമായ പോസ്റ്ററുകൾ ലഭിക്കും.',
        },
        hotspot: { xPct: 50, yPct: 62, tag: '03' },
      },
      {
        id: 'lb-4',
        label: { en: 'Export & Share Instantly', ml: 'ഡൗൺലോഡ് ചെയ്ത് ഷെയർ ചെയ്യുക' },
        narration: {
          en: 'Download crisp PNG posters for WhatsApp status, Instagram, and stage LED screens.',
          ml: 'WhatsApp, Instagram, സ്റ്റേജ് എൽഇഡി സ്ക്രീൻ എന്നിവയ്ക്കായി ഹൈ-ക്വാളിറ്റി പോസ്റ്ററുകൾ ഡൗൺലോഡ് ചെയ്യാം.',
        },
        hotspot: { xPct: 80, yPct: 80, tag: '04' },
      },
    ],
    proTip: {
      en: 'Keep Suspense Mode handy before the valedictory ceremony so you can finalize every mark quietly and reveal the championship live on stage.',
      ml: 'സമാപന സമ്മേളനത്തിന് മുമ്പ് Suspense Mode ഓൺ ആക്കി എല്ലാ മാർക്കുകളും ഉറപ്പിച്ച ശേഷം വേദിയിൽ തത്സമയം പ്രഖ്യാപിക്കാം.',
    },
  },
  {
    id: 'documents-exports',
    role: 'admin',
    category: 'outputs',
    order: 11,
    badge: { en: 'Print & Export', ml: 'പ്രിന്റ് & എക്സ്പോർട്ട്' },
    title: {
      en: 'QR Certificates, ID Card Generator & Sheets Export',
      ml: 'QR സർട്ടിഫിക്കറ്റ്, ഐഡി കാർഡ് & എക്സൽ/ഷീറ്റ്സ് എക്സ്പോർട്ട്',
    },
    summary: {
      en: 'Generate scannable QR verification certificates, print participant/staff ID cards, and export complete festival sheets.',
      ml: 'സ്കാൻ ചെയ്ത് പരിശോധിക്കാവുന്ന QR സർട്ടിഫിക്കറ്റുകൾ, ഐഡി കാർഡുകൾ, എക്സൽ റിപ്പോർട്ടുകൾ എന്നിവ തയ്യാറാക്കാൻ.',
    },
    readMinutes: 3,
    durationLabel: '02:20',
    screenshotUrl: '/images/howto/docs-certificates.jpg',
    screenshotCaption: {
      en: 'QR Certificate Studio, Press/Participant ID Cards & One-Click Sheets Export',
      ml: 'QR സർട്ടിഫിക്കറ്റ് സ്റ്റുഡിയോയും ഐഡി കാർഡ് ജനറേറ്ററും',
    },
    actionRoute: '/(admin)/certificates',
    actionLabel: { en: 'Open Certificates Studio', ml: 'സർട്ടിഫിക്കറ്റ് സ്റ്റുഡിയോ തുറക്കുക' },
    keywords: [
      'certificate', 'qr', 'verify', 'id card', 'badge', 'export', 'sheets', 'excel', 'csv', 'pdf', 'print',
      'സർട്ടിഫിക്കറ്റ്', 'ഐഡി കാർഡ്', 'എക്സ്പോർട്ട്',
    ],
    steps: [
      {
        title: { en: '1. Generate Printable QR Certificates', ml: '1. QR സർട്ടിഫിക്കറ്റുകൾ പ്രിന്റ് ചെയ്യുക' },
        description: {
          en: 'Open Certificates to choose Winner or Participation mode, select templates, and batch-print A4/PDF certificates carrying a live scannable QR verification link.',
          ml: 'Certificates തുറന്ന് വിജയികൾക്കും പങ്കെടുത്തവർക്കുമുള്ള സർട്ടിഫിക്കറ്റുകൾ QR വെരിഫിക്കേഷൻ കോഡോടെ പ്രിന്റ് ചെയ്യുക.',
        },
      },
      {
        title: { en: '2. Print Participant, Judge & Volunteer ID Cards', ml: '2. ഐഡി കാർഡുകൾ തയ്യാറാക്കുക' },
        description: {
          en: 'Open ID Cards to batch-generate color-coded passes for Candidates, Team Leaders, Judges, Volunteers, or custom staff passes (with delete support for temporary passes).',
          ml: 'ID Cards-ൽ മത്സരാർത്ഥികൾ, ടീം ലീഡർമാർ, ജഡ്ജിമാർ, വളണ്ടിയർമാർ എന്നിവർക്കുള്ള ഐഡി കാർഡുകൾ ഒറ്റയടിക്ക് പ്രിന്റ് ചെയ്യാം.',
        },
      },
      {
        title: { en: '3. Export Clean Spreadsheets & Audit Reports', ml: '3. എക്സൽ / CSV റിപ്പോർട്ടുകൾ എക്സ്പോർട്ട് ചെയ്യുക' },
        description: {
          en: 'Open Sheets Export / Reports to download CSV & Excel summaries of participants, item results, team points, and festival analytics.',
          ml: 'Reports / Sheets Export വഴി മത്സരാർത്ഥികളുടെയും ഫലങ്ങളുടെയും ടീം പോയിന്റുകളുടെയും സമ്പൂർണ്ണ എക്സൽ ഷീറ്റുകൾ ഡൗൺലോഡ് ചെയ്യാം.',
        },
      },
    ],
    flowFrames: [
      {
        id: 'de-1',
        label: { en: 'Pick Certificate Template & Mode', ml: 'സർട്ടിഫിക്കറ്റ് ടെംപ്ലേറ്റ് തിരഞ്ഞെടുക്കുക' },
        narration: {
          en: 'Switch between Winner Merit and Participation certificates and pick a ready-made design theme.',
          ml: 'വിജയികൾക്കുള്ള മെറിറ്റ് സർട്ടിഫിക്കറ്റോ പങ്കാളിത്ത സർട്ടിഫിക്കറ്റോ തിരഞ്ഞെടുക്കുക.',
        },
        hotspot: { xPct: 26, yPct: 24, tag: '01' },
      },
      {
        id: 'de-2',
        label: { en: 'Built-In Scannable QR Verification', ml: 'സ്കാൻ ചെയ്യാവുന്ന QR കോഡ്' },
        narration: {
          en: 'Every certificate carries a tamper-proof QR code that opens the official online verification page when scanned.',
          ml: 'ഓരോ സർട്ടിഫിക്കറ്റിലെയും QR കോഡ് സ്കാൻ ചെയ്താൽ അതിന്റെ ആധികാരികത ഓൺലൈനിൽ പരിശോധിക്കാം.',
        },
        hotspot: { xPct: 74, yPct: 68, tag: '02' },
      },
      {
        id: 'de-3',
        label: { en: 'Batch-Print Role ID Passes', ml: 'ഐഡി കാർഡുകൾ പ്രിന്റ് ചെയ്യുക' },
        narration: {
          en: 'Switch to ID Cards to print laminated passes for Candidates, Judges, Media, and Organizing Committee.',
          ml: 'മത്സരാർത്ഥികൾക്കും ജഡ്ജിമാർക്കും സംഘാടകർക്കുമുള്ള ഐഡി കാർഡുകൾ ഒന്നിച്ച് പ്രിന്റ് ചെയ്യാം.',
        },
        hotspot: { xPct: 48, yPct: 46, tag: '03' },
      },
      {
        id: 'de-4',
        label: { en: 'Export Excel / CSV Sheets', ml: 'എക്സൽ ഷീറ്റ് എക്സ്പോർട്ട്' },
        narration: {
          en: 'Download clean spreadsheets of winners, chest lists, and points tables for archives and press releases.',
          ml: 'പത്രക്കുറിപ്പുകൾക്കും റെക്കോർഡുകൾക്കുമായി വിജയികളുടെയും പോയിന്റുകളുടെയും എക്സൽ ഷീറ്റുകൾ ഡൗൺലോഡ് ചെയ്യാം.',
        },
        hotspot: { xPct: 82, yPct: 22, tag: '04' },
      },
    ],
    proTip: {
      en: 'Test-scan one printed QR Certificate with your phone camera before bulk printing to confirm your organization name and signatures look crisp.',
      ml: 'എല്ലാ സർട്ടിഫിക്കറ്റുകളും പ്രിന്റ് ചെയ്യുന്നതിന് മുമ്പ് ഒരെണ്ണം പ്രിന്റ് ചെയ്ത് QR കോഡ് ഫോണിൽ സ്കാൻ ചെയ്തു നോക്കുക.',
    },
  },
  {
    id: 'public-portal',
    role: 'admin',
    category: 'portals',
    order: 12,
    badge: { en: 'Public Website', ml: 'പബ്ലിക് വെബ്സൈറ്റ്' },
    title: {
      en: 'Event Website (festevent.com/festivalname), Media, News & Downloads',
      ml: 'പബ്ലിക് വെബ്സൈറ്റ്, ഫോട്ടോ ഗാലറി, വാർത്തകൾ & ഡൗൺലോഡുകൾ',
    },
    summary: {
      en: 'Customize your public portal link, publish photo galleries, post news bulletins, share downloadable brochures, and configure custom domains/API.',
      ml: 'നിങ്ങളുടെ ഫെസ്റ്റിവൽ വെബ്സൈറ്റ്, ഗാലറി, വാർത്താ ബുള്ളറ്റിനുകൾ, ഡൗൺലോഡുകൾ, കസ്റ്റം ഡൊമെയ്ൻ എന്നിവ നിയന്ത്രിക്കാം.',
    },
    readMinutes: 2,
    durationLabel: '02:10',
    screenshotUrl: '/images/howto/public-portal.jpg',
    screenshotCaption: {
      en: 'Public Festival Website with Live Standings, Search, Gallery & Bulletins',
      ml: 'പബ്ലിക് ഫെസ്റ്റിവൽ പോർട്ടലും ലൈവ് റിസൾട്ട് പേജും',
    },
    actionRoute: '/(admin)/website-builder',
    actionLabel: { en: 'Open Website Builder', ml: 'വെബ്സൈറ്റ് ബിൽഡർ തുറക്കുക' },
    keywords: [
      'website', 'public', 'portal', 'media', 'gallery', 'news', 'bulletin', 'downloads', 'custom domain', 'api', 'analytics',
      'വെബ്സൈറ്റ്', 'ഗാലറി', 'വാർത്ത', 'ഡൗൺലോഡ്',
    ],
    steps: [
      {
        title: { en: '1. Brand & Publish Your Public Festival Link', ml: '1. ഫെസ്റ്റിവൽ വെബ്സൈറ്റ് ബ്രാൻഡിംഗ്' },
        description: {
          en: 'Open Website Builder to customize your hero banner, accent color, festival story, and shareable URL (festevent.com/yourfestivalname).',
          ml: 'Website Builder തുറന്ന് നിങ്ങളുടെ ഫെസ്റ്റിവൽ തീം നിറവും ബാനറും സജ്ജീകരിച്ച് festevent.com/festivalname ലിങ്ക് ഷെയർ ചെയ്യുക.',
        },
      },
      {
        title: { en: '2. Upload Photo Gallery, News & Downloads', ml: '2. ഗാലറി, വാർത്തകൾ, ഡൗൺലോഡുകൾ ചേർക്കുക' },
        description: {
          en: 'Use Media Manager for stage highlights, News & Bulletins for live announcements, and Downloads for handbooks, schedules, and rulebooks.',
          ml: 'Media Manager-ൽ ഫോട്ടോകളും News-ൽ വാർത്തകളും Downloads-ൽ മാനുവലുകളും ബ്രോഷറുകളും ചേർക്കാം.',
        },
      },
      {
        title: { en: '3. Insights, Custom Domain & API Access', ml: '3. അനലിറ്റിക്സ്, കസ്റ്റം ഡൊമെയ്ൻ & API' },
        description: {
          en: 'Monitor participation insights in Analytics and connect a custom domain or read-only JSON API feed for external LED scoreboards.',
          ml: 'Analytics-ൽ ഫെസ്റ്റിവൽ കണക്കുകൾ കാണാനും കസ്റ്റം ഡൊമെയ്ൻ അല്ലെങ്കിൽ എൽഇഡി സ്കോർബോർഡ് API കണക്റ്റ് ചെയ്യാനും കഴിയും.',
        },
      },
    ],
    flowFrames: [
      {
        id: 'pp-1',
        label: { en: 'Customize Theme Accent & Hero', ml: 'തീം നിറവും ബാനറും മാറ്റുക' },
        narration: {
          en: 'Choose your festival accent color — your entire public landing, results, schedule, and media pages adapt automatically.',
          ml: 'നിങ്ങളുടെ ഫെസ്റ്റിവൽ തീം നിറം തിരഞ്ഞെടുത്താൽ എല്ലാ പബ്ലിക് പേജുകളും അതിനനുസരിച്ച് മനോഹരമാകും.',
        },
        hotspot: { xPct: 30, yPct: 26, tag: '01' },
      },
      {
        id: 'pp-2',
        label: { en: 'Share festevent.com/festivalname', ml: 'വെബ്സൈറ്റ് ലിങ്ക് ഷെയർ ചെയ്യുക' },
        narration: {
          en: 'Share one clean mobile-friendly URL with parents, students, and alumni to track live scores and schedules.',
          ml: 'രക്ഷിതാക്കൾക്കും വിദ്യാർത്ഥികൾക്കും ലൈവ് റിസൾട്ടും ഷെഡ്യൂളും കാണാൻ ഒരൊറ്റ ലിങ്ക് ഷെയർ ചെയ്യുക.',
        },
        hotspot: { xPct: 68, yPct: 22, tag: '02' },
      },
      {
        id: 'pp-3',
        label: { en: 'Publish Gallery, News & Downloads', ml: 'ഗാലറിയും വാർത്തകളും ചേർക്കുക' },
        narration: {
          en: 'Post stage moments, PDF handbooks, and urgent bulletins that appear immediately on the public site.',
          ml: 'സ്റ്റേജ് ചിത്രങ്ങളും വാർത്തകളും പിഡിഎഫ് ഫയലുകളും ഉടൻ പബ്ലിക് പോർട്ടലിൽ പ്രസിദ്ധീകരിക്കാം.',
        },
        hotspot: { xPct: 50, yPct: 62, tag: '03' },
      },
      {
        id: 'pp-4',
        label: { en: 'Track Analytics & Live Scoreboards', ml: 'അനലിറ്റിക്സും സ്കോർബോർഡും' },
        narration: {
          en: 'Monitor real-time views and plug the JSON API into auditorium projector scoreboards.',
          ml: 'ഓഡിറ്റോറിയം പ്രൊജക്ടർ സ്ക്രീനുകൾക്കായി ലൈവ് API ഫീഡ് ഉപയോഗിക്കാം.',
        },
        hotspot: { xPct: 80, yPct: 78, tag: '04' },
      },
    ],
    proTip: {
      en: 'Add your public festival QR code to stage banners so spectators can check live results and upcoming stage timings right from their seats.',
      ml: 'നിങ്ങളുടെ പബ്ലിക് വെബ്സൈറ്റിന്റെ QR കോഡ് സ്റ്റേജ് ബാനറിൽ പ്രിന്റ് ചെയ്താൽ കാണികൾക്ക് ഫോണിൽ ലൈവ് റിസൾട്ട് കാണാം.',
    },
  },
  {
    id: 'team-portal',
    role: 'team',
    category: 'portals',
    order: 13,
    badge: { en: 'Team Guide', ml: 'ടീം ഗൈഡ്' },
    title: {
      en: 'Team Leader Portal: Registration, Appeals, Notifications & Logout',
      ml: 'ടീം ലീഡർ പോർട്ടൽ: രജിസ്ട്രേഷൻ, അപ്പീൽ & റിസൾട്ട് പരിശോധന',
    },
    summary: {
      en: 'Everything Team Leaders need to register students, assign programmes, file official appeals, read stage alerts, and sign out safely.',
      ml: 'ടീം ലീഡർമാർക്ക് വിദ്യാർത്ഥികളെ ചേർക്കാനും ഇനങ്ങൾ നൽകാനും അപ്പീൽ നൽകാനും അറിയിപ്പുകളും റിസൾട്ടും കാണാനുമുള്ള ഗൈഡ്.',
    },
    readMinutes: 2,
    durationLabel: '02:00',
    screenshotUrl: '/images/howto/workspace-categories.jpg',
    screenshotCaption: {
      en: 'Team Leader Portal for Unit Registrations, Live Schedules, Appeals & Standings',
      ml: 'ടീം ലീഡർ പോർട്ടൽ: രജിസ്ട്രേഷനും ഫലങ്ങളും',
    },
    actionRoute: '/(admin)/settings/team-leader-portal',
    actionLabel: { en: 'Team Leader Access Settings', ml: 'ടീം ലീഡർ സെറ്റിംഗ്സ്' },
    keywords: [
      'team', 'leader', 'register', 'participants', 'portal', 'appeal', 'notifications', 'logout',
      'ടീം', 'ലീഡർ', 'രജിസ്ട്രേഷൻ', 'അപ്പീൽ',
    ],
    steps: [
      {
        title: { en: '1. Sign In with Team Leader Credentials', ml: '1. ടീം ലീഡർ ലോഗിൻ ചെയ്യുക' },
        description: {
          en: 'Open the Team Portal link provided by your Festival Admin and sign in with your unit username and password.',
          ml: 'അഡ്മിൻ നൽകിയ ടീം പോർട്ടൽ ലിങ്കിൽ യൂസർനെയിമും പാസ്‌വേഡും നൽകി ലോഗിൻ ചെയ്യുക.',
        },
      },
      {
        title: { en: '2. Add Participants & Assign Programmes', ml: '2. മത്സരാർത്ഥികളെയും ഇനങ്ങളും ചേർക്കുക' },
        description: {
          en: 'Register students under their exact Category, assign individual and group competitions within allowed limits, and enter performance topics.',
          ml: 'ശരിയായ കാറ്റഗറിയിൽ വിദ്യാർത്ഥികളെ ചേർത്ത് അനുവദനീയമായ പരിധിക്കുള്ളിൽ മത്സര ഇനങ്ങളും വിഷയങ്ങളും നൽകുക.',
        },
      },
      {
        title: { en: '3. Track Schedules, Alerts, Results & File Appeals', ml: '3. ഷെഡ്യൂൾ, അറിയിപ്പുകൾ, റിസൾട്ട് & അപ്പീൽ' },
        description: {
          en: 'Check Schedule for stage times, Announcements for green-room reporting alerts, Results for live unit points, and Appeals to submit any official review request.',
          ml: 'വേദി സമയം Schedule-ലും അറിയിപ്പുകൾ Announcements-ലും പോയിന്റുകൾ Results-ലും കാണാം; പരാതികൾ ഉണ്ടെങ്കിൽ Appeals വഴി സമർപ്പിക്കാം.',
        },
      },
    ],
    flowFrames: [
      {
        id: 'tp-1',
        label: { en: 'Sign In to Your Unit Workspace', ml: 'യൂണിറ്റ് പോർട്ടലിൽ ലോഗിൻ' },
        narration: {
          en: 'Log in from phone or laptop using your unit credentials; admins can reset passwords anytime.',
          ml: 'ഫോണിലോ ലാപ്ടോപ്പിലോ യൂണിറ്റ് ലോഗിൻ ഉപയോഗിച്ച് പ്രവേശിക്കുക.',
        },
        hotspot: { xPct: 24, yPct: 24, tag: '01' },
      },
      {
        id: 'tp-2',
        label: { en: 'Register Students & Assign Events', ml: 'വിദ്യാർത്ഥികളെ രജിസ്റ്റർ ചെയ്യുക' },
        narration: {
          en: 'Add team members with photos and assign individual/group items before the registration lock deadline.',
          ml: 'രജിസ്ട്രേഷൻ അവസാനിക്കുന്നതിന് മുമ്പ് വിദ്യാർത്ഥികളെയും അവരുടെ ഇനങ്ങളും ചേർക്കുക.',
        },
        hotspot: { xPct: 52, yPct: 48, tag: '02' },
      },
      {
        id: 'tp-3',
        label: { en: 'Monitor Live Calls & Unit Points', ml: 'അറിയിപ്പുകളും പോയിന്റുകളും കാണുക' },
        narration: {
          en: 'Stay ahead of stage calls via Notifications and celebrate published grades in real time.',
          ml: 'ഗ്രീൻ റൂം അറിയിപ്പുകളും തത്സമയ റിസൾട്ടുകളും ഉടനടി അറിയാം.',
        },
        hotspot: { xPct: 74, yPct: 58, tag: '03' },
      },
      {
        id: 'tp-4',
        label: { en: 'Submit Appeals & Sign Out Safely', ml: 'അപ്പീൽ നൽകലും ലോഗൗട്ടും' },
        narration: {
          en: 'Submit formal result appeals directly to the Jury Desk and track Approved/Rejected verdicts live.',
          ml: 'ഔദ്യോഗിക അപ്പീലുകൾ സമർപ്പിക്കാനും അതിന്റെ തീരുമാനം തത്സമയം അറിയാനും കഴിയും.',
        },
        hotspot: { xPct: 80, yPct: 80, tag: '04' },
      },
    ],
    proTip: {
      en: 'Verify every student’s category before the registration lock deadline so chest numbers and ID cards generate accurately.',
      ml: 'രജിസ്ട്രേഷൻ ലോക്ക് ആകുന്നതിന് മുമ്പ് ഓരോ വിദ്യാർത്ഥിയുടെയും കാറ്റഗറി ശരിയാണെന്ന് ഉറപ്പാക്കുക.',
    },
  },
];

export const DEFAULT_VIDEO_TUTORIALS: VideoTutorialItem[] = [
  {
    id: 'vid-categories-general',
    chapterId: 'categories',
    role: 'admin',
    duration: '02:10',
    thumbnailUrl: '/images/howto/workspace-categories.jpg',
    title: {
      en: 'Adding Categories & General Category (GN) ON/OFF Flow',
      ml: 'കാറ്റഗറികൾ ചേർക്കലും ജനറൽ കാറ്റഗറി ON/OFF ചെയ്യലും',
    },
    description: {
      en: 'Visual walkthrough of turning General Category ON/OFF, applying LP/UP/HS/HSS starter packs, and managing custom divisions.',
      ml: 'ജനറൽ കാറ്റഗറി ON/OFF ചെയ്യൽ, LP/UP/HS/HSS സ്റ്റാർട്ടർ പാക്ക് ചേർക്കൽ എന്നിവയുടെ വിഷ്വൽ ഗൈഡ്.',
    },
    topics: [
      { en: 'General Category ON/OFF', ml: 'ജനറൽ കാറ്റഗറി' },
      { en: 'Starter Packs', ml: 'സ്റ്റാർട്ടർ പാക്ക്' },
      { en: 'Archive & Delete', ml: 'ആർക്കൈവ് & ഡിലീറ്റ്' },
    ],
    videoUrl: '',
  },
  {
    id: 'vid-bulk-import',
    chapterId: 'bulk-import',
    role: 'admin',
    duration: '02:40',
    thumbnailUrl: '/images/howto/bulk-import.jpg',
    title: {
      en: 'Bulk Import from Excel (.xlsx), CSV & Google Sheets',
      ml: 'Excel, CSV, Google Sheets ബൾക്ക് ഇംപോർട്ട് ഫ്ലോ',
    },
    description: {
      en: 'Step-by-step screen flow: download templates, upload files or paste Google Sheets links, inspect validation, and commit.',
      ml: 'ടെംപ്ലേറ്റ് ഡൗൺലോഡ്, ഫയൽ അപ്‌ലോഡ്, വരി പരിശോധന, ഇംപോർട്ട് എന്നിവയുടെ ഘട്ടം ഘട്ടമായുള്ള ഫ്ലോ.',
    },
    topics: [
      { en: 'Excel & CSV Upload', ml: 'എക്സൽ അപ്‌ലോഡ്' },
      { en: 'Google Sheets Sync', ml: 'Google Sheets' },
      { en: 'Row Validation', ml: 'വരി പരിശോധന' },
    ],
    videoUrl: '',
  },
  {
    id: 'vid-schedule-conflicts',
    chapterId: 'scheduling',
    role: 'admin',
    duration: '02:30',
    thumbnailUrl: '/images/howto/schedule-conflicts.jpg',
    title: {
      en: 'Auto-Schedule, Venues & Clash-Free Conflict Manager',
      ml: 'ഓട്ടോ-ഷെഡ്യൂൾ, വേദികൾ & കോൺഫ്ലിക്റ്റ് മാനേജർ',
    },
    description: {
      en: 'Watch how to add/delete venues, build clash-free multi-stage timetables, and resolve candidate overlaps in one tap.',
      ml: 'വേദികൾ ചേർക്കാനും ക്ലാഷില്ലാത്ത ടൈംടേബിൾ നിർമ്മിക്കാനും തടസ്സങ്ങൾ നീക്കാനും പഠിക്കാം.',
    },
    topics: [
      { en: 'Venues Setup', ml: 'വേദികൾ' },
      { en: 'Auto-Schedule', ml: 'ഓട്ടോ-ഷെഡ്യൂൾ' },
      { en: 'Conflict Checker', ml: 'കോൺഫ്ലിക്റ്റ് ചെക്കർ' },
    ],
    videoUrl: '',
  },
  {
    id: 'vid-stage-judging',
    chapterId: 'judging',
    role: 'admin',
    duration: '02:35',
    thumbnailUrl: '/images/howto/digital-judging.jpg',
    title: {
      en: 'Event Day: Check-In, Code Letters & Digital Judging',
      ml: 'മത്സര ദിവസം: ചെക്ക്-ഇൻ, കോഡ് ലെറ്റർ, ഡിജിറ്റൽ ജഡ്ജിംഗ്',
    },
    description: {
      en: 'End-to-end event-day flow from green-room check-in and code letters to anonymous mobile judge scoring and approvals.',
      ml: 'ചെക്ക്-ഇൻ മുതൽ കോഡ് ലെറ്റർ ഷഫിളിംഗും ഡിജിറ്റൽ ജഡ്ജിംഗും മാർക്ക് അപ്രൂവലും വരെ.',
    },
    topics: [
      { en: 'Code Letters', ml: 'കോഡ് ലെറ്റർ' },
      { en: 'Judge Portal', ml: 'ജഡ്ജ് പോർട്ടൽ' },
      { en: 'Score Approvals', ml: 'മാർക്ക് അപ്രൂവൽ' },
    ],
    videoUrl: '',
  },
  {
    id: 'vid-appeals-verification',
    chapterId: 'verification-appeals',
    role: 'admin',
    duration: '02:00',
    thumbnailUrl: '/images/howto/digital-judging.jpg',
    title: {
      en: 'Appeals Management, Verifications & Grace Marks',
      ml: 'അപ്പീൽ മാനേജ്മെന്റും ഗ്രേസ് മാർക്കും',
    },
    description: {
      en: 'Handle Team Leader appeals transparently, issue jury verdicts, delete duplicates, and log grace marks cleanly.',
      ml: 'അപ്പീലുകൾ പരിശോധിച്ച് തീരുമാനമെടുക്കാനും ഗ്രേസ് മാർക്കുകൾ ചേർക്കാനുമുള്ള വിഷ്വൽ ഗൈഡ്.',
    },
    topics: [
      { en: 'Appeals Desk', ml: 'അപ്പീൽ ഡെസ്ക്' },
      { en: 'Grace Marks', ml: 'ഗ്രേസ് മാർക്ക്' },
    ],
    videoUrl: '',
  },
  {
    id: 'vid-docs-certificates',
    chapterId: 'documents-exports',
    role: 'admin',
    duration: '02:20',
    thumbnailUrl: '/images/howto/docs-certificates.jpg',
    title: {
      en: 'QR Certificates, ID Card Generator & Sheets Export',
      ml: 'QR സർട്ടിഫിക്കറ്റ്, ഐഡി കാർഡ് & എക്സൽ എക്സ്പോർട്ട്',
    },
    description: {
      en: 'Batch-print scannable QR certificates, generate role-based ID cards, and export clean Excel/CSV festival sheets.',
      ml: 'QR വെരിഫിക്കേഷൻ സർട്ടിഫിക്കറ്റുകളും ഐഡി കാർഡുകളും എക്സൽ റിപ്പോർട്ടുകളും പ്രിന്റ് ചെയ്യാം.',
    },
    topics: [
      { en: 'QR Certificates', ml: 'QR സർട്ടിഫിക്കറ്റ്' },
      { en: 'ID Cards', ml: 'ഐഡി കാർഡ്' },
      { en: 'Sheets Export', ml: 'എക്സൽ എക്സ്പോർട്ട്' },
    ],
    videoUrl: '',
  },
  {
    id: 'vid-leaderboard-posters',
    chapterId: 'public-portal',
    role: 'admin',
    duration: '02:10',
    thumbnailUrl: '/images/howto/public-portal.jpg',
    title: {
      en: 'Public Portal (festevent.com/festivalname), Posters & Gallery',
      ml: 'പബ്ലിക് വെബ്സൈറ്റ്, റിസൾട്ട് പോസ്റ്ററുകൾ & ഗാലറി',
    },
    description: {
      en: 'Publish live standings, toggle Suspense Mode, design congratulation posters, and share your public festival website.',
      ml: 'ലൈവ് ലീഡർബോർഡ്, വിജയികളുടെ പോസ്റ്ററുകൾ, ഫോട്ടോ ഗാലറി എന്നിവ പബ്ലിക് വെബ്സൈറ്റിൽ പ്രസിദ്ധീകരിക്കാം.',
    },
    topics: [
      { en: 'Public Website', ml: 'പബ്ലിക് വെബ്സൈറ്റ്' },
      { en: 'Poster Studio', ml: 'പോസ്റ്റർ സ്റ്റുഡിയോ' },
      { en: 'Suspense Mode', ml: 'സസ്പെൻസ് മോഡ്' },
    ],
    videoUrl: '',
  },
  {
    id: 'vid-team-leader',
    chapterId: 'team-portal',
    role: 'team',
    duration: '02:00',
    thumbnailUrl: '/images/howto/workspace-categories.jpg',
    title: {
      en: 'Team Leader Quickstart: Registration, Appeals & Live Results',
      ml: 'ടീം ലീഡർ ഗൈഡ്: രജിസ്ട്രേഷൻ മുതൽ റിസൾട്ട് വരെ',
    },
    description: {
      en: 'Complete Team Leader walkthrough for adding students, assigning programmes, tracking schedules, and filing appeals.',
      ml: 'ടീം ലീഡർമാർക്ക് വിദ്യാർത്ഥികളെ ചേർക്കാനും ഷെഡ്യൂളും റിസൾട്ടും അപ്പീലും കൈകാര്യം ചെയ്യാനുമുള്ള ഗൈഡ്.',
    },
    topics: [
      { en: 'Add Candidates', ml: 'മത്സരാർത്ഥികളെ ചേർക്കൽ' },
      { en: 'Live Schedule', ml: 'ലൈവ് ഷെഡ്യൂൾ' },
      { en: 'Submit Appeals', ml: 'അപ്പീൽ സമർപ്പിക്കൽ' },
    ],
    videoUrl: '',
  },
];

export function filterManualChapters(
  chapters: ManualChapter[],
  query: string,
  role: ManualRole,
  category: ManualCategory = 'all',
): ManualChapter[] {
  const normalizedQuery = query.trim().toLowerCase();
  return chapters.filter((chapter) => {
    if (role !== 'all' && chapter.role !== role) return false;
    if (category !== 'all' && chapter.category !== category) return false;
    if (!normalizedQuery) return true;
    const haystack = [
      chapter.title.en,
      chapter.title.ml,
      chapter.summary.en,
      chapter.summary.ml,
      chapter.badge.en,
      chapter.badge.ml,
      ...chapter.keywords,
      ...chapter.steps.flatMap((step) => [step.title.en, step.title.ml, step.description.en, step.description.ml]),
      ...chapter.flowFrames.flatMap((frame) => [frame.label.en, frame.label.ml, frame.narration.en, frame.narration.ml]),
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(normalizedQuery);
  });
}
