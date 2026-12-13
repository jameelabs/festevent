export interface ToolTourEntry {
  title: string;
  description: string;
  category?: string;
  shortcut?: string;
}

const TOOL_TOUR_DICTIONARY: Record<string, ToolTourEntry> = {
  // Navigation & Workspaces
  'dashboard': {
    title: 'Festival Dashboard',
    description: 'Overview of live registration counts, schedule progress, published results, and top houses.',
    category: 'Workspace',
    shortcut: 'G D',
  },
  'festevent dashboard': {
    title: 'Festevent Workspace',
    description: 'Return to the main Festival Command Center powered by JAMEE Labs.',
    category: 'Workspace',
  },
  'home': {
    title: 'Home Overview',
    description: 'Jump back to your festival snapshot with KPI cards and recent activity.',
    category: 'Workspace',
  },
  'participants': {
    title: 'Participants Directory',
    description: 'Manage registered contestants, chest numbers, houses/units, and competition categories.',
    category: 'Contestants',
    shortcut: 'G P',
  },
  'programs': {
    title: 'Programs Catalog',
    description: 'Create and edit stage or off-stage competition items, age divisions, and team limits.',
    category: 'Programs',
    shortcut: 'G I',
  },
  'schedules': {
    title: 'Event Schedules',
    description: 'Assign dates, time slots, and venues to festival programs and publish stage timetables.',
    category: 'Operations',
    shortcut: 'G S',
  },
  'schedule': {
    title: 'Event Schedule',
    description: 'Review chronological program time slots, rooms, and stage assignments.',
    category: 'Operations',
  },
  'stage management': {
    title: 'Stage Operations Console',
    description: 'Control live venue status, contestant check-in, green-room call sheets, and stage completions.',
    category: 'Live Stage',
  },
  'stage': {
    title: 'Stage Operations',
    description: 'Monitor live venue call lists and mark items active or completed.',
    category: 'Live Stage',
  },
  'judge management': {
    title: 'Judge Management & Scoring',
    description: 'Generate evaluator access tokens, set PINs, review submitted scoresheets, and handle unlock requests.',
    category: 'Jury',
  },
  'open judge portal': {
    title: 'Launch Judge Desk',
    description: 'Open the dedicated Judge Portal interface to enter or test blind token/PIN scoring.',
    category: 'Jury',
  },
  'smart announcer': {
    title: 'Smart Announcer Booth',
    description: 'Generate AI-ready call scripts, stage cues, and live winner announcements for announcers.',
    category: 'Live Stage',
  },
  'teams': {
    title: 'Participating Units & Houses',
    description: 'Create and organize competing campus teams, units, and houses linked to this festival.',
    category: 'Workspace',
  },
  'communication center': {
    title: 'Communication Center',
    description: 'Broadcast urgent alerts, green-room calls, and live bulletins to teams and portals.',
    category: 'Comms',
  },
  'portals': {
    title: 'External Portal Hub',
    description: 'Manage Team Leader accounts, Smart Announcer tokens, and public Festival Viewer links.',
    category: 'Accounts',
  },
  'team leader management': {
    title: 'Team Leader Accounts',
    description: 'Provision unit coordinator logins, reset passwords, and manage team access scopes.',
    category: 'Accounts',
  },
  'my team': {
    title: 'My Unit Overview',
    description: 'Inspect your team roster, assigned coordinator details, and points earned so far.',
    category: 'Team Portal',
  },
  'leaderboard management': {
    title: 'Leaderboard & Results',
    description: 'Publish official event results, calculate grade points, and update live team standings.',
    category: 'Results',
  },
  'leaderboard controls': {
    title: 'Leaderboard Visibility Controls',
    description: 'Control score freeze states, live public standings visibility, and point tally rules.',
    category: 'Results',
  },
  'individual rankings': {
    title: 'Individual Top Scorers',
    description: 'Track Kala Prathibha / champion point leaders and student rankings across categories.',
    category: 'Results',
  },
  'festival calendar': {
    title: 'Festival Calendar',
    description: 'Manage multi-day festival dates, stage sessions, and registration deadlines.',
    category: 'Settings',
  },
  'item activation': {
    title: 'Program Activation',
    description: 'Enable or lock specific competition items and categories for the active season.',
    category: 'Settings',
  },
  'points & grading': {
    title: 'Points & Grade Matrix',
    description: 'Configure placement points and A/B/C grade weightings for individual and group items.',
    category: 'Settings',
  },
  'scoring rules': {
    title: 'Jury Scoring Rules',
    description: 'Customize evaluation criteria, decimal precision, and blind-judging constraints.',
    category: 'Settings',
  },
  'appearance': {
    title: 'Appearance & Theme',
    description: 'Customize Liquid Glass surface mode, brand accent palette, and sidebar contrast.',
    category: 'Preferences',
  },
  'ai settings & api keys': {
    title: 'AI & Smart Announcer Keys',
    description: 'Configure optional voice synthesis or AI script generation keys for Smart Announcer.',
    category: 'Settings',
  },
  'item results': {
    title: 'Item Results & Points',
    description: 'Verify marks, assign places and grades, and publish official program results to the microsite.',
    category: 'Results',
  },
  'results': {
    title: 'Published Results',
    description: 'Inspect winner lists, grades, and point awards across competitions.',
    category: 'Results',
  },
  'unit rankings': {
    title: 'Unit / House Standings',
    description: 'View total points and rank breakdown across every participating unit or team.',
    category: 'Results',
  },
  'team standing': {
    title: 'Team Leaderboard',
    description: 'Live ranking of competing houses and campus units by earned points.',
    category: 'Results',
  },
  'team standings': {
    title: 'Team Leaderboard',
    description: 'Live ranking of competing houses and campus units by earned points.',
    category: 'Results',
  },
  'reports & printouts': {
    title: 'Reports & Print Sheets',
    description: 'Generate clean printable call sheets, jury sheets, chest tags, and certificate logs.',
    category: 'Reports',
  },
  'reports': {
    title: 'Printouts & Certificates',
    description: 'Export official judge sheets, winner reports, and call lists for printing.',
    category: 'Reports',
  },
  'poster studio': {
    title: 'Poster Studio',
    description: 'Create instant social-ready winner cards and typography posters from live festival results.',
    category: 'Media',
  },
  'media center': {
    title: 'Media Center',
    description: 'Curate official photography, reels, brochures, and festival highlights shown on public pages.',
    category: 'Media',
  },
  'festival viewer': {
    title: 'Website & Viewer Portals',
    description: 'Configure your tenant microsite subdomain, theme preset, and read-only viewer tokens.',
    category: 'Website',
  },
  'festival settings': {
    title: 'Festival Settings',
    description: 'Manage active edition details, categories, grade point scales, and team limits.',
    category: 'Settings',
  },
  'appearance settings': {
    title: 'Appearance & Theme',
    description: 'Personalize light or dark interface mode, accent color palette, and sidebar finish.',
    category: 'Preferences',
  },
  'team leaders': {
    title: 'Team Leaders & Units',
    description: 'Provision unit/team leader accounts, manage passwords, and assign unit coordinators.',
    category: 'Accounts',
  },
  'team portal': {
    title: 'Team Leader Workspace',
    description: 'Switch to the unit coordinator view for submitting participant registrations.',
    category: 'Workspace',
  },
  'announcements': {
    title: 'Announcements Feed',
    description: 'Read or broadcast urgent green-room calls, schedule shifts, and festival notices.',
    category: 'Comms',
  },
  'open announcements': {
    title: 'Open Announcements',
    description: 'Check live notices and stage updates broadcast by festival organizers.',
    category: 'Comms',
  },

  // View Switcher & Board Tools
  'table': {
    title: 'Spreadsheet Table View',
    description: 'Dense multi-column grid optimized for fast sorting, auditing, and bulk editing.',
    category: 'View Mode',
    shortcut: '1',
  },
  'kanban': {
    title: 'Kanban Pipeline View',
    description: 'Group items by stage or workflow status in drag-ready visual columns.',
    category: 'View Mode',
    shortcut: '2',
  },
  'cards': {
    title: 'Gallery Cards View',
    description: 'Visual summary tiles displaying key metadata, badges, and quick actions.',
    category: 'View Mode',
    shortcut: '3',
  },
  'search': {
    title: 'Quick Search',
    description: 'Filter visible records immediately by name, chest code, category, or status.',
    category: 'Filter',
    shortcut: '/',
  },

  // Shell & Accessibility Controls
  'tour guide mode': {
    title: 'Interactive Tool-Tour Mode',
    description: 'Highlight any tool or tap icons while Tour Mode is on to read Photoshop-style descriptions.',
    category: 'Guide',
    shortcut: '?',
  },
  'toggle tool tour guide': {
    title: 'Interactive Tool-Tour Mode',
    description: 'Turn Inspect Mode on or off to explore every button and icon description with a single tap.',
    category: 'Guide',
    shortcut: '?',
  },
  'use dark mode': {
    title: 'Switch to Dark Mode',
    description: 'Activate low-glare studio dark surfaces tailored for backstage halls and night checks.',
    category: 'Preferences',
  },
  'use light mode': {
    title: 'Switch to Light Mode',
    description: 'Switch to crisp high-contrast porcelain daylight surfaces.',
    category: 'Preferences',
  },
  'switch to dark mode': {
    title: 'Switch to Dark Mode',
    description: 'Activate low-glare dark surfaces across your portal.',
    category: 'Preferences',
  },
  'switch to light mode': {
    title: 'Switch to Light Mode',
    description: 'Restore clean daylight Apple Liquid Glass surfaces.',
    category: 'Preferences',
  },
  'collapse sidebar': {
    title: 'Collapse Navigation Sidebar',
    description: 'Shrink the left rail to compact icons for maximum board width.',
    category: 'Layout',
  },
  'expand sidebar': {
    title: 'Expand Navigation Sidebar',
    description: 'Reveal full tool labels and nested page menus along the left rail.',
    category: 'Layout',
  },
  'switch to sidebar navigation': {
    title: 'Dock Left Navigation Rail',
    description: 'Switch from the floating mobile bar to a persistent left sidebar rail.',
    category: 'Layout',
  },
  'switch to bottom navigation': {
    title: 'Use Floating Bottom Dock',
    description: 'Maximize screen space by moving navigation to a compact floating dock.',
    category: 'Layout',
  },
  'open navigation menu': {
    title: 'All Navigation Tools',
    description: 'Open the full categorized drawer with quick access to every portal module.',
    category: 'Navigation',
  },
  'more': {
    title: 'More Portal Modules',
    description: 'Open additional pages, preferences, and sign-out controls in a quick sheet.',
    category: 'Navigation',
  },
  'sign out': {
    title: 'Sign Out Safely',
    description: 'End your current authenticated session and return to the login portal.',
    category: 'Account',
  },
  'logout': {
    title: 'Sign Out Safely',
    description: 'End your session and return to the portal login screen.',
    category: 'Account',
  },
  'cancel sign out': {
    title: 'Stay Signed In',
    description: 'Dismiss confirmation and keep working in your workspace.',
    category: 'Account',
  },
  'close menu': {
    title: 'Close Drawer',
    description: 'Dismiss the navigation menu and return to the active workspace.',
    category: 'Navigation',
    shortcut: 'Esc',
  },

  // Team Portal Specific
  'my participants': {
    title: 'Unit Contestants',
    description: 'Add, review, and manage students registered under your house or campus unit.',
    category: 'Team Portal',
  },
  'registrations': {
    title: 'Program Entries',
    description: 'Enroll eligible contestants into individual and group festival programs before cutoff.',
    category: 'Team Portal',
  },
  'team profile': {
    title: 'Team Profile & Password',
    description: 'View your unit credentials, contact details, and update your Team Leader password.',
    category: 'Team Portal',
  },
  'open team profile': {
    title: 'Unit Profile & Settings',
    description: 'Inspect your team summary, active season stats, and security settings.',
    category: 'Team Portal',
  },

  // Superadmin Tools
  'open tenant control center': {
    title: 'Tenant Control Center',
    description: 'Configure enabled portals, naming conventions, chest number rules, and audit trails for this tenant.',
    category: 'Superadmin',
  },
  'copy credentials': {
    title: 'Copy Admin Credentials',
    description: 'Copy this tenant’s login identifier and password metadata to your clipboard.',
    category: 'Superadmin',
  },
  'open login': {
    title: 'Open Admin Login',
    description: 'Launch the Festevent Admin sign-in page in a new browser tab.',
    category: 'Superadmin',
  },
  'open festival site': {
    title: 'Open Tenant Festival Site',
    description: 'Launch this tenant’s live microsite template with standings, schedule, and results.',
    category: 'Superadmin',
  },
  'save': {
    title: 'Save Changes',
    description: 'Commit your edits immediately to the live database.',
    category: 'Action',
  },
  'cancel': {
    title: 'Discard & Close',
    description: 'Close this dialog without applying pending changes.',
    category: 'Action',
    shortcut: 'Esc',
  },
  'done': {
    title: 'Finish & Close',
    description: 'Complete this step and return to the main view.',
    category: 'Action',
  },
  'close': {
    title: 'Close Panel',
    description: 'Dismiss the current modal or floating sheet.',
    category: 'Navigation',
    shortcut: 'Esc',
  },
  'retry': {
    title: 'Retry Request',
    description: 'Re-fetch the latest data from the Festevent edge API.',
    category: 'Action',
  },
  'refresh': {
    title: 'Refresh Live Data',
    description: 'Pull the newest standings, scores, and schedule updates from Workers D1.',
    category: 'Sync',
    shortcut: 'R',
  },
};

function cleanLabel(raw?: string | null): string {
  if (!raw) return '';
  return raw
    .replace(/[\u{1F300}-\u{1FAFF}]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function resolveToolTour(label?: string | null, hint?: string | null): ToolTourEntry {
  const cleaned = cleanLabel(label);
  const cleanedHint = cleanLabel(hint);
  const key = cleaned.toLowerCase();

  if (key && TOOL_TOUR_DICTIONARY[key]) {
    return TOOL_TOUR_DICTIONARY[key];
  }

  // Substring / prefix semantic matching for consistent Photoshop-style tool explanations
  if (key.startsWith('add ') || key.startsWith('new ') || key.startsWith('create ')) {
    const subject = cleaned.replace(/^(add|new|create)\s+/i, '');
    return {
      title: cleaned,
      description: `Opens a focused creation sheet to add a new ${subject.toLowerCase()} record to this festival.`,
      category: 'Create',
    };
  }
  if (key.startsWith('edit ') || key.startsWith('update ')) {
    const subject = cleaned.replace(/^(edit|update)\s+/i, '');
    return {
      title: cleaned,
      description: `Modify details, rules, or assignments for the selected ${subject.toLowerCase()}.`,
      category: 'Edit',
    };
  }
  if (key.startsWith('delete ') || key.startsWith('remove ') || key.startsWith('revoke ') || key.startsWith('disable ')) {
    const subject = cleaned.replace(/^(delete|remove|revoke|disable)\s+/i, '');
    return {
      title: cleaned,
      description: `Safely removes or deactivates ${subject.toLowerCase()} after confirmation.`,
      category: 'Danger Action',
    };
  }
  if (key.startsWith('export ') || key.startsWith('download ')) {
    const subject = cleaned.replace(/^(export|download)\s+/i, '');
    return {
      title: cleaned,
      description: `Downloads ${subject.toLowerCase()} as a structured file for spreadsheets or printing.`,
      category: 'Export',
    };
  }
  if (key.startsWith('import ') || key.startsWith('upload ')) {
    const subject = cleaned.replace(/^(import|upload)\s+/i, '');
    return {
      title: cleaned,
      description: `Batch upload ${subject.toLowerCase()} from a spreadsheet or media file with validation preview.`,
      category: 'Import',
    };
  }
  if (key.startsWith('print ')) {
    const subject = cleaned.replace(/^print\s+/i, '');
    return {
      title: cleaned,
      description: `Formats a clean print-ready layout for ${subject.toLowerCase()}.`,
      category: 'Print',
    };
  }
  if (key.startsWith('copy ')) {
    const subject = cleaned.replace(/^copy\s+/i, '');
    return {
      title: cleaned,
      description: `Copies ${subject.toLowerCase()} straight to your clipboard for quick sharing.`,
      category: 'Clipboard',
    };
  }
  if (key.startsWith('open ') || key.startsWith('view ') || key.startsWith('preview ')) {
    const subject = cleaned.replace(/^(open|view|preview)\s+/i, '');
    return {
      title: cleaned,
      description: `Opens ${subject.toLowerCase()} in an interactive view or dedicated workspace tab.`,
      category: 'Navigate',
    };
  }
  if (key.startsWith('publish ') || key.startsWith('approve ') || key.startsWith('verify ')) {
    const subject = cleaned.replace(/^(publish|approve|verify)\s+/i, '');
    return {
      title: cleaned,
      description: `Approves and pushes ${subject.toLowerCase()} live to public microsites and scoreboards.`,
      category: 'Publish',
    };
  }
  if (key.startsWith('assign ') || key.startsWith('generate ')) {
    const subject = cleaned.replace(/^(assign|generate)\s+/i, '');
    return {
      title: cleaned,
      description: `Automatically computes and assigns ${subject.toLowerCase()} across matching entries.`,
      category: 'Automation',
    };
  }
  if (key.startsWith('filter ') || key.startsWith('sort ')) {
    return {
      title: cleaned,
      description: `Refines the visible list using this criteria so you can locate records quickly.`,
      category: 'Filter',
    };
  }

  if (cleaned) {
    return {
      title: cleaned,
      description: cleanedHint || `Activate "${cleaned}" to run this tool or open its controls in your Festevent workspace.`,
      category: 'Tool',
    };
  }

  return {
    title: 'Interactive Tool',
    description: cleanedHint || 'Tap or click this control to inspect details or trigger its workspace action.',
    category: 'Tool',
  };
}
