export interface UnifiedJudgeProgram {
  id: string;
  item_id: string;
  festival_id?: string | null;
  tenant_id?: string | null;
  venue_id: string | null;
  start_time: string | null;
  end_time?: string | null;
  status: string;
  expected_judge_count: number;
  assigned_judge_ids: string[];
  is_postponed?: boolean;
  is_unscheduled: boolean;
  items: {
    id: string;
    item_code?: string | null;
    item_name_en?: string | null;
    item_name_ml?: string | null;
    category_codes?: string[] | string | null;
    participation_type?: string | null;
    item_type?: string | null;
  };
  venues: {
    id: string;
    name: string;
  } | null;
}

export function isUnscheduledJudgeProgram(program: { id?: string; is_unscheduled?: boolean } | null | undefined): boolean {
  if (!program) return false;
  return program.is_unscheduled === true || String(program.id ?? '').startsWith('unscheduled:');
}

function normalizeCategoryCodes(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw.map((v) => String(v ?? '').trim()).filter(Boolean);
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          return parsed.map((v) => String(v ?? '').trim()).filter(Boolean);
        }
      } catch {
        // fall through
      }
    }
    return trimmed.split(',').map((v) => v.trim()).filter(Boolean);
  }
  return [];
}

/**
 * Merges scheduled events with all active uploaded festival programs (`items`)
 * so unscheduled competitions remain visible and assignable in the Judge Panel.
 */
export function mergeJudgePrograms(
  schedules: any[] = [],
  items: any[] = [],
): UnifiedJudgeProgram[] {
  const scheduledList: UnifiedJudgeProgram[] = [];
  const scheduledItemIds = new Set<string>();

  for (const schedule of schedules ?? []) {
    if (!schedule?.id) continue;
    const itemId = String(schedule.item_id ?? schedule.items?.id ?? '').trim();
    if (itemId) scheduledItemIds.add(itemId);

    const scheduleItem = schedule.items ?? {};
    scheduledList.push({
      ...schedule,
      id: String(schedule.id),
      item_id: itemId,
      venue_id: schedule.venue_id ?? schedule.venues?.id ?? null,
      start_time: schedule.start_time ?? null,
      status: String(schedule.status ?? 'scheduled'),
      expected_judge_count: Number(schedule.expected_judge_count || 3),
      assigned_judge_ids: Array.isArray(schedule.assigned_judge_ids) ? schedule.assigned_judge_ids : [],
      is_unscheduled: false,
      items: {
        ...scheduleItem,
        id: String(scheduleItem.id ?? itemId),
        category_codes: normalizeCategoryCodes(scheduleItem.category_codes),
      },
      venues: schedule.venues ?? null,
    });
  }

  const unscheduledList: UnifiedJudgeProgram[] = [];
  for (const item of items ?? []) {
    if (!item?.id) continue;
    if (item.is_active === false || item.is_active === 0) continue;
    const itemId = String(item.id);
    if (scheduledItemIds.has(itemId)) continue;

    unscheduledList.push({
      id: `unscheduled:${itemId}`,
      item_id: itemId,
      festival_id: item.festival_id ?? null,
      tenant_id: item.tenant_id ?? null,
      venue_id: null,
      start_time: null,
      end_time: null,
      status: 'unscheduled',
      expected_judge_count: 3,
      assigned_judge_ids: [],
      is_postponed: false,
      is_unscheduled: true,
      items: {
        id: itemId,
        item_code: item.item_code ?? null,
        item_name_en: item.item_name_en ?? item.item_name_ml ?? item.item_code ?? 'Program',
        item_name_ml: item.item_name_ml ?? item.item_name_en ?? null,
        category_codes: normalizeCategoryCodes(item.category_codes),
        participation_type: item.participation_type ?? 'individual',
        item_type: item.item_type ?? null,
      },
      venues: null,
    });
  }

  unscheduledList.sort((a, b) => {
    const codeA = String(a.items.item_code ?? a.items.item_name_en ?? '').toLowerCase();
    const codeB = String(b.items.item_code ?? b.items.item_name_en ?? '').toLowerCase();
    return codeA.localeCompare(codeB);
  });

  return [...scheduledList, ...unscheduledList];
}
