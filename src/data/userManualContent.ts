export type ManualLanguage = 'en' | 'ml';

export type ManualRole = 'all' | 'admin' | 'team';

export interface BilingualText {
  en: string;
  ml: string;
}

export interface ManualStep {
  title: BilingualText;
  description: BilingualText;
}

export interface ManualChapter {
  id: string;
  role: 'admin' | 'team';
  order: number;
  badge: BilingualText;
  title: BilingualText;
  summary: BilingualText;
  readMinutes: number;
  actionRoute?: string;
  actionLabel?: BilingualText;
  keywords: string[];
  steps: ManualStep[];
  proTip: BilingualText;
}

export interface VideoTutorialItem {
  id: string;
  chapterId: string;
  role: 'admin' | 'team';
  duration: string;
  title: BilingualText;
  description: BilingualText;
  topics: BilingualText[];
  videoUrl: string;
  isCustom?: boolean;
}

export const MANUAL_UI_COPY = {
  pageTitle: {
    en: 'How To & User Manual',
    ml: 'ഉപയോഗ സഹായിയും വീഡിയോ ട്യൂട്ടോറിയലുകളും',
  },
  pageSubtitle: {
    en: 'Step-by-step guides and video walkthroughs to run your festival smoothly from setup to live results.',
    ml: 'ഫെസ്റ്റിവൽ സജ്ജീകരണം മുതൽ ലൈവ് റിസൾട്ടുകൾ വരെ എളുപ്പത്തിൽ നിയന്ത്രിക്കാനുള്ള ലളിതമായ വഴികാട്ടിയും വീഡിയോ ക്ലാസുകളും.',
  },
  searchPlaceholder: {
    en: 'Search guides, categories, bulk import, judging…',
    ml: 'ഗൈഡുകൾ തിരയുക (കാറ്റഗറി, ബൾക്ക് ഇംപോർട്ട്, ജഡ്ജിംഗ്)…',
  },
  guidesTab: {
    en: 'User Manual',
    ml: 'യൂസർ മാനുവൽ',
  },
  videosTab: {
    en: 'Video Tutorials',
    ml: 'വീഡിയോ ട്യൂട്ടോറിയലുകൾ',
  },
  allRoles: {
    en: 'All Guides',
    ml: 'എല്ലാം',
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
    en: 'Watch Tutorial',
    ml: 'വീഡിയോ കാണുക',
  },
  openInteractiveWalkthrough: {
    en: 'View Guided Lesson',
    ml: 'ഗൈഡ് തുറക്കുക',
  },
  addCustomVideo: {
    en: 'Add Tutorial Video',
    ml: 'വീഡിയോ ചേർക്കുക',
  },
  noResultsTitle: {
    en: 'No matching guide found',
    ml: 'അനുയോജ്യമായ ഗൈഡ് കണ്ടെത്തിയില്ല',
  },
  noResultsBody: {
    en: 'Try searching for Categories, General, Import, Schedule, Judging, or Team Portal.',
    ml: 'കാറ്റഗറി, ജനറൽ, ഇംപോർട്ട്, ഷെഡ്യൂൾ, ജഡ്ജിംഗ് അല്ലെങ്കിൽ ടീം പോർട്ടൽ എന്ന് തിരഞ്ഞു നോക്കൂ.',
  },
  startTourButton: {
    en: 'Launch Interactive Screen Tour',
    ml: 'സ്ക്രീൻ ടൂർ തുടങ്ങുക',
  },
} as const;

export const USER_MANUAL_CHAPTERS: ManualChapter[] = [
  {
    id: 'getting-started',
    role: 'admin',
    order: 1,
    badge: { en: 'Start Here', ml: 'തുടക്കം' },
    title: {
      en: 'Festival Setup & Workspace Overview',
      ml: 'ഫെസ്റ്റിവൽ സജ്ജീകരണവും വർക്ക്സ്പേസും',
    },
    summary: {
      en: 'Activate your festival calendar, configure branding, and invite team admins in under 5 minutes.',
      ml: 'ഫെസ്റ്റിവൽ കലണ്ടർ സജീവമാക്കാനും ടീമുകളും അഡ്മിൻമാരും ചേർക്കാനും 5 മിനിറ്റിനുള്ളിൽ പഠിക്കാം.',
    },
    readMinutes: 2,
    actionRoute: '/(admin)/settings/calendar',
    actionLabel: { en: 'Open Festival Calendar', ml: 'ഫെസ്റ്റിവൽ കലണ്ടർ തുറക്കുക' },
    keywords: ['setup', 'start', 'calendar', 'festival', 'tenant', 'admin', 'തുടക്കം', 'കലണ്ടർ'],
    steps: [
      {
        title: {
          en: '1. Activate your Festival in Festival Calendar',
          ml: '1. ഫെസ്റ്റിവൽ കലണ്ടറിൽ ഫെസ്റ്റിവൽ സജീവമാക്കുക',
        },
        description: {
          en: 'Go to Festival Settings → Festival Calendar. Confirm the active festival name, event dates, and branding details.',
          ml: 'Festival Settings → Festival Calendar തുറക്കുക. നിങ്ങളുടെ ഫെസ്റ്റിവലിന്റെ പേരും തീയതിയും സജീവമാണെന്ന് ഉറപ്പാക്കുക.',
        },
      },
      {
        title: {
          en: '2. Create Teams / Units',
          ml: '2. ടീമുകൾ / യൂണിറ്റുകൾ ചേർക്കുക',
        },
        description: {
          en: 'Open Teams from the left sidebar to add schools, colleges, sectors, or houses participating in the event.',
          ml: 'ഇടത് മെനുവിലെ Teams തുറന്ന് മത്സരിക്കുന്ന സ്കൂളുകൾ, കോളേജുകൾ, യൂണിറ്റുകൾ അല്ലെങ്കിൽ ഹൗസുകൾ ചേർക്കുക.',
        },
      },
      {
        title: {
          en: '3. Configure Categories & Items before Registration',
          ml: '3. രജിസ്ട്രേഷന് മുമ്പ് കാറ്റഗറികളും ഇനങ്ങളും സജ്ജീകരിക്കുക',
        },
        description: {
          en: 'Set up your age/division categories first, then activate competition items and points rules so Team Leaders see the right list immediately.',
          ml: 'ആദ്യം കാറ്റഗറികൾ ചേർക്കുക, ശേഷം മത്സര ഇനങ്ങളും പോയിന്റ് നിയമങ്ങളും സജ്ജീകരിച്ചാൽ ടീം ലീഡർമാർക്ക് കൃത്യമായ ലിസ്റ്റ് ലഭിക്കും.',
        },
      },
    ],
    proTip: {
      en: 'Use the "?" Tool Flow Tour button at the bottom of the sidebar anytime to spotlight buttons on your current screen.',
      ml: 'ഏത് പേജിലും സൈഡ്ബാറിലെ "?" ടൂർ ബട്ടൺ അമർത്തിയാൽ ആ സ്ക്രീനിലെ ഓരോ ഓപ്ഷനും പരിചയപ്പെടാം.',
    },
  },
  {
    id: 'categories',
    role: 'admin',
    order: 2,
    badge: { en: 'Essential', ml: 'അത്യാവശ്യം' },
    title: {
      en: 'How to Add Categories & Toggle General Category (GN)',
      ml: 'കാറ്റഗറികൾ ചേർക്കുന്നതും ജനറൽ കാറ്റഗറി ON/OFF ചെയ്യുന്നതും',
    },
    summary: {
      en: 'Create LP, UP, HS, HSS, Junior, Senior, or custom divisions and control open General Category items cleanly.',
      ml: 'LP, UP, HS, HSS, ജൂനിയർ, സീനിയർ തുടങ്ങിയ കാറ്റഗറികൾ ചേർക്കാനും ജനറൽ കാറ്റഗറി (GN) നിയന്ത്രിക്കാനും.',
    },
    readMinutes: 2,
    actionRoute: '/(admin)/settings/categories',
    actionLabel: { en: 'Open Categories Settings', ml: 'കാറ്റഗറി സെറ്റിംഗ്സ് തുറക്കുക' },
    keywords: ['category', 'categories', 'general', 'gn', 'lp', 'up', 'hs', 'hss', 'junior', 'senior', 'കാറ്റഗറി', 'ജനറൽ'],
    steps: [
      {
        title: {
          en: '1. Open Festival Settings → Categories',
          ml: '1. Festival Settings → Categories തുറക്കുക',
        },
        description: {
          en: 'Click Festival Settings in the sidebar and choose Categories. You will see the General Category (GN) control at the top.',
          ml: 'സൈഡ്ബാറിലെ Festival Settings-ൽ നിന്ന് Categories തിരഞ്ഞെടുക്കുക. മുകളിലായി General Category (GN) കൺട്രോൾ കാണാം.',
        },
      },
      {
        title: {
          en: '2. Turn General Category (GN) ON or OFF',
          ml: '2. ജനറൽ കാറ്റഗറി (GN) ON അല്ലെങ്കിൽ OFF ചെയ്യുക',
        },
        description: {
          en: 'Flip the General Category switch ON (or click "Turn General ON") to enable cross-category open events immediately. Turning it OFF asks for inline confirmation and keeps all past registrations and results safe.',
          ml: 'എല്ലാ കാറ്റഗറിയിലെയും വിദ്യാർത്ഥികൾക്ക് ഒരുമിച്ച് പങ്കെടുക്കാവുന്ന പൊതു ഇനങ്ങൾക്കായി General Category സ്വിച്ച് ON ആക്കുക. OFF ആക്കുമ്പോൾ പഴയ രജിസ്ട്രേഷനുകളോ റിസൾട്ടുകളോ നഷ്ടമാകില്ല.',
        },
      },
      {
        title: {
          en: '3. Use Quick Starter Packs or Add a Custom Category',
          ml: '3. ക്വിക്ക് സ്റ്റാർട്ടർ പാക്ക് അല്ലെങ്കിൽ പുതിയ കാറ്റഗറി ചേർക്കുക',
        },
        description: {
          en: 'Tap a Quick Starter Pack (such as School / Sahithyolsav: LP, UP, HS, HSS) to add all standard groups in one click — or enter any Category Name and let Festevent auto-fill its code and display order.',
          ml: 'LP, UP, HS, HSS പോലുള്ള കാറ്റഗറികൾ ഒറ്റ ക്ലിക്കിൽ ചേർക്കാൻ Quick Starter Pack ഉപയോഗിക്കുക; അല്ലെങ്കിൽ Add New Category-ൽ പേര് നൽകിയാൽ കോഡ് തനിയെ തയ്യാറാകും.',
        },
      },
      {
        title: {
          en: '4. Edit, Archive, or Delete Unused Categories',
          ml: '4. എഡിറ്റ്, ആർക്കൈവ് അല്ലെങ്കിൽ ഡിലീറ്റ് ചെയ്യുക',
        },
        description: {
          en: 'Click the Pencil icon to rename or reorder a category. Use Archive to hide a category for new entries while keeping history, or Trash + Confirm Delete to remove an unused category.',
          ml: 'പേര് മാറ്റാൻ പെൻസിൽ ഐക്കൺ ഉപയോഗിക്കുക. പഴയ ഡാറ്റ നഷ്ടപ്പെടാതെ മറയ്ക്കാൻ Archive ചെയ്യാം; ഉപയോഗിക്കാത്ത കാറ്റഗറി മാത്രം Delete ചെയ്യാം.',
        },
      },
    ],
    proTip: {
      en: 'Keep category codes short and simple (like lp, up, hs, hss, gn) — these exact codes make Excel & Google Sheets bulk imports effortless.',
      ml: 'കാറ്റഗറി കോഡുകൾ ചെറുതായി (lp, up, hs, hss, gn) നൽകിയാൽ Excel / Google Sheets ബൾക്ക് ഇംപോർട്ട് വളരെ വേഗത്തിൽ ചെയ്യാം.',
    },
  },
  {
    id: 'bulk-import',
    role: 'admin',
    order: 3,
    badge: { en: 'Time Saver', ml: 'സമയം ലാഭിക്കാം' },
    title: {
      en: 'Bulk Import via Excel, CSV, or Google Sheets',
      ml: 'Excel, CSV, Google Sheets വഴി ബൾക്ക് ഇംപോർട്ട്',
    },
    summary: {
      en: 'Upload hundreds of Participants, Items, Venues, or Schedules in seconds using downloadable templates.',
      ml: 'നൂറുകണക്കിന് മത്സരാർത്ഥികൾ, ഇനങ്ങൾ, വേദികൾ, ഷെഡ്യൂളുകൾ എന്നിവ നിമിഷങ്ങൾക്കകം അപ്‌ലോഡ് ചെയ്യാം.',
    },
    readMinutes: 3,
    actionRoute: '/(admin)/bulk-import',
    actionLabel: { en: 'Open Bulk Import Center', ml: 'ബൾക്ക് ഇംപോർട്ട് തുറക്കുക' },
    keywords: ['import', 'bulk', 'csv', 'excel', 'xlsx', 'google sheet', 'template', 'ബൾക്ക്', 'ഇംപോർട്ട്', 'എക്സൽ'],
    steps: [
      {
        title: {
          en: '1. Choose Dataset & Download Template',
          ml: '1. വിഭാഗം തിരഞ്ഞെടുത്ത് ടെംപ്ലേറ്റ് ഡൗൺലോഡ് ചെയ്യുക',
        },
        description: {
          en: 'Open Bulk Import from the sidebar, choose Participants, Items, Venues, or Schedules, and download the ready-made Excel (.xlsx) or CSV template.',
          ml: 'സൈഡ്ബാറിലെ Bulk Import തുറന്ന് Participants, Items, Venues, അല്ലെങ്കിൽ Schedules തിരഞ്ഞെടുത്ത് .xlsx / .csv ടെംപ്ലേറ്റ് ഡൗൺലോഡ് ചെയ്യുക.',
        },
      },
      {
        title: {
          en: '2. Upload File or Paste a Shared Google Sheet Link',
          ml: '2. ഫയൽ അപ്‌ലോഡ് ചെയ്യുക അല്ലെങ്കിൽ Google Sheet ലിങ്ക് നൽകുക',
        },
        description: {
          en: 'Fill in the template rows and either upload the file directly OR paste a public/shared Google Sheet URL ("Anyone with the link can view").',
          ml: 'ടെംപ്ലേറ്റിൽ വിവരങ്ങൾ ചേർത്ത ശേഷം ഫയൽ അപ്‌ലോഡ് ചെയ്യുകയോ "Anyone with the link" ആക്കിയ Google Sheet ലിങ്ക് പേസ്റ്റ് ചെയ്യുകയോ ചെയ്യുക.',
        },
      },
      {
        title: {
          en: '3. Review Validation Preview & Import',
          ml: '3. പ്രിവ്യൂ പരിശോധിച്ച് ഇംപോർട്ട് ചെയ്യുക',
        },
        description: {
          en: 'Check the live row summary to fix any missing fields before clicking Run Import. Duplicate entries are handled safely.',
          ml: 'പിഴവുകൾ ഉണ്ടെങ്കിൽ പ്രിവ്യൂവിൽ തിരുത്തിയ ശേഷം Run Import ക്ലിക്ക് ചെയ്യുക.',
        },
      },
    ],
    proTip: {
      en: 'Import Teams and Categories first, then Items and Venues, and finally Participants and Schedules for clean automatic matching.',
      ml: 'ആദ്യം ടീമുകളും കാറ്റഗറികളും, തുടർന്ന് ഇനങ്ങളും വേദികളും, അവസാനം മത്സരാർത്ഥികളും ഷെഡ്യൂളും ഇംപോർട്ട് ചെയ്യുന്നതാണ് ഏറ്റവും ഉചിതം.',
    },
  },
  {
    id: 'items-points',
    role: 'admin',
    order: 4,
    badge: { en: 'Configuration', ml: 'ക്രമീകരണം' },
    title: {
      en: 'Item Activation, Chest Numbers & Points Rules',
      ml: 'മത്സര ഇനങ്ങൾ, ചെസ്റ്റ് നമ്പർ, പോയിന്റ് നിയമങ്ങൾ',
    },
    summary: {
      en: 'Select active competitions, configure grade/rank points (A+, A, B, 1st, 2nd, 3rd), and generate chest cards.',
      ml: 'മത്സര ഇനങ്ങൾ സജീവമാക്കാനും ഗ്രേഡ്/റാങ്ക് പോയിന്റുകളും ചെസ്റ്റ് നമ്പറുകളും തയ്യാറാക്കാനും.',
    },
    readMinutes: 3,
    actionRoute: '/(admin)/settings/items',
    actionLabel: { en: 'Open Item Activation', ml: 'ഐറ്റം ആക്ടിവേഷൻ തുറക്കുക' },
    keywords: ['items', 'programs', 'points', 'grading', 'chest', 'a+', 'rank', 'ഇനങ്ങൾ', 'പോയിന്റ്', 'ചെസ്റ്റ്'],
    steps: [
      {
        title: {
          en: '1. Activate Competition Items',
          ml: '1. മത്സര ഇനങ്ങൾ സജീവമാക്കുക',
        },
        description: {
          en: 'Open Festival Settings → Item Activation to enable handbook items or add custom individual/group competitions.',
          ml: 'Festival Settings → Item Activation വഴി ആവശ്യമുള്ള മത്സര ഇനങ്ങൾ തിരഞ്ഞെടുക്കുകയോ പുതിയവ ചേർക്കുകയോ ചെയ്യുക.',
        },
      },
      {
        title: {
          en: '2. Configure Points & Grading',
          ml: '2. പോയിന്റുകളും ഗ്രേഡുകളും നിശ്ചയിക്കുക',
        },
        description: {
          en: 'Visit Festival Settings → Points & Grading to set default individual/group points for ranks and grades, plus special boost items.',
          ml: 'Points & Grading പേജിൽ വ്യക്തിഗത/ഗ്രൂപ്പ് ഇനങ്ങളുടെ 1, 2, 3 സ്ഥാനങ്ങൾക്കും A+, A, B ഗ്രേഡുകൾക്കും പോയിന്റുകൾ നൽകുക.',
        },
      },
      {
        title: {
          en: '3. Generate Chest Numbers & Printable Cards',
          ml: '3. ചെസ്റ്റ് നമ്പറുകളും കാർഡുകളും പ്രിന്റ് ചെയ്യുക',
        },
        description: {
          en: 'After participant registration closes, open Participants → Chest Numbers to assign clean category-wise numbers and print chest cards.',
          ml: 'രജിസ്ട്രേഷൻ പൂർത്തിയായാൽ Participants → Chest Numbers വഴി ഓരോ കാറ്റഗറിക്കും ചെസ്റ്റ് നമ്പർ നൽകി കാർഡുകൾ പ്രിന്റ് ചെയ്യാം.',
        },
      },
    ],
    proTip: {
      en: 'Save your Points & Grading rules before publishing results so unit totals and Kalaprathibha/Kalathilakam rankings calculate automatically.',
      ml: 'റിസൾട്ട് പ്രസിദ്ധീകരിക്കുന്നതിന് മുമ്പ് Points & Grading സേവ് ചെയ്താൽ ടീം പോയിന്റുകളും വ്യക്തിഗത ചാമ്പ്യൻഷിപ്പും തനിയെ കണക്കാക്കും.',
    },
  },
  {
    id: 'scheduling',
    role: 'admin',
    order: 5,
    badge: { en: 'Event Day', ml: 'മത്സര ദിവസം' },
    title: {
      en: 'Venues, Schedules, Check-In & Code Letters',
      ml: 'വേദികൾ, ഷെഡ്യൂൾ, ചെക്ക്-ഇൻ, കോഡ് ലെറ്റർ',
    },
    summary: {
      en: 'Assign stages and time slots, report participants at the green room, and generate unbiased code letters.',
      ml: 'സ്റ്റേജുകളും സമയവും നിശ്ചയിക്കാനും ഗ്രീൻ റൂം റിപ്പോർട്ടിംഗും കോഡ് ലെറ്റർ നൽകലും നടത്താനും.',
    },
    readMinutes: 3,
    actionRoute: '/(admin)/schedule',
    actionLabel: { en: 'Open Schedules', ml: 'ഷെഡ്യൂൾ തുറക്കുക' },
    keywords: ['schedule', 'venue', 'stage', 'check-in', 'code letter', 'ഷെഡ്യൂൾ', 'സ്റ്റേജ്', 'കോഡ് ലെറ്റർ'],
    steps: [
      {
        title: {
          en: '1. Create Venues (Stages)',
          ml: '1. വേദികൾ (സ്റ്റേജുകൾ) ചേർക്കുക',
        },
        description: {
          en: 'Go to Schedules → Venues to add Stage 1, Stage 2, Auditorium, or off-stage rooms.',
          ml: 'Schedules → Venues തുറന്ന് Stage 1, Stage 2 തുടങ്ങിയ വേദികളുടെ പേര് ചേർക്കുക.',
        },
      },
      {
        title: {
          en: '2. Schedule Competitions',
          ml: '2. മത്സരങ്ങൾ ഷെഡ്യൂൾ ചെയ്യുക',
        },
        description: {
          en: 'Assign each active item to a stage, date, and start time so teams and stage managers see the live timeline.',
          ml: 'ഓരോ ഇനത്തിനും വേദിയും സമയവും നിശ്ചയിക്കുക. ഇത് ടീം പോർട്ടലിലും സ്റ്റേജ് മാനേജ്മെന്റിലും തത്സമയം കാണാം.',
        },
      },
      {
        title: {
          en: '3. Participant Check-In & Code Letters',
          ml: '3. ചെക്ക്-ഇൻ ചെയ്ത് കോഡ് ലെറ്റർ നൽകുക',
        },
        description: {
          en: 'Open a scheduled item → Check-In to mark present participants, then open Code Letters to shuffle and lock unbiased A, B, C codes for judges.',
          ml: 'മത്സരം തുടങ്ങുന്നതിന് മുമ്പ് ഹാജരായവരെ Check-In ചെയ്ത് Code Letters ലോക്ക് ചെയ്താൽ ജഡ്ജിമാർക്ക് നിഷ്പക്ഷമായി മാർക്ക് ഇടാം.',
        },
      },
    ],
    proTip: {
      en: 'Lock Code Letters only after all reporting participants have checked in so late arrivals do not disrupt the code order.',
      ml: 'എല്ലാ മത്സരാർത്ഥികളും റിപ്പോർട്ട് ചെയ്ത ശേഷം മാത്രം Code Letters ലോക്ക് ചെയ്യുക.',
    },
  },
  {
    id: 'judging',
    role: 'admin',
    order: 6,
    badge: { en: 'Scoring', ml: 'വിധിനിർണ്ണയം' },
    title: {
      en: 'Digital Judging & Mark Approval Workflow',
      ml: 'ഡിജിറ്റൽ ജഡ്ജിംഗും മാർക്ക് അപ്രൂവലും',
    },
    summary: {
      en: 'Give judges mobile scoring access using Code Letters and verify submissions before publishing results.',
      ml: 'ജഡ്ജിമാർക്ക് മൊബൈലിൽ കോഡ് ലെറ്റർ വഴി മാർക്ക് രേഖപ്പെടുത്താനും അഡ്മിൻ അംഗീകരിക്കാനുമുള്ള രീതി.',
    },
    readMinutes: 2,
    actionRoute: '/(admin)/judges',
    actionLabel: { en: 'Open Judge Management', ml: 'ജഡ്ജ് മാനേജ്മെന്റ് തുറക്കുക' },
    keywords: ['judge', 'judging', 'marks', 'approval', 'score', 'grace marks', 'ജഡ്ജ്', 'മാർക്ക്'],
    steps: [
      {
        title: {
          en: '1. Create Judge Accounts & Assign Items',
          ml: '1. ജഡ്ജ് അക്കൗണ്ട് ഉണ്ടാക്കി ഇനങ്ങൾ നൽകുക',
        },
        description: {
          en: 'Open Judge Management to create judge logins and assign them to specific scheduled competitions.',
          ml: 'Judge Management തുറന്ന് ജഡ്ജിമാർക്ക് ലോഗിൻ തയ്യാറാക്കി അതാത് മത്സരങ്ങൾ അസൈൻ ചെയ്യുക.',
        },
      },
      {
        title: {
          en: '2. Judges Score via Judge Portal',
          ml: '2. ജഡ്ജ് പോർട്ടലിൽ മാർക്ക് രേഖപ്പെടുത്തൽ',
        },
        description: {
          en: 'Judges open the Judge Portal on any phone or tablet, see only anonymous Code Letters, enter criteria marks, and submit.',
          ml: 'ജഡ്ജിമാർ ഫോണിലോ ടാബിലോ Judge Portal തുറന്ന് കോഡ് ലെറ്റർ അടിസ്ഥാനത്തിൽ മാർക്ക് നൽകി സബ്മിറ്റ് ചെയ്യുന്നു.',
        },
      },
      {
        title: {
          en: '3. Review & Approve Marks',
          ml: '3. മാർക്കുകൾ പരിശോധിച്ച് അപ്രൂവ് ചെയ്യുക',
        },
        description: {
          en: 'Admins receive an approval badge in Judge Management → Approvals. Inspect judge totals and approve to lock the official item result.',
          ml: 'Judge Management → Approvals വഴി മാർക്കുകൾ പരിശോധിച്ച് അപ്രൂവ് ചെയ്യുന്നതോടെ ഔദ്യോഗിക ഫലം തയ്യാറാകും.',
        },
      },
    ],
    proTip: {
      en: 'Need to award appeal or grace points? Use Grace Marks in the sidebar — every adjustment is automatically recorded in the audit trail.',
      ml: 'അപ്പീൽ അല്ലെങ്കിൽ ഗ്രേസ് മാർക്ക് നൽകാൻ സൈഡ്ബാറിലെ Grace Marks ഉപയോഗിക്കുക.',
    },
  },
  {
    id: 'leaderboard',
    role: 'admin',
    order: 7,
    badge: { en: 'Live Results', ml: 'ലൈവ് റിസൾട്ട്' },
    title: {
      en: 'Leaderboards, Live Publishing & Poster Studio',
      ml: 'ലീഡർബോർഡ്, ലൈവ് പബ്ലിഷിംഗ്, പോസ്റ്റർ സ്റ്റുഡിയോ',
    },
    summary: {
      en: 'Publish verified rankings to the public portal and export share-ready result posters in one click.',
      ml: 'റിസൾട്ടുകൾ പൊതു പോർട്ടലിൽ തത്സമയം പ്രസിദ്ധീകരിക്കാനും ആകർഷകമായ റിസൾട്ട് പോസ്റ്ററുകൾ നിർമ്മിക്കാനും.',
    },
    readMinutes: 2,
    actionRoute: '/(admin)/settings/leaderboard/controls',
    actionLabel: { en: 'Open Leaderboard Controls', ml: 'ലീഡർബോർഡ് കൺട്രോൾസ് തുറക്കുക' },
    keywords: ['leaderboard', 'results', 'poster', 'ranking', 'publish', 'ലീഡർബോർഡ്', 'റിസൾട്ട്', 'പോസ്റ്റർ'],
    steps: [
      {
        title: {
          en: '1. Control Public Visibility',
          ml: '1. പബ്ലിക് വിസിബിലിറ്റി നിയന്ത്രിക്കുക',
        },
        description: {
          en: 'Open Leaderboard Management → Leaderboard Controls to decide whether unit rankings, individual rankings, and item results are visible publicly.',
          ml: 'Leaderboard Controls വഴി ടീം പോയിന്റുകളും വ്യക്തിഗത റിസൾട്ടുകളും പൊതുജനങ്ങൾക്ക് എപ്പോൾ കാണിക്കണമെന്ന് നിയന്ത്രിക്കാം.',
        },
      },
      {
        title: {
          en: '2. Create Instant Result Posters',
          ml: '2. റിസൾട്ട് പോസ്റ്ററുകൾ തയ്യാറാക്കുക',
        },
        description: {
          en: 'Open Poster Studio to generate clean social-media-ready winner posters with participant photos, grades, and team names automatically.',
          ml: 'Poster Studio തുറന്നാൽ വിജയികളുടെ പേരും ടീമും ഗ്രേഡും അടങ്ങിയ മനോഹരമായ പോസ്റ്ററുകൾ ഒറ്റ ക്ലിക്കിൽ ഡൗൺലോഡ് ചെയ്യാം.',
        },
      },
    ],
    proTip: {
      en: 'During the final 2 hours of a close contest, you can pause public leaderboard updates ("Suspense Mode") while continuing to approve results backstage.',
      ml: 'അവസാന ഘട്ടത്തിൽ സസ്പെൻസ് നിലനിർത്താൻ Leaderboard Controls-ൽ പബ്ലിക് അപ്ഡേറ്റ് താൽക്കാലികമായി നിർത്തിവയ്ക്കാം.',
    },
  },
  {
    id: 'team-portal',
    role: 'team',
    order: 8,
    badge: { en: 'Team Guide', ml: 'ടീം ഗൈഡ്' },
    title: {
      en: 'Team Leader Portal: Registering Participants & Tracking Results',
      ml: 'ടീം ലീഡർ പോർട്ടൽ: രജിസ്ട്രേഷനും റിസൾട്ട് പരിശോധനയും',
    },
    summary: {
      en: 'Everything Team Leaders need to register students, assign programs, monitor schedules, and check unit standings.',
      ml: 'ടീം ലീഡർമാർക്ക് മത്സരാർത്ഥികളെ ചേർക്കാനും ഇനങ്ങൾ നൽകാനും ഷെഡ്യൂളും റിസൾട്ടും കാണാനുമുള്ള ഗൈഡ്.',
    },
    readMinutes: 2,
    actionRoute: '/(admin)/team-leaders',
    actionLabel: { en: 'Team Leader Management', ml: 'ടീം ലീഡർ മാനേജ്മെന്റ്' },
    keywords: ['team', 'leader', 'register', 'participants', 'portal', 'ടീം', 'ലീഡർ', 'രജിസ്ട്രേഷൻ'],
    steps: [
      {
        title: {
          en: '1. Sign in with Team Leader Credentials',
          ml: '1. ടീം ലീഡർ ലോഗിൻ ചെയ്യുക',
        },
        description: {
          en: 'Use the Team Portal link and login provided by your Festival Admin. Update your password from Team Profile if prompted.',
          ml: 'അഡ്മിൻ നൽകിയ യൂസർനെയിമും പാസ്‌വേഡും ഉപയോഗിച്ച് ടീം പോർട്ടലിൽ ലോഗിൻ ചെയ്യുക.',
        },
      },
      {
        title: {
          en: '2. Add Participants & Assign Programs',
          ml: '2. മത്സരാർത്ഥികളെയും ഇനങ്ങളും ചേർക്കുക',
        },
        description: {
          en: 'Open Participants to register your unit members under their right Category, then open Programs to assign individual and group competitions.',
          ml: 'Participants വിഭാഗത്തിൽ ശരിയായ കാറ്റഗറി തിരഞ്ഞെടുത്ത് വിദ്യാർത്ഥികളെ ചേർക്കുക. തുടർന്ന് Programs-ൽ മത്സര ഇനങ്ങൾ നൽകുക.',
        },
      },
      {
        title: {
          en: '3. Follow Live Schedules, Announcements & Results',
          ml: '3. ഷെഡ്യൂൾ, അറിയിപ്പുകൾ, റിസൾട്ട് എന്നിവ കാണുക',
        },
        description: {
          en: 'Check Schedule for stage timings, Announcements for urgent green-room calls, and Results for your team’s latest points and grades.',
          ml: 'വേദി സമയങ്ങൾ Schedule-ലും അടിയന്തര അറിയിപ്പുകൾ Announcements-ലും ടീം പോയിന്റുകൾ Results-ലും തത്സമയം കാണാം.',
        },
      },
    ],
    proTip: {
      en: 'Double-check every participant’s category before the registration lock deadline so their chest numbers generate accurately.',
      ml: 'രജിസ്ട്രേഷൻ അവസാനിക്കുന്നതിന് മുമ്പ് എല്ലാ മത്സരാർത്ഥികളുടെയും കാറ്റഗറി ശരിയാണെന്ന് ഉറപ്പുവരുത്തുക.',
    },
  },
];

export const DEFAULT_VIDEO_TUTORIALS: VideoTutorialItem[] = [
  {
    id: 'vid-categories-general',
    chapterId: 'categories',
    role: 'admin',
    duration: '03:15',
    title: {
      en: 'Adding Categories & Using General Category (GN)',
      ml: 'കാറ്റഗറികൾ ചേർക്കുന്നതും ജനറൽ കാറ്റഗറി ഉപയോഗിക്കുന്നതും',
    },
    description: {
      en: 'Complete walkthrough of turning General Category ON/OFF, applying LP/UP/HS/HSS starter packs, and managing custom categories.',
      ml: 'ജനറൽ കാറ്റഗറി ON/OFF ചെയ്യൽ, LP/UP/HS/HSS സ്റ്റാർട്ടർ പാക്ക് ചേർക്കൽ, പുതിയ കാറ്റഗറി നിർമ്മാണം എന്നിവയുടെ വീഡിയോ ക്ലാസ്.',
    },
    topics: [
      { en: 'General Category ON/OFF', ml: 'ജനറൽ കാറ്റഗറി ON/OFF' },
      { en: 'Quick Preset Packs', ml: 'ക്വിക്ക് പ്രീസെറ്റ് പാക്ക്' },
      { en: 'Archive vs Delete', ml: 'ആർക്കൈവ് & ഡിലീറ്റ്' },
    ],
    videoUrl: '',
  },
  {
    id: 'vid-bulk-import',
    chapterId: 'bulk-import',
    role: 'admin',
    duration: '04:20',
    title: {
      en: 'Bulk Import from Google Sheets, Excel & CSV',
      ml: 'Google Sheets, Excel, CSV ബൾക്ക് ഇംപോർട്ട്',
    },
    description: {
      en: 'How to download templates, share a Google Sheet cleanly, preview rows, and import Participants, Items, Venues, and Schedules.',
      ml: 'ടെംപ്ലേറ്റ് ഡൗൺലോഡ് ചെയ്ത് Google Sheet ലിങ്ക് അല്ലെങ്കിൽ Excel വഴി ഡാറ്റ വേഗത്തിൽ അപ്‌ലോഡ് ചെയ്യുന്ന വിധം.',
    },
    topics: [
      { en: 'Template Download', ml: 'ടെംപ്ലേറ്റ് ഡൗൺലോഡ്' },
      { en: 'Google Sheet Share Link', ml: 'Google Sheet ലിങ്ക്' },
      { en: 'Row Validation', ml: 'പിഴവുകൾ പരിശോധിക്കൽ' },
    ],
    videoUrl: '',
  },
  {
    id: 'vid-stage-judging',
    chapterId: 'judging',
    role: 'admin',
    duration: '05:10',
    title: {
      en: 'Event Day: Check-In, Code Letters & Digital Judging',
      ml: 'മത്സര ദിവസം: ചെക്ക്-ഇൻ, കോഡ് ലെറ്റർ, ഡിജിറ്റൽ ജഡ്ജിംഗ്',
    },
    description: {
      en: 'Run your stage smoothly from participant reporting and unbiased code-letter shuffling to judge mark approvals.',
      ml: 'മത്സരാർത്ഥികളുടെ റിപ്പോർട്ടിംഗ് മുതൽ കോഡ് ലെറ്റർ നൽകലും ജഡ്ജിമാരുടെ മാർക്ക് അപ്രൂവലും വരെ.',
    },
    topics: [
      { en: 'Green Room Check-In', ml: 'ചെക്ക്-ഇൻ' },
      { en: 'Code Letters', ml: 'കോഡ് ലെറ്റർ' },
      { en: 'Judge Approvals', ml: 'മാർക്ക് അപ്രൂവൽ' },
    ],
    videoUrl: '',
  },
  {
    id: 'vid-leaderboard-posters',
    chapterId: 'leaderboard',
    role: 'admin',
    duration: '02:50',
    title: {
      en: 'Live Leaderboard Controls & Instant Result Posters',
      ml: 'ലൈവ് ലീഡർബോർഡും റിസൾട്ട് പോസ്റ്റർ സ്റ്റുഡിയോയും',
    },
    description: {
      en: 'Publish verified scores to the public site, manage suspense mode, and export social-ready winner posters.',
      ml: 'റിസൾട്ടുകൾ ലൈവായി പ്രസിദ്ധീകരിക്കാനും വിജയികളുടെ പോസ്റ്ററുകൾ തയ്യാറാക്കാനും പഠിക്കാം.',
    },
    topics: [
      { en: 'Leaderboard Controls', ml: 'ലീഡർബോർഡ് കൺട്രോൾ' },
      { en: 'Poster Studio', ml: 'പോസ്റ്റർ സ്റ്റുഡിയോ' },
    ],
    videoUrl: '',
  },
  {
    id: 'vid-team-leader',
    chapterId: 'team-portal',
    role: 'team',
    duration: '03:40',
    title: {
      en: 'Team Leader Quickstart: Registration to Results',
      ml: 'ടീം ലീഡർ ഗൈഡ്: രജിസ്ട്രേഷൻ മുതൽ റിസൾട്ട് വരെ',
    },
    description: {
      en: 'A simple walkthrough for Team Leaders on adding participants, assigning competition items, and tracking stage timings.',
      ml: 'ടീം ലീഡർമാർക്ക് മത്സരാർത്ഥികളെ ചേർക്കാനും ഇനങ്ങൾ നൽകാനും ഷെഡ്യൂൾ കാണാനുമുള്ള ലളിതമായ വീഡിയോ.',
    },
    topics: [
      { en: 'Add Participants', ml: 'മത്സരാർത്ഥികളെ ചേർക്കൽ' },
      { en: 'Program Limits', ml: 'മത്സര പരിധി' },
      { en: 'Live Schedule', ml: 'ലൈവ് ഷെഡ്യൂൾ' },
    ],
    videoUrl: '',
  },
];

export function filterManualChapters(
  chapters: ManualChapter[],
  query: string,
  role: ManualRole,
): ManualChapter[] {
  const normalizedQuery = query.trim().toLowerCase();
  return chapters.filter((chapter) => {
    if (role !== 'all' && chapter.role !== role) return false;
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
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(normalizedQuery);
  });
}
