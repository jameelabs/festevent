import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import {
  AlertTriangle,
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  ShieldCheck,
  Sparkles,
  Wand2,
} from 'lucide-react-native';
import { ui } from '@/constants/designSystem';
import { SsfCard } from '@/components/ui/SsfCard';
import { SsfButton } from '@/components/ui/SsfButton';
import { useFestival } from '@/core/hooks/useFestival';
import { useAuthStore } from '@/core/store/authStore';
import { apiClient } from '@/core/config/apiClient';
import {
  detectScheduleConflicts,
  findNextFreeSlotForSchedule,
  generateClashFreePlan,
  type ProposedScheduleSlot,
  type ScheduleSlotInput,
} from '@/core/utils/autoScheduleEngine';

export default function AutoScheduleAndConflictsScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { width } = useWindowDimensions();
  const isWide = Platform.OS === 'web' && width >= 960;
  const tenantId = useAuthStore((s) => s.tenant_id);
  const { useActiveFestival, useItems } = useFestival();
  const { data: festival, isLoading: festLoading } = useActiveFestival();
  const { data: allItems = [] } = useItems(festival?.id);

  const [activeTab, setActiveTab] = useState<'conflicts' | 'auto'>('conflicts');
  const [startDateIso, setStartDateIso] = useState(() => new Date().toISOString().slice(0, 10));
  const [slotMinutes, setSlotMinutes] = useState('45');
  const [bufferMinutes, setBufferMinutes] = useState('15');
  const [selectedVenueIds, setSelectedVenueIds] = useState<string[]>([]);
  const [proposals, setProposals] = useState<ProposedScheduleSlot[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [applyingPlan, setApplyingPlan] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  const venuesQuery = useQuery({
    queryKey: ['conflicts-venues', tenantId, festival?.id],
    enabled: !!festival?.id,
    queryFn: async () => {
      const { data } = await apiClient
        .from('venues')
        .select('id, name')
        .eq('festival_id', festival!.id)
        .order('name')
        .returns<{ id: string; name: string }[]>();
      return data ?? [];
    },
  });

  const schedulesQuery = useQuery({
    queryKey: ['conflicts-schedules', tenantId, festival?.id],
    enabled: !!festival?.id,
    queryFn: async () => {
      const { data } = await apiClient
        .from('schedules')
        .select('id, item_id, venue_id, start_time, end_time, status')
        .eq('festival_id', festival!.id)
        .order('start_time')
        .returns<any[]>();
      return data ?? [];
    },
  });

  const registrationsQuery = useQuery({
    queryKey: ['conflicts-regs', tenantId, festival?.id],
    enabled: !!festival?.id,
    queryFn: async () => {
      const { data } = await apiClient
        .from('registrations')
        .select('item_id, participant_id, group_leader_participant_id, participants:participant_id(name)')
        .eq('festival_id', festival!.id)
        .returns<any[]>();
      return data ?? [];
    },
  });

  const venues = useMemo(() => venuesQuery.data ?? [], [venuesQuery.data]);
  const venueMap = useMemo(() => new Map(venues.map((v) => [v.id, v.name])), [venues]);
  const itemMap = useMemo(
    () => new Map((allItems as any[]).map((i) => [i.id, i.item_name_en || i.item_name_ml || i.item_code || 'Programme'])),
    [allItems],
  );

  const participantsByItem = useMemo(() => {
    const map = new Map<string, { id: string; name: string }[]>();
    for (const reg of registrationsQuery.data ?? []) {
      const itemId = reg.item_id;
      const pid = reg.participant_id || reg.group_leader_participant_id;
      if (!itemId || !pid) continue;
      const list = map.get(itemId) ?? [];
      if (!list.some((p) => p.id === pid)) {
        list.push({ id: pid, name: reg.participants?.name || `Participant ${String(pid).slice(0, 6)}` });
      }
      map.set(itemId, list);
    }
    return map;
  }, [registrationsQuery.data]);

  const scheduleSlots = useMemo<ScheduleSlotInput[]>(
    () =>
      (schedulesQuery.data ?? []).map((row) => ({
        id: row.id,
        item_id: row.item_id,
        item_name: itemMap.get(row.item_id) || 'Programme',
        venue_id: row.venue_id ?? null,
        venue_name: (row.venue_id && venueMap.get(row.venue_id)) || 'Unassigned Venue',
        scheduled_start: row.start_time ?? row.scheduled_start,
        scheduled_end: row.end_time ?? row.scheduled_end,
        status: row.status,
      })),
    [schedulesQuery.data, itemMap, venueMap],
  );

  const conflicts = useMemo(
    () => detectScheduleConflicts(scheduleSlots, participantsByItem),
    [scheduleSlots, participantsByItem],
  );

  const scheduledItemIds = useMemo(() => new Set(scheduleSlots.map((s) => s.item_id)), [scheduleSlots]);
  const unscheduledItems = useMemo(
    () =>
      (allItems as any[])
        .filter((i) => i?.id && !scheduledItemIds.has(i.id))
        .map((i) => ({
          id: i.id,
          name: i.item_name_en || i.item_name_ml || i.item_code || 'Programme',
          item_code: i.item_code,
          duration_minutes: i.duration_minutes ? Number(i.duration_minutes) : null,
        })),
    [allItems, scheduledItemIds],
  );

  const activeVenuesForAuto = useMemo(
    () => (selectedVenueIds.length > 0 ? venues.filter((v) => selectedVenueIds.includes(v.id)) : venues),
    [venues, selectedVenueIds],
  );

  const handleResolveConflict = async (target: ScheduleSlotInput) => {
    setBusyId(target.id);
    setFeedback(null);
    try {
      const nextSlot = findNextFreeSlotForSchedule(target, scheduleSlots, participantsByItem, 15);
      const { error } = await apiClient
        .from('schedules')
        .update({
          start_time: nextSlot.scheduled_start,
          end_time: nextSlot.scheduled_end,
        })
        .eq('id', target.id);
      if (error) throw new Error(error.message);
      setFeedback({
        tone: 'ok',
        text: `Shifted "${target.item_name}" to ${new Date(nextSlot.scheduled_start).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} with zero clashes.`,
      });
      await queryClient.invalidateQueries({ queryKey: ['conflicts-schedules'] });
    } catch (err) {
      setFeedback({ tone: 'err', text: err instanceof Error ? err.message : 'Unable to shift schedule.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleGeneratePreview = () => {
    setFeedback(null);
    if (activeVenuesForAuto.length === 0) {
      setFeedback({ tone: 'err', text: 'Create at least one Venue under Schedules → Venues first.' });
      return;
    }
    if (unscheduledItems.length === 0) {
      setFeedback({ tone: 'ok', text: 'Every active programme is already scheduled.' });
      return;
    }
    const plan = generateClashFreePlan({
      unscheduledItems,
      venues: activeVenuesForAuto,
      existingSchedules: scheduleSlots,
      participantsByItem,
      startDateIso,
      slotDurationMinutes: Math.max(15, Number(slotMinutes) || 45),
      bufferMinutes: Math.max(0, Number(bufferMinutes) || 15),
    });
    setProposals(plan);
  };

  const handleApplyProposals = async () => {
    if (!festival || !tenantId || proposals.length === 0) return;
    setApplyingPlan(true);
    setFeedback(null);
    let createdCount = 0;
    try {
      for (const slot of proposals) {
        const { error } = await apiClient.from('schedules').insert({
          tenant_id: tenantId,
          festival_id: festival.id,
          item_id: slot.item.id,
          venue_id: slot.venue.id,
          start_time: slot.scheduled_start,
          end_time: slot.scheduled_end,
          status: 'scheduled',
        });
        if (error) throw new Error(error.message);
        createdCount += 1;
      }
      setProposals([]);
      setFeedback({
        tone: 'ok',
        text: `Auto-Schedule created ${createdCount} clash-free timetable ${createdCount === 1 ? 'entry' : 'entries'}.`,
      });
      await queryClient.invalidateQueries({ queryKey: ['conflicts-schedules'] });
    } catch (err) {
      setFeedback({ tone: 'err', text: err instanceof Error ? err.message : 'Unable to save timetable.' });
    } finally {
      setApplyingPlan(false);
    }
  };

  if (festLoading) {
    return (
      <View className="flex-1 items-center justify-center bg-ssf-bg">
        <ActivityIndicator />
      </View>
    );
  }

  return (
    <ScrollView
      className="flex-1 bg-ssf-bg"
      contentContainerStyle={{
        padding: isWide ? 28 : 16,
        paddingBottom: 96,
        maxWidth: 1120,
        width: '100%',
        alignSelf: 'center',
      }}
    >
      <View className="mb-4 flex-row items-center justify-between">
        <TouchableOpacity onPress={() => router.back()} className="flex-row items-center">
          <ArrowLeft size={18} color={ui.colors.primary} />
          <Text className="ml-2 font-poppins-bold text-sm text-ssf-text">Back to Schedules</Text>
        </TouchableOpacity>
      </View>

      <View className="mb-5 flex-row flex-wrap items-center justify-between gap-3">
        <View>
          <View className="flex-row items-center gap-2">
            <CalendarClock size={22} color={ui.colors.primary} />
            <Text className="font-poppins-bold text-2xl text-ssf-text">Auto-Schedule &amp; Conflicts Manager</Text>
          </View>
          <Text className="mt-1 font-poppins text-xs text-ssf-text-muted">
            Detect venue overlaps and participant clashes in real time, or auto-generate a clash-free timetable for unscheduled programmes.
          </Text>
        </View>

        <View className="flex-row rounded-xl border border-ssf-border bg-core-surface-white p-1">
          <Pressable
            onPress={() => setActiveTab('conflicts')}
            className={`rounded-lg px-3.5 py-2 ${activeTab === 'conflicts' ? 'bg-ssf-bg' : ''}`}
          >
            <Text className="font-poppins-bold text-xs text-ssf-text">
              Conflicts ({conflicts.length})
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setActiveTab('auto')}
            className={`rounded-lg px-3.5 py-2 ${activeTab === 'auto' ? 'bg-ssf-bg' : ''}`}
          >
            <Text className="font-poppins-bold text-xs text-ssf-text">
              Auto-Schedule ({unscheduledItems.length})
            </Text>
          </Pressable>
        </View>
      </View>

      {feedback && (
        <View
          className={`mb-4 flex-row items-center gap-2 rounded-xl border p-3.5 ${
            feedback.tone === 'ok'
              ? 'border-core-success-soft-emerald-200 bg-core-success-soft-emerald-50'
              : 'border-core-danger-red-200 bg-core-danger-red-50'
          }`}
        >
          <CheckCircle2 size={16} color={feedback.tone === 'ok' ? '#047857' : ui.colors.destructive} />
          <Text className="flex-1 font-poppins text-xs text-ssf-text">{feedback.text}</Text>
        </View>
      )}

      {/* TAB 1: CONFLICTS MANAGER */}
      {activeTab === 'conflicts' && (
        <View>
          {schedulesQuery.isLoading ? (
            <ActivityIndicator />
          ) : conflicts.length === 0 ? (
            <SsfCard className="items-center p-10">
              <ShieldCheck size={36} color="#047857" />
              <Text className="mt-3 font-poppins-bold text-lg text-ssf-text">Timetable is 100% Clash-Free</Text>
              <Text className="mt-1 text-center font-poppins text-xs text-ssf-text-muted">
                Checked {scheduleSlots.length} scheduled programmes across {venues.length} venues — zero venue overlaps and zero participant double-bookings found.
              </Text>
            </SsfCard>
          ) : (
            <View className="gap-3">
              {conflicts.map((conflict) => (
                <SsfCard key={conflict.id} className="border border-amber-300 p-4">
                  <View className="flex-row flex-wrap items-start justify-between gap-3">
                    <View className="flex-1">
                      <View className="flex-row items-center gap-2">
                        <AlertTriangle size={15} color="#D97706" />
                        <Text className="font-poppins-bold text-xs uppercase text-amber-800">
                          {conflict.kind === 'venue' ? 'Venue Overlap' : 'Participant Double-Booking'} · {conflict.overlapMinutes}m overlap
                        </Text>
                      </View>
                      <Text className="mt-1 font-poppins-bold text-sm text-ssf-text">
                        {conflict.scheduleA.item_name} ↔ {conflict.scheduleB.item_name}
                      </Text>
                      <Text className="mt-0.5 font-poppins text-xs text-ssf-text-muted">{conflict.detail}</Text>
                      {conflict.affectedParticipants.length > 0 && (
                        <Text className="mt-1 font-poppins text-[11px] text-amber-900">
                          Affected: {conflict.affectedParticipants.slice(0, 5).join(', ')}
                          {conflict.affectedParticipants.length > 5 ? ` +${conflict.affectedParticipants.length - 5} more` : ''}
                        </Text>
                      )}
                    </View>
                    <TouchableOpacity
                      disabled={busyId === conflict.scheduleB.id}
                      onPress={() => void handleResolveConflict(conflict.scheduleB)}
                      className="flex-row items-center rounded-xl bg-core-success-emerald-700 px-3.5 py-2.5"
                    >
                      <Wand2 size={14} color="#FFFFFF" />
                      <Text className="ml-1.5 font-poppins-bold text-xs text-white">
                        {busyId === conflict.scheduleB.id ? 'Shifting…' : `Auto-Shift "${conflict.scheduleB.item_name.slice(0, 18)}"`}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </SsfCard>
              ))}
            </View>
          )}
        </View>
      )}

      {/* TAB 2: AUTO-SCHEDULE GENERATOR */}
      {activeTab === 'auto' && (
        <View className="gap-4">
          <SsfCard className="p-5">
            <View className="mb-3 flex-row items-center gap-2">
              <Sparkles size={17} color={ui.colors.primary} />
              <Text className="font-poppins-bold text-base text-ssf-text">
                Clash-Free Timetable Generator ({unscheduledItems.length} Unscheduled Programmes)
              </Text>
            </View>

            <View className={isWide ? 'flex-row gap-3' : 'gap-2.5'}>
              <View className="flex-1">
                <Text className="mb-1 font-poppins-bold text-xs text-ssf-text">Start Date (YYYY-MM-DD)</Text>
                <TextInput
                  value={startDateIso}
                  onChangeText={setStartDateIso}
                  className="rounded-xl border border-ssf-border bg-ssf-bg p-3 font-poppins text-xs text-ssf-text"
                />
              </View>
              <View className="flex-1">
                <Text className="mb-1 font-poppins-bold text-xs text-ssf-text">Default Slot (mins)</Text>
                <TextInput
                  value={slotMinutes}
                  keyboardType="number-pad"
                  onChangeText={setSlotMinutes}
                  className="rounded-xl border border-ssf-border bg-ssf-bg p-3 font-poppins text-xs text-ssf-text"
                />
              </View>
              <View className="flex-1">
                <Text className="mb-1 font-poppins-bold text-xs text-ssf-text">Gap Buffer (mins)</Text>
                <TextInput
                  value={bufferMinutes}
                  keyboardType="number-pad"
                  onChangeText={setBufferMinutes}
                  className="rounded-xl border border-ssf-border bg-ssf-bg p-3 font-poppins text-xs text-ssf-text"
                />
              </View>
            </View>

            <Text className="mb-2 mt-4 font-poppins-bold text-xs text-ssf-text">
              Target Venues ({selectedVenueIds.length === 0 ? 'All Venues' : `${selectedVenueIds.length} Selected`})
            </Text>
            <View className="mb-4 flex-row flex-wrap gap-2">
              {venues.map((v) => {
                const picked = selectedVenueIds.includes(v.id);
                return (
                  <Pressable
                    key={v.id}
                    onPress={() =>
                      setSelectedVenueIds((prev) =>
                        prev.includes(v.id) ? prev.filter((id) => id !== v.id) : [...prev, v.id],
                      )
                    }
                    className={`rounded-xl border px-3 py-1.5 ${
                      picked ? 'border-core-success-emerald-700 bg-core-success-soft-emerald-50' : 'border-ssf-border bg-core-surface-white'
                    }`}
                  >
                    <Text className="font-poppins-bold text-xs text-ssf-text">{v.name}</Text>
                  </Pressable>
                );
              })}
            </View>

            <View className="flex-row flex-wrap gap-2">
              <SsfButton
                label="Generate Clash-Free Preview"
                onPress={handleGeneratePreview}
                disabled={unscheduledItems.length === 0 || venues.length === 0}
              />
              {proposals.length > 0 && (
                <SsfButton
                  label={applyingPlan ? 'Saving Timetable…' : `Apply ${proposals.length} Schedules`}
                  onPress={() => void handleApplyProposals()}
                  disabled={applyingPlan}
                />
              )}
            </View>
          </SsfCard>

          {proposals.length > 0 && (
            <SsfCard className="p-5">
              <Text className="mb-3 font-poppins-bold text-base text-ssf-text">
                Proposed Clash-Free Timetable ({proposals.length} Programmes)
              </Text>
              <View className="gap-2">
                {proposals.map((slot) => (
                  <View
                    key={slot.item.id}
                    className="flex-row flex-wrap items-center justify-between gap-2 rounded-xl border border-ssf-border bg-ssf-bg p-3"
                  >
                    <View>
                      <Text className="font-poppins-bold text-xs text-ssf-text">{slot.item.name}</Text>
                      <Text className="font-poppins text-[11px] text-ssf-text-muted">
                        {slot.venue.name} · {new Date(slot.scheduled_start).toLocaleDateString()} ·{' '}
                        {new Date(slot.scheduled_start).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} –{' '}
                        {new Date(slot.scheduled_end).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </Text>
                    </View>
                    <View
                      className={`rounded-md px-2.5 py-1 ${
                        slot.clashFree ? 'bg-core-success-soft-emerald-100' : 'bg-amber-100'
                      }`}
                    >
                      <Text
                        className={`font-poppins-bold text-[10px] ${
                          slot.clashFree ? 'text-core-success-emerald-800' : 'text-amber-800'
                        }`}
                      >
                        {slot.clashFree ? 'Clash-Free' : 'Manual Check'}
                      </Text>
                    </View>
                  </View>
                ))}
              </View>
            </SsfCard>
          )}
        </View>
      )}
    </ScrollView>
  );
}
