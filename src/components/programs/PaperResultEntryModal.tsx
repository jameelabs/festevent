import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { Award, CheckCircle2, FileText, Search, X } from 'lucide-react-native';
import { Modal } from '@/components/ui/CoreModal';
import { SsfButton } from '@/components/ui/SsfButton';
import { apiClient } from '@/core/config/apiClient';
import { useFestival } from '@/core/hooks/useFestival';
import { normalizePointsConfig } from '@/core/utils/flexiblePointsEngine';
import {
  computePaperResultRows,
  formatRankLabel,
  type PaperEntryManualOverride,
} from '@/core/utils/paperResultUtils';
import { coreColor } from '@/constants/coreTheme';
import { ui } from '@/constants/designSystem';

interface PaperRegistrationRow {
  registration_id: string;
  participant_id: string | null;
  participant_name: string;
  chest_number: string | null;
  code_letter: string | null;
  category_code: string | null;
  organisation_id: string | null;
  organisation_name: string | null;
  is_group: boolean;
  member_count: number;
  member_names: string[];
  existing_result: {
    id: string;
    total_score?: number | null;
    rank?: number | null;
    grade?: string | null;
    points_awarded?: number | null;
    published?: boolean | number;
    result_status?: string | null;
  } | null;
}

interface PaperResultEntryModalProps {
  visible: boolean;
  festivalId: string;
  item: {
    id: string;
    item_code?: string;
    item_name_en?: string;
    item_name_ml?: string;
    participation_type?: string;
  } | null;
  category?: string;
  onClose: () => void;
  onSaved: (message: string) => void;
}

const RANK_CHOICES: { label: string; value: number | null }[] = [
  { label: '—', value: null },
  { label: '1st', value: 1 },
  { label: '2nd', value: 2 },
  { label: '3rd', value: 3 },
];

const GRADE_CHOICES: { label: string; value: string | null }[] = [
  { label: '—', value: null },
  { label: 'A+', value: 'A+' },
  { label: 'A', value: 'A' },
  { label: 'B', value: 'B' },
  { label: 'C', value: 'C' },
];

export function PaperResultEntryModal({
  visible,
  festivalId,
  item,
  category,
  onClose,
  onSaved,
}: PaperResultEntryModalProps) {
  const { width, height } = useWindowDimensions();
  const { usePointsConfig } = useFestival();
  const { data: pointsConfigRaw } = usePointsConfig(festivalId);
  const flexiblePointsConfig = useMemo(() => normalizePointsConfig(pointsConfigRaw), [pointsConfigRaw]);

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [entries, setEntries] = useState<PaperRegistrationRow[]>([]);
  const [scheduleId, setScheduleId] = useState<string | null>(null);
  const [hasPublished, setHasPublished] = useState(false);
  const [search, setSearch] = useState('');
  const [maxScoreText, setMaxScoreText] = useState('100');

  const [scoresByReg, setScoresByReg] = useState<Record<string, string>>({});
  const [overridesByReg, setOverridesByReg] = useState<Record<string, PaperEntryManualOverride>>({});

  const isGroup = String(item?.participation_type ?? '').toLowerCase() === 'group';
  const maxScore = useMemo(() => {
    const parsed = Number(maxScoreText);
    return Number.isFinite(parsed) && parsed > 0 && parsed <= 1000 ? parsed : 100;
  }, [maxScoreText]);

  useEffect(() => {
    if (!visible || !item?.id || !festivalId) return;
    let active = true;
    const load = async () => {
      setLoading(true);
      setLoadError('');
      setSaveError('');
      try {
        const { data, error } = await apiClient.rpc('get_program_paper_results', {
          p_festival_id: festivalId,
          p_item_id: item.id,
        });
        if (!active) return;
        if (error) throw new Error(error.message || 'Could not load program participants and results.');
        const rows = Array.isArray(data?.entries) ? (data.entries as PaperRegistrationRow[]) : [];
        setEntries(rows);
        setScheduleId(data?.schedule?.id ? String(data.schedule.id) : null);
        setHasPublished(Boolean(data?.has_published_results));

        const initialScores: Record<string, string> = {};
        const initialOverrides: Record<string, PaperEntryManualOverride> = {};
        for (const row of rows) {
          if (row.existing_result) {
            const score = row.existing_result.total_score;
            if (score !== null && score !== undefined && Number(score) > 0) {
              initialScores[row.registration_id] = String(score);
            }
            const override: PaperEntryManualOverride = {};
            if (row.existing_result.rank != null) override.rank = Number(row.existing_result.rank);
            if (row.existing_result.grade != null) override.grade = String(row.existing_result.grade);
            if (Object.keys(override).length > 0) {
              initialOverrides[row.registration_id] = override;
            }
          }
        }
        setScoresByReg(initialScores);
        setOverridesByReg(initialOverrides);
      } catch (err: any) {
        if (active) setLoadError(err?.message || 'Could not load participants for this program.');
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [visible, item?.id, festivalId]);

  const computedRows = useMemo(
    () =>
      computePaperResultRows({
        entries: entries.map((e) => ({
          registration_id: e.registration_id,
          member_count: e.member_count,
        })),
        scoresByReg,
        overridesByReg,
        config: flexiblePointsConfig,
        isGroup,
        itemId: item?.id,
        maxScore,
      }),
    [entries, scoresByReg, overridesByReg, flexiblePointsConfig, isGroup, item?.id, maxScore],
  );

  const computedByReg = useMemo(
    () => new Map(computedRows.map((row) => [row.registration_id, row])),
    [computedRows],
  );

  const visibleEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter((row) =>
      `${row.participant_name} ${row.chest_number ?? ''} ${row.code_letter ?? ''} ${row.organisation_name ?? ''}`
        .toLowerCase()
        .includes(q),
    );
  }, [entries, search]);

  const filledCount = useMemo(
    () => computedRows.filter((r) => r.total_score !== null || r.rank !== null || r.grade !== null).length,
    [computedRows],
  );

  const handleSave = async (publish: boolean) => {
    if (!item?.id || !festivalId || saving) return;
    const payloadEntries = computedRows
      .filter((r) => r.total_score !== null || r.rank !== null || r.grade !== null)
      .map((r) => ({
        registration_id: r.registration_id,
        total_score: r.total_score,
        max_score: maxScore,
        rank: r.rank,
        grade: r.grade,
        points_awarded: r.points_awarded,
        rank_points: r.rank_points,
        grade_points: r.grade_points,
      }));

    if (payloadEntries.length === 0) {
      setSaveError('Enter marks, rank, or grade for at least one participant before saving.');
      return;
    }

    setSaving(true);
    setSaveError('');
    try {
      const { data, error } = await apiClient.rpc('save_program_paper_results', {
        p_festival_id: festivalId,
        p_item_id: item.id,
        p_schedule_id: scheduleId,
        p_publish: publish,
        p_entries: payloadEntries,
      });
      if (error) throw new Error(error.message || 'Failed to save paper results.');
      const savedCount = Number(data?.saved_count ?? payloadEntries.length);
      const programLabel = item.item_name_en || item.item_name_ml || item.item_code || 'this program';
      onSaved(
        publish
          ? `Published results for ${savedCount} participant(s) in ${programLabel} directly to the Public Leaderboard.`
          : `Saved results for ${savedCount} participant(s) in ${programLabel} to the Tally Area. Open Result Tally & Publish to check team points and publish.`,
      );
    } catch (err: any) {
      setSaveError(err?.message || 'Could not save paper results.');
    } finally {
      setSaving(false);
    }
  };

  const modalWidth = Math.max(0, Math.min(width - 24, 860));
  const modalHeight = Math.max(0, Math.min(height - 32, 740));

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={() => !saving && onClose()}>
      <View className="flex-1 items-center justify-center bg-core-surface-strong-black/45 p-3">
        <View
          testID="paper-result-entry-modal"
          style={{ width: modalWidth, maxHeight: modalHeight, backgroundColor: ui.colors.surface }}
          className="rounded-2xl border border-ui-border p-4 shadow-xl"
        >
          {/* Header */}
          <View className="mb-3 flex-row items-start justify-between gap-2 border-b border-ui-border pb-3">
            <View className="flex-1">
              <View className="flex-row items-center gap-2">
                <FileText size={18} color={coreColor('#0F766E', 'primaryText')} />
                <Text className="font-poppins-black text-base text-ui-text" numberOfLines={1}>
                  Direct Result Entry (Paper Judged)
                </Text>
                {hasPublished && (
                  <View className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5">
                    <Text className="font-poppins-bold text-[10px] text-emerald-800">Published</Text>
                  </View>
                )}
              </View>
              <Text className="mt-1 font-poppins text-xs text-ui-text-muted">
                {item?.item_name_en || item?.item_name_ml || item?.item_code}
                {item?.item_code ? ` (${item.item_code})` : ''}
                {category ? ` · ${category}` : ''}
                {` · ${isGroup ? 'Group' : 'Individual'}`}
              </Text>
            </View>
            <TouchableOpacity
              onPress={() => !saving && onClose()}
              accessibilityRole="button"
              accessibilityLabel="Close paper result entry"
              className="h-9 w-9 items-center justify-center rounded-lg border border-ui-border bg-core-surface-white"
            >
              <X size={18} color={ui.colors.textMuted} />
            </TouchableOpacity>
          </View>

          {/* Active Points Summary & Max Score */}
          <View className="mb-3 flex-row flex-wrap items-center justify-between gap-2 rounded-xl border border-ui-border bg-ui-muted/50 px-3 py-2">
            <View className="flex-1">
              <Text className="font-poppins-bold text-[11px] text-ui-text">
                Points Rule: 1st {Number.isFinite(flexiblePointsConfig.rankPoints[0]) ? flexiblePointsConfig.rankPoints[0] : 5} · 2nd {Number.isFinite(flexiblePointsConfig.rankPoints[1]) ? flexiblePointsConfig.rankPoints[1] : 3} · 3rd {Number.isFinite(flexiblePointsConfig.rankPoints[2]) ? flexiblePointsConfig.rankPoints[2] : 1}
                {'  |  '}
                Grades: A+ ({Number.isFinite(flexiblePointsConfig.thresholds?.aPlus) ? flexiblePointsConfig.thresholds.aPlus : 80}%+), A ({Number.isFinite(flexiblePointsConfig.thresholds?.a) ? flexiblePointsConfig.thresholds.a : 70}%+), B ({Number.isFinite(flexiblePointsConfig.thresholds?.b) ? flexiblePointsConfig.thresholds.b : 60}%+), C ({Number.isFinite(flexiblePointsConfig.thresholds?.c) ? flexiblePointsConfig.thresholds.c : 50}%+)
              </Text>
              <Text className="font-poppins text-[10px] text-ui-text-muted">
                Enter marks to auto-calculate Rank &amp; Grade, or tap Rank/Grade pills directly from paper sheets.
              </Text>
            </View>
            <View className="flex-row items-center gap-1.5">
              <Text className="font-poppins-bold text-[11px] text-ui-text-muted">Max Mark:</Text>
              <TextInput
                value={maxScoreText}
                onChangeText={setMaxScoreText}
                keyboardType="numeric"
                accessibilityLabel="Maximum mark"
                className="h-8 w-16 rounded-lg border border-ui-border bg-core-surface-white px-2 text-center font-poppins-bold text-xs text-ui-text outline-none"
              />
            </View>
          </View>

          {/* Search Bar */}
          {entries.length > 0 && (
            <View className="mb-3 h-10 flex-row items-center rounded-lg border border-ui-border bg-core-surface-white px-3">
              <Search size={15} color={coreColor('#64748B', 'textMuted')} />
              <TextInput
                value={search}
                onChangeText={setSearch}
                placeholder="Search participant, chest number, or team..."
                className="ml-2 flex-1 font-poppins text-xs text-ui-text outline-none"
              />
              <Text className="font-poppins-bold text-[11px] text-ui-text-muted">
                {filledCount}/{entries.length} entered
              </Text>
            </View>
          )}

          {/* Body */}
          {loading ? (
            <View className="items-center justify-center py-12">
              <ActivityIndicator size="small" color={coreColor('#0F766E', 'primaryText')} />
              <Text className="mt-2 font-poppins text-xs text-ui-text-muted">Loading registered participants…</Text>
            </View>
          ) : loadError ? (
            <View className="rounded-xl border border-core-danger-soft-red-200 bg-core-danger-soft-red-50 p-4">
              <Text className="font-poppins-bold text-xs text-core-danger-red-700">{loadError}</Text>
            </View>
          ) : entries.length === 0 ? (
            <View className="items-center rounded-xl border border-ui-border bg-ui-muted/40 p-8">
              <Award size={32} color={ui.colors.textMuted} />
              <Text className="mt-2 font-poppins-bold text-sm text-ui-text">No participants assigned yet</Text>
              <Text className="mt-1 text-center font-poppins text-xs text-ui-text-muted">
                Assign participants to this program first using the Assign button, then return here to enter paper results.
              </Text>
            </View>
          ) : (
            <ScrollView style={{ maxHeight: 380 }} keyboardShouldPersistTaps="handled" className="mb-3">
              <View className="gap-y-2.5">
                {visibleEntries.map((row) => {
                  const computed = computedByReg.get(row.registration_id);
                  const scoreVal = scoresByReg[row.registration_id] ?? '';
                  const currentRank = computed?.rank ?? null;
                  const currentGrade = computed?.grade ?? null;
                  const hasOverrideRank = overridesByReg[row.registration_id]?.rank !== undefined;
                  const hasOverrideGrade = overridesByReg[row.registration_id]?.grade !== undefined;

                  return (
                    <View
                      key={row.registration_id}
                      className="rounded-xl border border-ui-border bg-core-surface-white p-3"
                    >
                      <View className="flex-row flex-wrap items-center justify-between gap-2">
                        <View className="min-w-[180px] flex-1">
                          <Text className="font-poppins-bold text-sm text-ui-text">
                            {row.participant_name}
                            {row.chest_number ? ` · #${row.chest_number}` : ''}
                            {row.code_letter ? ` (Code ${row.code_letter})` : ''}
                          </Text>
                          <Text className="font-poppins text-[11px] text-ui-text-muted">
                            {row.organisation_name || 'No Team'}
                            {row.is_group ? ` · ${row.member_count} members` : ''}
                          </Text>
                        </View>

                        {/* Mark input */}
                        <View className="flex-row items-center gap-2">
                          <View className="items-end">
                            <Text className="font-poppins-bold text-[10px] text-ui-text-muted">Mark / {maxScore}</Text>
                            <TextInput
                              value={scoreVal}
                              onChangeText={(text) => {
                                setSaveError('');
                                setScoresByReg((prev) => ({ ...prev, [row.registration_id]: text }));
                                // Clear manual overrides when typing a new mark so auto-rank/grade updates immediately
                                if (hasOverrideRank || hasOverrideGrade) {
                                  setOverridesByReg((prev) => {
                                    const next = { ...prev };
                                    delete next[row.registration_id];
                                    return next;
                                  });
                                }
                              }}
                              keyboardType="numeric"
                              placeholder="0–100"
                              accessibilityLabel={`Paper mark for ${row.participant_name}`}
                              className="mt-0.5 h-9 w-20 rounded-lg border border-ui-border bg-ui-muted/30 px-2 text-center font-poppins-bold text-xs text-ui-text outline-none"
                            />
                          </View>

                          {/* Points preview */}
                          <View className="min-w-[78px] items-center rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5">
                            <Text className="font-poppins-bold text-xs text-emerald-800">
                              {computed?.points_awarded ?? 0} pts
                            </Text>
                            <Text className="font-poppins text-[9px] text-emerald-700">
                              {formatRankLabel(currentRank)} · {currentGrade || 'No Grd'}
                            </Text>
                          </View>
                        </View>
                      </View>

                      {/* Direct Rank & Grade Pills (for paper sheets without marks or manual adjustment) */}
                      <View className="mt-2.5 flex-row flex-wrap items-center justify-between gap-2 border-t border-ui-border pt-2">
                        <View className="flex-row items-center gap-1">
                          <Text className="mr-1 font-poppins-bold text-[10px] text-ui-text-muted">Rank:</Text>
                          {RANK_CHOICES.map((choice) => {
                            const active = currentRank === choice.value;
                            return (
                              <TouchableOpacity
                                key={choice.label}
                                accessibilityRole="button"
                                accessibilityLabel={`Set rank ${choice.label} for ${row.participant_name}`}
                                onPress={() => {
                                  setSaveError('');
                                  setOverridesByReg((prev) => ({
                                    ...prev,
                                    [row.registration_id]: {
                                      ...prev[row.registration_id],
                                      rank: choice.value,
                                    },
                                  }));
                                }}
                                className={`rounded-md border px-2 py-1 ${
                                  active
                                    ? 'border-button-border bg-button-primary'
                                    : 'border-ui-border bg-core-surface-white'
                                }`}
                              >
                                <Text className={`font-poppins-bold text-[10px] ${active ? 'text-button-foreground' : 'text-ui-text'}`}>
                                  {choice.label}
                                </Text>
                              </TouchableOpacity>
                            );
                          })}
                        </View>

                        <View className="flex-row items-center gap-1">
                          <Text className="mr-1 font-poppins-bold text-[10px] text-ui-text-muted">Grade:</Text>
                          {GRADE_CHOICES.map((choice) => {
                            const active = currentGrade === choice.value;
                            return (
                              <TouchableOpacity
                                key={choice.label}
                                accessibilityRole="button"
                                accessibilityLabel={`Set grade ${choice.label} for ${row.participant_name}`}
                                onPress={() => {
                                  setSaveError('');
                                  setOverridesByReg((prev) => ({
                                    ...prev,
                                    [row.registration_id]: {
                                      ...prev[row.registration_id],
                                      grade: choice.value,
                                    },
                                  }));
                                }}
                                className={`rounded-md border px-2 py-1 ${
                                  active
                                    ? 'border-core-success-emerald-600 bg-core-success-soft-emerald-100'
                                    : 'border-ui-border bg-core-surface-white'
                                }`}
                              >
                                <Text className={`font-poppins-bold text-[10px] ${active ? 'text-core-success-emerald-800' : 'text-ui-text'}`}>
                                  {choice.label}
                                </Text>
                              </TouchableOpacity>
                            );
                          })}
                        </View>
                      </View>
                    </View>
                  );
                })}
              </View>
            </ScrollView>
          )}

          {!!saveError && (
            <View className="mb-3 rounded-xl border border-core-danger-soft-red-200 bg-core-danger-soft-red-50 p-2.5">
              <Text className="font-poppins-bold text-xs text-core-danger-red-700">{saveError}</Text>
            </View>
          )}

          {/* Plain-language tip for non-technical coordinators */}
          {entries.length > 0 && (
            <View className="mb-2.5 rounded-lg border border-blue-100 bg-blue-50/70 px-3 py-2">
              <Text className="font-poppins text-[11px] text-slate-700">
                <Text className="font-poppins-bold text-slate-900">Recommended: </Text>
                Click <Text className="font-poppins-bold text-blue-700">Save to Tally Area</Text> to store this program privately and see live team point changes before publishing to the public.
              </Text>
            </View>
          )}

          {/* Footer actions */}
          <View className="flex-row flex-wrap items-center justify-end gap-2 border-t border-ui-border pt-3">
            <SsfButton label="Cancel" variant="outline" size="sm" onPress={onClose} disabled={saving} />
            {entries.length > 0 && (
              <>
                <TouchableOpacity
                  onPress={() => void handleSave(false)}
                  disabled={saving || filledCount === 0}
                  accessibilityRole="button"
                  accessibilityLabel="Save results to Tally Area"
                  testID="save-to-tally-area-btn"
                  className={`h-9 flex-row items-center gap-1.5 rounded-lg px-4 ${
                    saving || filledCount === 0 ? 'bg-button-primary/40' : 'bg-button-primary'
                  }`}
                >
                  <FileText size={14} color={ui.colors.buttonForeground} />
                  <Text className="font-poppins-bold text-xs text-button-foreground">
                    {saving ? 'Saving…' : 'Save to Tally Area'}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => void handleSave(true)}
                  disabled={saving || filledCount === 0}
                  accessibilityRole="button"
                  accessibilityLabel="Publish results immediately to public"
                  className={`h-9 flex-row items-center gap-1.5 rounded-lg border px-3.5 ${
                    saving || filledCount === 0
                      ? 'border-emerald-200 bg-emerald-50/50'
                      : 'border-emerald-600 bg-emerald-50'
                  }`}
                >
                  <CheckCircle2 size={14} color="#00854D" />
                  <Text className="font-poppins-bold text-xs text-emerald-800">
                    {saving ? 'Publishing…' : 'Publish Immediately'}
                  </Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
}
