export interface ScheduleSlotInput {
  id: string;
  item_id: string;
  item_name: string;
  venue_id: string | null;
  venue_name: string;
  scheduled_start: string;
  scheduled_end: string;
  status?: string | null;
}

export interface VenueOption {
  id: string;
  name: string;
}

export interface UnscheduledItemInput {
  id: string;
  name: string;
  item_code?: string | null;
  duration_minutes?: number | null;
}

export interface DetectedConflict {
  id: string;
  kind: 'venue' | 'participant';
  scheduleA: ScheduleSlotInput;
  scheduleB: ScheduleSlotInput;
  overlapMinutes: number;
  detail: string;
  affectedParticipants: string[];
}

export interface ProposedScheduleSlot {
  item: UnscheduledItemInput;
  venue: VenueOption;
  scheduled_start: string;
  scheduled_end: string;
  clashFree: boolean;
}

function toMs(iso: string): number {
  const t = Date.parse(iso);
  return Number.isFinite(t) ? t : 0;
}

export function overlapDurationMinutes(
  startA: string,
  endA: string,
  startB: string,
  endB: string,
): number {
  const sA = toMs(startA);
  const eA = toMs(endA);
  const sB = toMs(startB);
  const eB = toMs(endB);
  if (!sA || !eA || !sB || !eB || eA <= sA || eB <= sB) return 0;
  const overlapStart = Math.max(sA, sB);
  const overlapEnd = Math.min(eA, eB);
  if (overlapEnd <= overlapStart) return 0;
  return Math.round((overlapEnd - overlapStart) / 60000);
}

export function detectScheduleConflicts(
  schedules: ScheduleSlotInput[],
  participantsByItem: Map<string, { id: string; name: string }[]>,
): DetectedConflict[] {
  const conflicts: DetectedConflict[] = [];
  const activeSchedules = schedules.filter((s) => s.status !== 'cancelled' && s.scheduled_start && s.scheduled_end);

  for (let i = 0; i < activeSchedules.length; i += 1) {
    for (let j = i + 1; j < activeSchedules.length; j += 1) {
      const a = activeSchedules[i];
      const b = activeSchedules[j];
      const overlap = overlapDurationMinutes(a.scheduled_start, a.scheduled_end, b.scheduled_start, b.scheduled_end);
      if (overlap <= 0) continue;

      if (a.venue_id && b.venue_id && a.venue_id === b.venue_id) {
        conflicts.push({
          id: `venue:${a.id}:${b.id}`,
          kind: 'venue',
          scheduleA: a,
          scheduleB: b,
          overlapMinutes: overlap,
          detail: `Both programmes are booked at ${a.venue_name || 'the same venue'} with a ${overlap} min overlap.`,
          affectedParticipants: [],
        });
      }

      const listA = participantsByItem.get(a.item_id) ?? [];
      const listB = participantsByItem.get(b.item_id) ?? [];
      if (listA.length > 0 && listB.length > 0) {
        const idsB = new Set(listB.map((p) => p.id));
        const shared = listA.filter((p) => idsB.has(p.id));
        if (shared.length > 0) {
          const names = shared.map((p) => p.name);
          conflicts.push({
            id: `participant:${a.id}:${b.id}`,
            kind: 'participant',
            scheduleA: a,
            scheduleB: b,
            overlapMinutes: overlap,
            detail: `${shared.length} ${shared.length === 1 ? 'participant is' : 'participants are'} scheduled in both programmes simultaneously.`,
            affectedParticipants: names,
          });
        }
      }
    }
  }

  return conflicts;
}

export function generateClashFreePlan(params: {
  unscheduledItems: UnscheduledItemInput[];
  venues: VenueOption[];
  existingSchedules: ScheduleSlotInput[];
  participantsByItem: Map<string, { id: string; name: string }[]>;
  startDateIso: string; // YYYY-MM-DD
  startHour?: number;
  endHour?: number;
  slotDurationMinutes?: number;
  bufferMinutes?: number;
}): ProposedScheduleSlot[] {
  const {
    unscheduledItems,
    venues,
    existingSchedules,
    participantsByItem,
    startDateIso,
    startHour = 9,
    endHour = 19,
    slotDurationMinutes = 45,
    bufferMinutes = 15,
  } = params;

  if (unscheduledItems.length === 0 || venues.length === 0) return [];

  const occupied: ScheduleSlotInput[] = [...existingSchedules];
  const proposals: ProposedScheduleSlot[] = [];

  // Sort items with the most participants first to reduce late-stage clashes.
  const orderedItems = unscheduledItems.slice().sort((a, b) => {
    const countA = participantsByItem.get(a.id)?.length ?? 0;
    const countB = participantsByItem.get(b.id)?.length ?? 0;
    return countB - countA;
  });

  const baseDate = new Date(`${startDateIso}T00:00:00`);
  if (Number.isNaN(baseDate.getTime())) return [];

  const stepMs = (slotDurationMinutes + bufferMinutes) * 60000;

  for (const item of orderedItems) {
    const duration = Math.max(15, item.duration_minutes || slotDurationMinutes);
    const durationMs = duration * 60000;
    const itemParticipants = new Set((participantsByItem.get(item.id) ?? []).map((p) => p.id));

    let chosen: ProposedScheduleSlot | null = null;

    // Try up to 7 consecutive festival days to find a completely clash-free slot.
    outer: for (let dayOffset = 0; dayOffset < 7; dayOffset += 1) {
      const dayStart = new Date(baseDate.getTime() + dayOffset * 86400000);
      dayStart.setHours(startHour, 0, 0, 0);
      const dayEnd = new Date(baseDate.getTime() + dayOffset * 86400000);
      dayEnd.setHours(endHour, 0, 0, 0);

      for (let slotStartMs = dayStart.getTime(); slotStartMs + durationMs <= dayEnd.getTime(); slotStartMs += stepMs) {
        const startIso = new Date(slotStartMs).toISOString();
        const endIso = new Date(slotStartMs + durationMs).toISOString();

        for (const venue of venues) {
          const venueBusy = occupied.some(
            (s) =>
              s.venue_id === venue.id &&
              overlapDurationMinutes(s.scheduled_start, s.scheduled_end, startIso, endIso) > 0,
          );
          if (venueBusy) continue;

          const participantBusy =
            itemParticipants.size > 0 &&
            occupied.some((s) => {
              if (overlapDurationMinutes(s.scheduled_start, s.scheduled_end, startIso, endIso) <= 0) {
                return false;
              }
              const otherParticipants = participantsByItem.get(s.item_id) ?? [];
              return otherParticipants.some((p) => itemParticipants.has(p.id));
            });
          if (participantBusy) continue;

          chosen = {
            item,
            venue,
            scheduled_start: startIso,
            scheduled_end: endIso,
            clashFree: true,
          };
          break outer;
        }
      }
    }

    if (!chosen) {
      const fallbackStart = new Date(baseDate.getTime());
      fallbackStart.setHours(startHour, 0, 0, 0);
      chosen = {
        item,
        venue: venues[0],
        scheduled_start: fallbackStart.toISOString(),
        scheduled_end: new Date(fallbackStart.getTime() + durationMs).toISOString(),
        clashFree: false,
      };
    }

    proposals.push(chosen);
    occupied.push({
      id: `proposed-${item.id}`,
      item_id: item.id,
      item_name: item.name,
      venue_id: chosen.venue.id,
      venue_name: chosen.venue.name,
      scheduled_start: chosen.scheduled_start,
      scheduled_end: chosen.scheduled_end,
    });
  }

  return proposals;
}

export function findNextFreeSlotForSchedule(
  target: ScheduleSlotInput,
  allSchedules: ScheduleSlotInput[],
  participantsByItem: Map<string, { id: string; name: string }[]>,
  bufferMinutes = 10,
): { scheduled_start: string; scheduled_end: string } {
  const startMs = toMs(target.scheduled_start) || Date.now();
  const endMs = toMs(target.scheduled_end) || startMs + 45 * 60000;
  const durationMs = Math.max(15 * 60000, endMs - startMs);
  const stepMs = Math.max(10, bufferMinutes) * 60000;
  const others = allSchedules.filter((s) => s.id !== target.id && s.status !== 'cancelled');
  const targetParticipants = new Set((participantsByItem.get(target.item_id) ?? []).map((p) => p.id));

  for (let probe = startMs + stepMs; probe < startMs + 48 * 3600000; probe += stepMs) {
    const startIso = new Date(probe).toISOString();
    const endIso = new Date(probe + durationMs).toISOString();

    const venueClash =
      !!target.venue_id &&
      others.some(
        (s) =>
          s.venue_id === target.venue_id &&
          overlapDurationMinutes(s.scheduled_start, s.scheduled_end, startIso, endIso) > 0,
      );
    if (venueClash) continue;

    const participantClash =
      targetParticipants.size > 0 &&
      others.some((s) => {
        if (overlapDurationMinutes(s.scheduled_start, s.scheduled_end, startIso, endIso) <= 0) return false;
        const otherPs = participantsByItem.get(s.item_id) ?? [];
        return otherPs.some((p) => targetParticipants.has(p.id));
      });
    if (participantClash) continue;

    return { scheduled_start: startIso, scheduled_end: endIso };
  }

  return {
    scheduled_start: new Date(endMs + stepMs).toISOString(),
    scheduled_end: new Date(endMs + stepMs + durationMs).toISOString(),
  };
}
