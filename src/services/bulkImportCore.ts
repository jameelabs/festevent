import * as XLSX from 'xlsx';

export type BulkImportDataset = 'participants' | 'items' | 'venues' | 'schedules';

export interface BulkColumnDef {
  key: string;
  label: string;
  required: boolean;
  aliases: string[];
  hint: string;
  sample1: string;
  sample2: string;
}

export interface BulkDatasetSpec {
  id: BulkImportDataset;
  label: string;
  singular: string;
  description: string;
  templateBaseName: string;
  columns: BulkColumnDef[];
}

export const BULK_DATASET_SPECS: Record<BulkImportDataset, BulkDatasetSpec> = {
  participants: {
    id: 'participants',
    label: 'Participants',
    singular: 'Participant',
    description: 'Import contestants with category codes, chest numbers, gender, contact details, and team/organisation names.',
    templateBaseName: 'Festevent_Participants_Template',
    columns: [
      {
        key: 'name',
        label: 'Full Name',
        required: true,
        aliases: ['name', 'full_name', 'participant_name', 'student_name', 'candidate_name'],
        hint: 'Required. Participant full name.',
        sample1: 'Amina Rahman',
        sample2: 'Muhammed Fasil',
      },
      {
        key: 'category_code',
        label: 'Category Code',
        required: true,
        aliases: ['category_code', 'category', 'cat', 'division', 'section'],
        hint: 'Required. Category code such as GEN, JUN, SEN, HS, HSS, LP, UP.',
        sample1: 'SEN',
        sample2: 'JUN',
      },
      {
        key: 'chest_number',
        label: 'Chest Number',
        required: false,
        aliases: ['chest_number', 'chest_no', 'chest', 'bib', 'reg_no'],
        hint: 'Optional. Unique chest number within this festival.',
        sample1: '101',
        sample2: '102',
      },
      {
        key: 'gender',
        label: 'Gender',
        required: false,
        aliases: ['gender', 'sex'],
        hint: 'Optional. male, female, or other (defaults to male).',
        sample1: 'female',
        sample2: 'male',
      },
      {
        key: 'dob',
        label: 'Date of Birth',
        required: false,
        aliases: ['dob', 'date_of_birth', 'birth_date', 'birthdate'],
        hint: 'Optional. YYYY-MM-DD format (e.g. 2008-05-14).',
        sample1: '2008-05-14',
        sample2: '2011-09-22',
      },
      {
        key: 'class_std',
        label: 'Class / Year',
        required: false,
        aliases: ['class_std', 'class', 'std', 'grade', 'year'],
        hint: 'Optional. Class or academic year.',
        sample1: '11',
        sample2: '8',
      },
      {
        key: 'org_name',
        label: 'Team / Organisation',
        required: false,
        aliases: ['org_name', 'organisation', 'organization', 'team', 'team_name', 'unit', 'house', 'college', 'school'],
        hint: 'Optional. Matches an existing team/organisation name in this tenant.',
        sample1: 'Emerald House',
        sample2: 'Sapphire House',
      },
      {
        key: 'phone',
        label: 'Phone',
        required: false,
        aliases: ['phone', 'mobile', 'contact', 'phone_number', 'whatsapp'],
        hint: 'Optional. 10+ digit phone number.',
        sample1: '9876543210',
        sample2: '9876501234',
      },
      {
        key: 'email',
        label: 'Email',
        required: false,
        aliases: ['email', 'email_address', 'mail'],
        hint: 'Optional. Participant email address.',
        sample1: 'amina@example.com',
        sample2: 'fasil@example.com',
      },
    ],
  },
  items: {
    id: 'items',
    label: 'Items',
    singular: 'Item',
    description: 'Import competition items with item codes, English/Malayalam names, stage vs off-stage type, and group limits.',
    templateBaseName: 'Festevent_Items_Template',
    columns: [
      {
        key: 'item_code',
        label: 'Item Code',
        required: true,
        aliases: ['item_code', 'code', 'program_code', 'event_code'],
        hint: 'Required. Unique code per festival (e.g. STG-01, OFF-12).',
        sample1: 'STG-01',
        sample2: 'OFF-02',
      },
      {
        key: 'item_name_en',
        label: 'Item Name (English)',
        required: true,
        aliases: ['item_name_en', 'item_name', 'name', 'title', 'program_name', 'event_name'],
        hint: 'Required. Competition name in English.',
        sample1: 'Mappilappattu',
        sample2: 'Essay Writing English',
      },
      {
        key: 'item_name_ml',
        label: 'Item Name (Malayalam)',
        required: false,
        aliases: ['item_name_ml', 'malayalam_name', 'name_ml', 'local_name'],
        hint: 'Optional. Defaults to English name if left blank.',
        sample1: 'മാപ്പിളപ്പാട്ട്',
        sample2: 'ഇംഗ്ലീഷ് ഉപന്യാസം',
      },
      {
        key: 'item_type',
        label: 'Item Type',
        required: false,
        aliases: ['item_type', 'type', 'stage_type'],
        hint: 'Optional. stage or off_stage (defaults to stage).',
        sample1: 'stage',
        sample2: 'off_stage',
      },
      {
        key: 'participation_type',
        label: 'Participation Type',
        required: false,
        aliases: ['participation_type', 'entry_type', 'mode'],
        hint: 'Optional. individual or group (defaults to individual).',
        sample1: 'individual',
        sample2: 'individual',
      },
      {
        key: 'category_codes',
        label: 'Category Codes',
        required: false,
        aliases: ['category_codes', 'categories', 'category', 'category_code'],
        hint: 'Optional. Comma-separated codes (e.g. JUN, SEN). Defaults to GEN.',
        sample1: 'JUN, SEN',
        sample2: 'SEN',
      },
      {
        key: 'gender',
        label: 'Gender Scope',
        required: false,
        aliases: ['gender', 'sex'],
        hint: 'Optional. all, male, or female (defaults to all).',
        sample1: 'all',
        sample2: 'all',
      },
      {
        key: 'duration_minutes',
        label: 'Duration (Minutes)',
        required: false,
        aliases: ['duration_minutes', 'duration', 'minutes', 'time_limit'],
        hint: 'Optional. Positive number (defaults to 10).',
        sample1: '10',
        sample2: '45',
      },
      {
        key: 'group_min_members',
        label: 'Group Min Members',
        required: false,
        aliases: ['group_min_members', 'min_members', 'group_min'],
        hint: 'Optional. Minimum team size for group items (defaults to 1).',
        sample1: '1',
        sample2: '1',
      },
      {
        key: 'group_max_members',
        label: 'Group Max Members',
        required: false,
        aliases: ['group_max_members', 'max_members', 'group_max'],
        hint: 'Optional. Maximum team size for group items (defaults to 1).',
        sample1: '1',
        sample2: '1',
      },
      {
        key: 'max_participants_per_team',
        label: 'Max Per Team',
        required: false,
        aliases: ['max_participants_per_team', 'max_per_team', 'team_limit'],
        hint: 'Optional. Max entries per team/organisation (defaults to 2).',
        sample1: '2',
        sample2: '2',
      },
    ],
  },
  venues: {
    id: 'venues',
    label: 'Venues',
    singular: 'Venue',
    description: 'Import stages, auditoriums, and off-stage rooms with capacities, locations, and optional stage PINs.',
    templateBaseName: 'Festevent_Venues_Template',
    columns: [
      {
        key: 'name',
        label: 'Venue / Stage Name',
        required: true,
        aliases: ['name', 'venue_name', 'stage_name', 'stage', 'hall', 'room'],
        hint: 'Required. Unique stage or room name.',
        sample1: 'Main Auditorium (Stage 1)',
        sample2: 'Seminar Hall B',
      },
      {
        key: 'venue_type',
        label: 'Venue Type',
        required: false,
        aliases: ['venue_type', 'type', 'category'],
        hint: 'Optional. stage, hall, room, or off_stage (defaults to stage).',
        sample1: 'stage',
        sample2: 'off_stage',
      },
      {
        key: 'capacity',
        label: 'Capacity',
        required: false,
        aliases: ['capacity', 'seats', 'max_capacity'],
        hint: 'Optional. Seating/room capacity (defaults to 100).',
        sample1: '450',
        sample2: '80',
      },
      {
        key: 'location',
        label: 'Location / Building',
        required: false,
        aliases: ['location', 'building', 'block', 'floor', 'address'],
        hint: 'Optional. Campus block or floor label.',
        sample1: 'Central Block, Ground Floor',
        sample2: 'Academic Wing, 2nd Floor',
      },
      {
        key: 'stage_pin',
        label: 'Stage PIN',
        required: false,
        aliases: ['stage_pin', 'pin', 'access_pin'],
        hint: 'Optional. 4-6 digit PIN for stage controller access.',
        sample1: '4821',
        sample2: '7390',
      },
    ],
  },
  schedules: {
    id: 'schedules',
    label: 'Schedules',
    singular: 'Schedule',
    description: 'Import stage timetable slots by matching existing Item Codes and Venue Names with start and end times.',
    templateBaseName: 'Festevent_Schedules_Template',
    columns: [
      {
        key: 'item_code',
        label: 'Item Code',
        required: true,
        aliases: ['item_code', 'code', 'program_code', 'event_code', 'item'],
        hint: 'Required. Must match an existing Item Code in this festival.',
        sample1: 'STG-01',
        sample2: 'OFF-02',
      },
      {
        key: 'venue_name',
        label: 'Venue Name',
        required: false,
        aliases: ['venue_name', 'venue', 'stage_name', 'stage', 'hall'],
        hint: 'Optional. Matches an existing Venue Name in this festival.',
        sample1: 'Main Auditorium (Stage 1)',
        sample2: 'Seminar Hall B',
      },
      {
        key: 'start_time',
        label: 'Start Time',
        required: true,
        aliases: ['start_time', 'start', 'starts_at', 'from_time'],
        hint: 'Required. YYYY-MM-DD HH:mm or ISO timestamp (e.g. 2026-10-15 09:30).',
        sample1: '2026-10-15 09:30',
        sample2: '2026-10-15 11:00',
      },
      {
        key: 'end_time',
        label: 'End Time',
        required: true,
        aliases: ['end_time', 'end', 'ends_at', 'to_time'],
        hint: 'Required. Must be after Start Time (e.g. 2026-10-15 10:45).',
        sample1: '2026-10-15 10:45',
        sample2: '2026-10-15 12:15',
      },
      {
        key: 'status',
        label: 'Status',
        required: false,
        aliases: ['status', 'state'],
        hint: 'Optional. scheduled, live, completed, or postponed (defaults to scheduled).',
        sample1: 'scheduled',
        sample2: 'scheduled',
      },
      {
        key: 'buffer_minutes',
        label: 'Buffer Minutes',
        required: false,
        aliases: ['buffer_minutes', 'buffer', 'gap_minutes'],
        hint: 'Optional. Transition gap in minutes (defaults to 5).',
        sample1: '10',
        sample2: '5',
      },
      {
        key: 'expected_judge_count',
        label: 'Expected Judges',
        required: false,
        aliases: ['expected_judge_count', 'judges', 'judge_count'],
        hint: 'Optional. Number of judges expected (defaults to 3).',
        sample1: '3',
        sample2: '2',
      },
      {
        key: 'is_public_visible',
        label: 'Public Visible',
        required: false,
        aliases: ['is_public_visible', 'public', 'visible'],
        hint: 'Optional. yes/no or true/false (defaults to yes).',
        sample1: 'yes',
        sample2: 'yes',
      },
    ],
  },
};

export interface ParsedTableResult {
  headers: string[];
  rows: Record<string, string>[];
}

export interface BulkValidatedRow {
  rowNumber: number;
  raw: Record<string, string>;
  payload: Record<string, any> | null;
  errors: string[];
  warnings: string[];
  displayPrimary: string;
  displaySecondary: string;
}

export interface BulkImportSummary {
  dataset: BulkImportDataset;
  imported: number;
  skipped: number;
  errors: { rowNumber: number; label: string; reasons: string[] }[];
}

export interface BulkValidationContext {
  tenantId: string;
  festivalId: string;
  defaultOrganisationId?: string | null;
  organisations?: { id: string; name: string; tenant_id?: string | null }[];
  existingParticipants?: { name: string; dob?: string | null; chest_number?: string | null }[];
  existingItems?: { id: string; item_code: string; item_name_en?: string | null; item_name_ml?: string | null }[];
  existingVenues?: { id: string; name: string }[];
  existingSchedules?: { venue_id?: string | null; start_time: string; end_time: string }[];
}

export function normalizeHeaderKey(header: string): string {
  return String(header || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function formatCellValue(val: unknown, normalizedHeader: string): string {
  if (val === null || val === undefined) return '';
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    if (normalizedHeader.includes('time') || normalizedHeader.includes('start') || normalizedHeader.includes('end')) {
      return val.toISOString();
    }
    return val.toISOString().split('T')[0];
  }
  if (typeof val === 'number' && (normalizedHeader.includes('dob') || normalizedHeader.includes('date'))) {
    const excelEpoch = new Date(Date.UTC(1899, 11, 30));
    const date = new Date(excelEpoch.getTime() + val * 86400000);
    if (!Number.isNaN(date.getTime())) {
      return date.toISOString().split('T')[0];
    }
  }
  return String(val).trim();
}

function sheetToParsedTable(workbook: XLSX.WorkBook): ParsedTableResult {
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    throw new Error('The spreadsheet contains no sheets.');
  }
  const worksheet = workbook.Sheets[firstSheetName];
  const matrix = XLSX.utils.sheet_to_json<any[]>(worksheet, { header: 1, defval: '' });
  if (matrix.length < 2) {
    throw new Error('The spreadsheet must include a header row and at least one data row.');
  }

  const rawHeaders = (matrix[0] || []).map((h, i) => {
    const cleaned = String(h ?? '').trim();
    return cleaned || `Column ${i + 1}`;
  });

  const rows: Record<string, string>[] = [];
  for (let i = 1; i < matrix.length; i++) {
    const line = matrix[i] || [];
    const hasData = line.some((cell) => String(cell ?? '').trim().length > 0);
    if (!hasData) continue;

    const record: Record<string, string> = {};
    rawHeaders.forEach((header, colIdx) => {
      record[header] = formatCellValue(line[colIdx], normalizeHeaderKey(header));
    });
    rows.push(record);
  }

  if (rows.length === 0) {
    throw new Error('No non-empty data rows were found below the header row.');
  }

  return { headers: rawHeaders, rows };
}

export function parseSpreadsheetBuffer(buffer: ArrayBuffer): ParsedTableResult {
  const workbook = XLSX.read(buffer, {
    type: 'array',
    cellDates: true,
    cellNF: false,
    cellText: false,
  });
  return sheetToParsedTable(workbook);
}

export function parseCsvText(csvText: string): ParsedTableResult {
  const workbook = XLSX.read(csvText, {
    type: 'string',
    cellDates: true,
  });
  return sheetToParsedTable(workbook);
}

export function autoMapColumns(
  dataset: BulkImportDataset,
  headers: string[],
): Record<string, string> {
  const spec = BULK_DATASET_SPECS[dataset];
  const normalizedHeaderMap = new Map<string, string>();
  headers.forEach((h) => {
    const norm = normalizeHeaderKey(h);
    if (norm && !normalizedHeaderMap.has(norm)) {
      normalizedHeaderMap.set(norm, h);
    }
  });

  const mapping: Record<string, string> = {};
  for (const col of spec.columns) {
    let matched = '';
    const candidates = [col.key, normalizeHeaderKey(col.label), ...col.aliases.map(normalizeHeaderKey)];
    for (const candidate of candidates) {
      const hit = normalizedHeaderMap.get(candidate);
      if (hit) {
        matched = hit;
        break;
      }
    }
    mapping[col.key] = matched;
  }
  return mapping;
}

function escapeCsvCell(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function buildTemplateCsv(dataset: BulkImportDataset): string {
  const spec = BULK_DATASET_SPECS[dataset];
  const headerRow = spec.columns.map((c) => escapeCsvCell(c.key)).join(',');
  const sampleRow1 = spec.columns.map((c) => escapeCsvCell(c.sample1)).join(',');
  const sampleRow2 = spec.columns.map((c) => escapeCsvCell(c.sample2)).join(',');
  return `${headerRow}\n${sampleRow1}\n${sampleRow2}\n`;
}

export function buildTemplateWorkbook(dataset: BulkImportDataset): XLSX.WorkBook {
  const spec = BULK_DATASET_SPECS[dataset];
  const dataSheet = XLSX.utils.aoa_to_sheet([
    spec.columns.map((c) => c.key),
    spec.columns.map((c) => c.sample1),
    spec.columns.map((c) => c.sample2),
  ]);

  const guideSheet = XLSX.utils.aoa_to_sheet([
    ['Column Header', 'Field Label', 'Required', 'Accepted Format / Notes', 'Example'],
    ...spec.columns.map((c) => [
      c.key,
      c.label,
      c.required ? 'Yes' : 'No',
      c.hint,
      c.sample1,
    ]),
  ]);

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, dataSheet, spec.label);
  XLSX.utils.book_append_sheet(wb, guideSheet, 'Instructions');
  return wb;
}

export function buildErrorReportCsv(errors: { rowNumber: number; label: string; reasons: string[] }[]): string {
  const lines = ['row_number,record,errors'];
  for (const item of errors) {
    lines.push(
      [
        String(item.rowNumber),
        escapeCsvCell(item.label),
        escapeCsvCell(item.reasons.join('; ')),
      ].join(','),
    );
  }
  return `${lines.join('\n')}\n`;
}

function parseFlexibleDate(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const dmy = trimmed.match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{4})$/);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  }
  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString().split('T')[0];
  }
  return null;
}

function parseFlexibleTimestamp(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const normalized = /^\d{4}-\d{2}-\d{2}\s+\d{1,2}:\d{2}(:\d{2})?$/.test(trimmed)
    ? trimmed.replace(/\s+/, 'T')
    : trimmed;
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

function parseBooleanFlag(value: string, fallback: boolean): boolean {
  const norm = value.trim().toLowerCase();
  if (!norm) return fallback;
  if (['yes', 'true', '1', 'y', 'public'].includes(norm)) return true;
  if (['no', 'false', '0', 'n', 'hidden', 'private'].includes(norm)) return false;
  return fallback;
}

export function validateBulkRows(
  dataset: BulkImportDataset,
  rows: Record<string, string>[],
  columnMapping: Record<string, string>,
  ctx: BulkValidationContext,
): BulkValidatedRow[] {
  const getVal = (row: Record<string, string>, key: string): string => {
    const mappedHeader = columnMapping[key];
    if (!mappedHeader) return '';
    return String(row[mappedHeader] ?? '').trim();
  };

  if (dataset === 'participants') {
    const orgByName = new Map<string, { id: string; name: string }>();
    (ctx.organisations || []).forEach((o) => {
      orgByName.set(o.name.trim().toLowerCase(), { id: o.id, name: o.name });
    });

    const existingNameDob = new Set<string>();
    const existingChests = new Set<string>();
    (ctx.existingParticipants || []).forEach((p) => {
      const dobKey = p.dob ? String(p.dob).split('T')[0] : 'nodob';
      existingNameDob.add(`${p.name.trim().toLowerCase()}::${dobKey}`);
      if (p.chest_number) existingChests.add(p.chest_number.trim().toLowerCase());
    });

    const batchNameDob = new Set<string>();
    const batchChests = new Set<string>();

    return rows.map((row, idx) => {
      const errors: string[] = [];
      const warnings: string[] = [];
      const name = getVal(row, 'name');
      const categoryCode = (getVal(row, 'category_code') || 'GEN').toUpperCase();
      const chestNumber = getVal(row, 'chest_number');
      const genderRaw = getVal(row, 'gender').toLowerCase();
      const dobRaw = getVal(row, 'dob');
      const classStd = getVal(row, 'class_std');
      const orgNameRaw = getVal(row, 'org_name');
      const phoneRaw = getVal(row, 'phone');
      const emailRaw = getVal(row, 'email');

      if (!name) errors.push('Full Name is required');

      let parsedDob: string | null = null;
      if (dobRaw) {
        parsedDob = parseFlexibleDate(dobRaw);
        if (!parsedDob) errors.push(`Invalid Date of Birth "${dobRaw}" (use YYYY-MM-DD)`);
      }

      const gender =
        genderRaw === 'female' || genderRaw === 'f'
          ? 'female'
          : genderRaw === 'other'
          ? 'other'
          : genderRaw === 'male' || genderRaw === 'm' || !genderRaw
          ? 'male'
          : '';
      if (!gender) errors.push(`Invalid Gender "${genderRaw}" (use male, female, or other)`);

      if (phoneRaw) {
        const digits = phoneRaw.replace(/\D/g, '');
        if (digits.length > 0 && digits.length < 10) {
          errors.push('Phone must have at least 10 digits');
        }
      }

      if (emailRaw && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailRaw)) {
        errors.push('Invalid email format');
      }

      let resolvedOrgId: string | null = ctx.defaultOrganisationId || null;
      let resolvedOrgName: string | null = orgNameRaw || null;
      if (orgNameRaw) {
        const matchedOrg = orgByName.get(orgNameRaw.toLowerCase());
        if (matchedOrg) {
          resolvedOrgId = matchedOrg.id;
          resolvedOrgName = matchedOrg.name;
        } else if (resolvedOrgId) {
          warnings.push(`Team "${orgNameRaw}" not found — using default selected team`);
        } else {
          warnings.push(`Team "${orgNameRaw}" not matched — saved as label only`);
        }
      }

      const dupKey = `${name.toLowerCase()}::${parsedDob || 'nodob'}`;
      if (name && (existingNameDob.has(dupKey) || batchNameDob.has(dupKey))) {
        errors.push('Duplicate participant (matching name & DOB)');
      } else if (name) {
        batchNameDob.add(dupKey);
      }

      if (chestNumber) {
        const chestKey = chestNumber.toLowerCase();
        if (existingChests.has(chestKey) || batchChests.has(chestKey)) {
          errors.push(`Duplicate chest number "${chestNumber}"`);
        } else {
          batchChests.add(chestKey);
        }
      }

      return {
        rowNumber: idx + 2,
        raw: row,
        errors,
        warnings,
        displayPrimary: name || '(Missing Name)',
        displaySecondary: `${categoryCode}${chestNumber ? ` · #${chestNumber}` : ''}${resolvedOrgName ? ` · ${resolvedOrgName}` : ''}`,
        payload:
          errors.length === 0
            ? {
                tenant_id: ctx.tenantId,
                festival_id: ctx.festivalId,
                organisation_id: resolvedOrgId,
                org_name: resolvedOrgName,
                name,
                category_code: categoryCode,
                chest_number: chestNumber || null,
                gender: gender || 'male',
                dob: parsedDob,
                class_std: classStd || null,
                phone: phoneRaw || null,
                email: emailRaw || null,
                status: 'approved',
              }
            : null,
      };
    });
  }

  if (dataset === 'items') {
    const existingCodes = new Set(
      (ctx.existingItems || []).map((i) => i.item_code.trim().toLowerCase()),
    );
    const batchCodes = new Set<string>();

    return rows.map((row, idx) => {
      const errors: string[] = [];
      const warnings: string[] = [];

      const itemCode = getVal(row, 'item_code').toUpperCase();
      const itemNameEn = getVal(row, 'item_name_en');
      const itemNameMl = getVal(row, 'item_name_ml') || itemNameEn;
      const itemTypeRaw = getVal(row, 'item_type').toLowerCase().replace(/[\s-]+/g, '_');
      const partTypeRaw = getVal(row, 'participation_type').toLowerCase();
      const catCodesRaw = getVal(row, 'category_codes');
      const genderRaw = getVal(row, 'gender').toLowerCase();
      const durationRaw = getVal(row, 'duration_minutes');
      const minRaw = getVal(row, 'group_min_members');
      const maxRaw = getVal(row, 'group_max_members');
      const maxPerTeamRaw = getVal(row, 'max_participants_per_team');

      if (!itemCode) errors.push('Item Code is required');
      if (!itemNameEn && !itemNameMl) errors.push('Item Name (English or Malayalam) is required');

      const codeKey = itemCode.toLowerCase();
      if (itemCode && (existingCodes.has(codeKey) || batchCodes.has(codeKey))) {
        errors.push(`Duplicate Item Code "${itemCode}"`);
      } else if (itemCode) {
        batchCodes.add(codeKey);
      }

      const itemType =
        !itemTypeRaw || itemTypeRaw === 'stage'
          ? 'stage'
          : itemTypeRaw === 'off_stage' || itemTypeRaw === 'offstage'
          ? 'off_stage'
          : '';
      if (!itemType) errors.push(`Invalid Item Type "${itemTypeRaw}" (use stage or off_stage)`);

      const participationType =
        !partTypeRaw || partTypeRaw === 'individual' || partTypeRaw === 'single'
          ? 'individual'
          : partTypeRaw === 'group' || partTypeRaw === 'team'
          ? 'group'
          : '';
      if (!participationType) errors.push(`Invalid Participation Type "${partTypeRaw}" (use individual or group)`);

      const gender =
        !genderRaw || genderRaw === 'all' || genderRaw === 'both'
          ? 'all'
          : genderRaw === 'male' || genderRaw === 'female'
          ? genderRaw
          : '';
      if (!gender) errors.push(`Invalid Gender "${genderRaw}" (use all, male, or female)`);

      const duration = durationRaw ? Number(durationRaw) : 10;
      if (!Number.isFinite(duration) || duration <= 0) {
        errors.push('Duration must be a positive number');
      }

      const groupMin = minRaw ? Number(minRaw) : 1;
      const groupMax = maxRaw ? Number(maxRaw) : participationType === 'group' ? Math.max(2, groupMin) : 1;
      const maxPerTeam = maxPerTeamRaw ? Number(maxPerTeamRaw) : 2;

      if (!Number.isFinite(groupMin) || groupMin < 1 || !Number.isFinite(groupMax) || groupMax < groupMin) {
        errors.push('Group Min/Max members must be valid positive numbers with Max >= Min');
      }
      if (!Number.isFinite(maxPerTeam) || maxPerTeam < 1) {
        errors.push('Max Per Team must be >= 1');
      }

      const categoryCodes = catCodesRaw
        ? catCodesRaw
            .split(/[,;|]+/)
            .map((c) => c.trim().toUpperCase())
            .filter(Boolean)
        : ['GEN'];

      return {
        rowNumber: idx + 2,
        raw: row,
        errors,
        warnings,
        displayPrimary: `${itemCode || '(No Code)'} · ${itemNameEn || itemNameMl || '(No Name)'}`,
        displaySecondary: `${itemType || '?'} · ${participationType || '?'} · ${categoryCodes.join(', ')}`,
        payload:
          errors.length === 0
            ? {
                tenant_id: ctx.tenantId,
                festival_id: ctx.festivalId,
                item_code: itemCode,
                item_name_en: itemNameEn || itemNameMl,
                item_name_ml: itemNameMl,
                item_type: itemType,
                participation_type: participationType,
                category_codes: JSON.stringify(categoryCodes),
                gender,
                duration_minutes: Math.round(duration),
                group_min_members: Math.round(groupMin),
                group_max_members: Math.round(groupMax),
                max_participants_per_team: Math.round(maxPerTeam),
                is_active: 1,
                source: 'bulk_import',
              }
            : null,
      };
    });
  }

  if (dataset === 'venues') {
    const existingNames = new Set(
      (ctx.existingVenues || []).map((v) => v.name.trim().toLowerCase()),
    );
    const batchNames = new Set<string>();

    return rows.map((row, idx) => {
      const errors: string[] = [];
      const warnings: string[] = [];

      const name = getVal(row, 'name');
      const typeRaw = getVal(row, 'venue_type').toLowerCase().replace(/[\s-]+/g, '_');
      const capacityRaw = getVal(row, 'capacity');
      const location = getVal(row, 'location');
      const stagePin = getVal(row, 'stage_pin');

      if (!name) errors.push('Venue Name is required');

      const nameKey = name.toLowerCase();
      if (name && (existingNames.has(nameKey) || batchNames.has(nameKey))) {
        errors.push(`Duplicate Venue Name "${name}"`);
      } else if (name) {
        batchNames.add(nameKey);
      }

      const venueType =
        !typeRaw || ['stage', 'hall', 'room', 'off_stage'].includes(typeRaw)
          ? typeRaw || 'stage'
          : typeRaw === 'offstage'
          ? 'off_stage'
          : '';
      if (!venueType) errors.push(`Invalid Venue Type "${typeRaw}" (use stage, hall, room, or off_stage)`);

      const capacity = capacityRaw ? Number(capacityRaw) : 100;
      if (!Number.isFinite(capacity) || capacity <= 0) {
        errors.push('Capacity must be a positive number');
      }

      return {
        rowNumber: idx + 2,
        raw: row,
        errors,
        warnings,
        displayPrimary: name || '(Missing Venue Name)',
        displaySecondary: `${venueType || '?'} · Cap ${Number.isFinite(capacity) ? Math.round(capacity) : '?'}${location ? ` · ${location}` : ''}`,
        payload:
          errors.length === 0
            ? {
                tenant_id: ctx.tenantId,
                festival_id: ctx.festivalId,
                name,
                venue_type: venueType,
                capacity: Math.round(capacity),
                location: location || null,
                stage_pin: stagePin || null,
              }
            : null,
      };
    });
  }

  // Schedules
  const itemByCode = new Map<string, { id: string; code: string; label: string }>();
  (ctx.existingItems || []).forEach((item) => {
    itemByCode.set(item.item_code.trim().toLowerCase(), {
      id: item.id,
      code: item.item_code,
      label: item.item_name_en || item.item_name_ml || item.item_code,
    });
  });

  const venueByName = new Map<string, { id: string; name: string }>();
  (ctx.existingVenues || []).forEach((venue) => {
    venueByName.set(venue.name.trim().toLowerCase(), { id: venue.id, name: venue.name });
  });

  const occupiedSlots: { venueId: string; startMs: number; endMs: number }[] = (ctx.existingSchedules || [])
    .filter((s) => Boolean(s.venue_id))
    .map((s) => ({
      venueId: String(s.venue_id),
      startMs: new Date(s.start_time).getTime(),
      endMs: new Date(s.end_time).getTime(),
    }))
    .filter((s) => Number.isFinite(s.startMs) && Number.isFinite(s.endMs));

  return rows.map((row, idx) => {
    const errors: string[] = [];
    const warnings: string[] = [];

    const itemCodeRaw = getVal(row, 'item_code');
    const venueNameRaw = getVal(row, 'venue_name');
    const startRaw = getVal(row, 'start_time');
    const endRaw = getVal(row, 'end_time');
    const statusRaw = getVal(row, 'status').toLowerCase();
    const bufferRaw = getVal(row, 'buffer_minutes');
    const judgesRaw = getVal(row, 'expected_judge_count');
    const publicRaw = getVal(row, 'is_public_visible');

    const matchedItem = itemCodeRaw ? itemByCode.get(itemCodeRaw.toLowerCase()) : undefined;
    if (!itemCodeRaw) {
      errors.push('Item Code is required');
    } else if (!matchedItem) {
      errors.push(`Item Code "${itemCodeRaw}" not found in this festival — import Items first`);
    }

    let matchedVenue: { id: string; name: string } | undefined;
    if (venueNameRaw) {
      matchedVenue = venueByName.get(venueNameRaw.toLowerCase());
      if (!matchedVenue) {
        errors.push(`Venue "${venueNameRaw}" not found — import Venues first`);
      }
    }

    const startIso = parseFlexibleTimestamp(startRaw);
    const endIso = parseFlexibleTimestamp(endRaw);
    if (!startIso) errors.push(`Invalid Start Time "${startRaw}" (use YYYY-MM-DD HH:mm)`);
    if (!endIso) errors.push(`Invalid End Time "${endRaw}" (use YYYY-MM-DD HH:mm)`);

    if (startIso && endIso) {
      const startMs = new Date(startIso).getTime();
      const endMs = new Date(endIso).getTime();
      if (endMs <= startMs) {
        errors.push('End Time must be later than Start Time');
      } else if (matchedVenue) {
        const hasOverlap = occupiedSlots.some(
          (slot) => slot.venueId === matchedVenue!.id && startMs < slot.endMs && endMs > slot.startMs,
        );
        if (hasOverlap) {
          warnings.push(`Overlaps an existing slot at ${matchedVenue.name}`);
        }
        occupiedSlots.push({ venueId: matchedVenue.id, startMs, endMs });
      }
    }

    const allowedStatuses = ['scheduled', 'live', 'ongoing', 'completed', 'postponed'];
    const status = !statusRaw || allowedStatuses.includes(statusRaw) ? statusRaw || 'scheduled' : '';
    if (!status) errors.push(`Invalid Status "${statusRaw}"`);

    const bufferMinutes = bufferRaw ? Number(bufferRaw) : 5;
    if (!Number.isFinite(bufferMinutes) || bufferMinutes < 0) {
      errors.push('Buffer Minutes must be 0 or greater');
    }

    const expectedJudges = judgesRaw ? Number(judgesRaw) : 3;
    if (!Number.isFinite(expectedJudges) || expectedJudges < 1) {
      errors.push('Expected Judges must be at least 1');
    }

    const isPublicVisible = parseBooleanFlag(publicRaw, true) ? 1 : 0;

    return {
      rowNumber: idx + 2,
      raw: row,
      errors,
      warnings,
      displayPrimary: matchedItem ? `${matchedItem.code} · ${matchedItem.label}` : itemCodeRaw || '(Missing Item)',
      displaySecondary: `${matchedVenue ? matchedVenue.name : 'Unassigned Venue'} · ${startRaw || '?'} → ${endRaw || '?'}`,
      payload:
        errors.length === 0 && matchedItem && startIso && endIso
          ? {
              tenant_id: ctx.tenantId,
              festival_id: ctx.festivalId,
              item_id: matchedItem.id,
              venue_id: matchedVenue ? matchedVenue.id : null,
              start_time: startIso,
              end_time: endIso,
              status,
              buffer_minutes: Math.round(bufferMinutes),
              expected_judge_count: Math.round(expectedJudges),
              is_public_visible: isPublicVisible,
            }
          : null,
    };
  });
}
