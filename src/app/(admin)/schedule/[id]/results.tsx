import { coreColor } from '@/constants/coreTheme';
import { AdminMarkEntryModal } from '../../../../components/ui/AdminMarkEntryModal';
import { DirectMarkEntryModal } from '../../../../components/ui/DirectMarkEntryModal';
import React, { useState } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, Modal, TextInput,
  ActivityIndicator,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { useGoBack } from '../../../../core/hooks/useGoBack';
import {
  ArrowLeft, CheckCircle2, ClipboardList, Globe, PenLine, Send,
} from 'lucide-react-native';
import { SsfCard } from '../../../../components/ui/SsfCard';
import { SsfButton } from '../../../../components/ui/SsfButton';
import { useJudges } from '../../../../core/hooks/useJudges';
import { useParticipants } from '../../../../core/hooks/useParticipants';
import { useSchedule } from '../../../../core/hooks/useSchedule';
import { useEntrySizes } from '../../../../core/hooks/useEntrySizes';
import { useFestival } from '../../../../core/hooks/useFestival';
import { useFestivalCategories } from '../../../../core/hooks/useFestivalCategories';
import { isGeneralCategoryCode } from '../../../../core/utils/generalCategory';
import {
  calculateFlexiblePoints,
  calculateGradeFromConfig,
  normalizePointsConfig,
  resolvePointBracket,
  validateFlexiblePointsConfig,
} from '../../../../core/utils/flexiblePointsEngine';
import { createRequestId } from '../../../../core/utils/requestId';
import { completeDirectMarks } from '../../../../core/utils/completeDirectMarks';
import { getScoringRulesForItem } from '../../../../core/utils/scoringRules';
import { useTenantFeatures } from '../../../../core/hooks/useTenantFeatures';
import {
  computeRegistrationMarkSummary,
  deriveEffectiveJudgeSummary,
  filterEligibleResultRegistrations,
  isMarkFinalized,
} from '../../../../core/utils/resultEntryHelpers';
import type { CompetitionPublication } from '../../../../types/scoring';

// ─── Constants ────────────────────────────────────────────────────────────────

type DirectMarkState = {
  marks: Record<number, number>;
  maxMark: number;
};

type ResultEntry = {
  registration_id: string;
  code_letter: string;
  rank: string | null;
  grade: string | null;
};

type ZeroMarkSummary = { registrationId: string; codeLetter: string; judges: string[] };

// ─── Main Page ────────────────────────────────────────────────────────────────
export default function ResultsPage() {
  const { id } = useLocalSearchParams();
  const router = useRouter();
  const queryClient = useQueryClient();
  const scheduleId = Array.isArray(id) ? id[0] : id;
  const goBack = useGoBack('/(admin)/schedule');

  const { schedules } = useSchedule();
  const schedule = schedules?.find((s: any) => s.id === scheduleId);
  const { settings: tenantFeatures } = useTenantFeatures(schedule?.tenant_id);
  const directEntryEnabled = tenantFeatures.modules.direct_entry;
  const judgePortalEnabled = tenantFeatures.modules.judge_portal;
  const { usePointsConfig, useActiveFestival } = useFestival();

  // Resolve festival_id: use schedule's festival_id if set, else fall back to active festival
  const { data: activeFestival } = useActiveFestival();
  const resolvedFestivalId: string | null = schedule?.festival_id ?? activeFestival?.id ?? null;
  const { data: festivalCategories = [] } = useFestivalCategories(resolvedFestivalId ?? undefined);

  const {
    useMarkEntries,
    useResults,
    publishResults: publishResultsMutation,
    unlockScheduleMarks,
    useJudgeSubmissionSummary,
  } = useJudges();

  const publication = React.useRef<{ signature: string; id: string } | null>(null);

  const { useScheduleRegistrations } = useParticipants();
  const { data: itemRegistrations, isLoading } = useScheduleRegistrations(scheduleId);
  const {
    data: markEntries,
    isLoading: markEntriesLoading,
    isError: markEntriesError,
  } = useMarkEntries(scheduleId, 30000, true);
  const registrations = React.useMemo(
    () => filterEligibleResultRegistrations(itemRegistrations as any[], markEntries as any[]),
    [itemRegistrations, markEntries],
  );
  // Label-only refreshes must not rerun score/rank calculation over unsaved
  // result edits. Participant eligibility changes still update these IDs.
  const registrationIdentity = registrations.map((registration: any) => registration.id).sort().join('|');
  const scoringRegistrationIds = React.useMemo(() => registrationIdentity ? registrationIdentity.split('|') : [], [registrationIdentity]);
  const { data: existingResults } = useResults(scheduleId);
  const { data: pointsConfig, error: pointsConfigError } = usePointsConfig(resolvedFestivalId ?? undefined);
  const {
    data: judgeSummary,
    isLoading: judgeSummaryLoading,
    isError: judgeSummaryError,
  } = useJudgeSubmissionSummary(scheduleId);
  const flexiblePointsConfig = React.useMemo(
    () => normalizePointsConfig(pointsConfig),
    [pointsConfig],
  );

  const scoringErrors = validateFlexiblePointsConfig(flexiblePointsConfig);

  const isGeneralItem = React.useMemo(() => {
    const codes = (schedule?.items?.category_codes as string[]) || [];
    return codes.some((code) => isGeneralCategoryCode(code, festivalCategories));
  }, [schedule?.items?.category_codes, festivalCategories]);

  // ── Mode selection ────────────────────────────────────────────────────────
  // 'none' = not chosen, 'marks' = judges used system, 'direct' = direct entry
  const [mode, setMode] = useState<'none' | 'marks' | 'direct'>('none');
  const [participantSearch, setParticipantSearch] = useState('');
  const visibleRegistrations = React.useMemo(() => {
    const term = participantSearch.trim().toLocaleLowerCase();
    if (mode !== 'direct' || !term) return registrations;
    return registrations.filter((reg: any) => [reg.code_letter, reg.participants?.chest_number]
      .some(value => String(value ?? '').toLocaleLowerCase().includes(term)));
  }, [registrations, participantSearch, mode]);
  const [manualGeneralSize, setManualGeneralSize] = useState<number | null>(null);

  // ── Result state ──────────────────────────────────────────────────────────
  const [results, setResults] = useState<Record<string, ResultEntry>>({});
  const [directMarks, setDirectMarks] = useState<Record<string, DirectMarkState>>({});
  const [directEntryModal, setDirectEntryModal] = useState<{ visible: boolean, regId: string, judgeIndex: number, participantName: string, codeLetter: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [published, setPublished] = useState(false);
  const [editingRegistration, setEditingRegistration] = useState<any>(null);
  const [showZeroMarkConfirmation, setShowZeroMarkConfirmation] = useState(false);
  const [zeroMarksExpanded, setZeroMarksExpanded] = useState(false);
  const [zeroMarkSummary, setZeroMarkSummary] = useState<ZeroMarkSummary[]>([]);
  const [zeroConfirmationSignature, setZeroConfirmationSignature] = useState('');
  
  const [officialBracket, setOfficialBracket] = useState<string>('');
  const [bracketManuallyOverridden, setBracketManuallyOverridden] = useState(false);
  const [forceRepublishConfirmed, setForceRepublishConfirmed] = useState(false);
  const [unlockDialogVisible, setUnlockDialogVisible] = useState(false);
  const [unlockCode, setUnlockCode] = useState('');
  const [unlockError, setUnlockError] = useState('');
  const [pendingTargetStage, setPendingTargetStage] = useState<'tally' | 'public'>('tally');
  const [confirmDirectPublish, setConfirmDirectPublish] = useState(false);
  const [confirmRepublishPrompt, setConfirmRepublishPrompt] = useState(false);
  const [actionBanner, setActionBanner] = useState<{
    tone: 'success' | 'error' | 'info';
    text: string;
    showTallyLink?: boolean;
  } | null>(null);

  const hasInitialized = React.useRef(false);
  const userPickedMode = React.useRef(false);

  // Auto-open judge marks view immediately when judge marks exist for this schedule
  React.useEffect(() => {
    if (!userPickedMode.current && mode === 'none' && judgePortalEnabled && (markEntries as any[] | undefined)?.length) {
      setMode('marks');
    }
  }, [mode, judgePortalEnabled, markEntries]);

  React.useEffect(() => {
    setOfficialBracket(schedule?.official_participant_bracket || '');
  }, [schedule?.id, schedule?.official_participant_bracket]);

  // Init results from existing results or registrations
  React.useEffect(() => {
    if (registrations && existingResults !== undefined) {
      setResults(prev => {
        let changed = false;
        const next = { ...prev };
        
        // Ensure all registrations exist in results
        (registrations as any[]).forEach(reg => {
          if (!next[reg.id]) {
            next[reg.id] = {
              registration_id: reg.id,
              code_letter: reg.code_letter,
              rank: null,
              grade: null,
            };
            changed = true;
          } else if (next[reg.id].code_letter !== reg.code_letter) {
            next[reg.id] = { ...next[reg.id], code_letter: reg.code_letter };
            changed = true;
          }
        });
        
        // Load existing results on first pass
        if (!hasInitialized.current) {
          const existingRows = existingResults as any[];
          const hasPublishedRows = existingRows.some(res =>
            res.published === true || res.result_status === 'published'
          );
          setPublished(hasPublishedRows);
          
          const savedMethod = existingRows.find(res => res.collection_method)?.collection_method;
          if (savedMethod === 'manual' || savedMethod === 'judges') {
            setMode(savedMethod === 'manual' ? 'direct' : 'marks');
          }
          
          existingRows.forEach(res => {
            const inputs = res.collection_method === 'manual' ? res.points_calculation?.inputs : null;
            if (Array.isArray(inputs) && inputs.length && inputs.every(input => Number.isFinite(input.total)
              && Number.isFinite(input.maximum) && input.maximum > 0 && input.maximum === inputs[0].maximum)) {
              setDirectMarks(current => current[res.registration_id] ? current : { ...current,
                [res.registration_id]: { maxMark: inputs[0].maximum, marks: Object.fromEntries(inputs.map((input, index) => [index + 1, input.total])) } });
            }
            if (next[res.registration_id]) {
              next[res.registration_id] = {
                ...next[res.registration_id],
                rank: res.rank ? res.rank.toString() + (res.rank === 1 ? 'st' : res.rank === 2 ? 'nd' : res.rank === 3 ? 'rd' : 'th') : null,
                grade: res.grade,
              };
            }
          });
          
          hasInitialized.current = true;
          changed = true;
        }
        
        return changed ? next : prev;
      });
    }
  }, [registrations, existingResults, schedule]);

  const isGroupEvent =
    schedule?.items?.participation_type === 'group'
    || (registrations as any[])?.some((registration) => registration.is_group_registration === true)
    || false;

  const { data: entrySizes } = useEntrySizes(scheduleId, registrations as any[]);
  const configuredGroupSize = React.useMemo(() => {
    const item = schedule?.items;
    const count = Number(item?.group_min_members);
    return item?.participation_type === 'group' && item?.source === 'custom'
      && Number.isSafeInteger(count) && count > 0 && count === Number(item?.group_max_members) ? count : null;
  }, [schedule?.items]);
  const defaultGroupSize = React.useMemo(() => {
    if (configuredGroupSize !== null) return configuredGroupSize;
    if (!entrySizes) return 1;
    const sizes = Object.values(entrySizes) as number[];
    if (sizes.length === 0) return 1;
    return Math.max(...sizes); // Safe assumption: all entries in a group event have the same size.
  }, [entrySizes, configuredGroupSize]);

  const effectiveGroupSize = React.useMemo(() => {
    if (isGeneralItem && flexiblePointsConfig.memberBracketsEnabled && configuredGroupSize === null && manualGeneralSize !== null)
      return manualGeneralSize;
    return defaultGroupSize;
  }, [isGeneralItem, manualGeneralSize, defaultGroupSize, configuredGroupSize, flexiblePointsConfig.memberBracketsEnabled]);

  const automaticBracket = resolvePointBracket(
    flexiblePointsConfig,
    effectiveGroupSize,
    isGroupEvent,
  );
  const resolvedBracketKey =
    !flexiblePointsConfig.memberBracketsEnabled || !isGroupEvent
      ? (automaticBracket?.key ?? '')
      : flexiblePointsConfig.autoBracketSelection && !bracketManuallyOverridden && !published
        ? automaticBracket?.key ?? officialBracket
        : officialBracket;

  // ── Judge marks helper ─────────────────────────────────────────────────────
  const getJudgeMarks = React.useCallback(
    (regId: string) =>
      (markEntries as any[])?.filter(m => m.registration_id === regId) ?? [],
    [markEntries],
  );

  const getMarkSummary = React.useCallback(
    (regId: string) => computeRegistrationMarkSummary(getJudgeMarks(regId)),
    [getJudgeMarks],
  );

  const getDirectMarkSummary = React.useCallback((regId: string) => {
    const entry = directMarks[regId];
    if (!entry || !entry.marks) return null;
    const values = Object.values(entry.marks);
    if (values.length === 0) return null;
    
    const sum = values.reduce((a, b) => a + b, 0);
    const rawAverage = sum / values.length;
    const maxMark = entry.maxMark;
    if (!Number.isFinite(maxMark) || maxMark <= 0) return null;
    const percentageAverage = (rawAverage / maxMark) * 100;
    
    return {
      rawAverage: Math.round(rawAverage * 100) / 100,
      percentageAverage,
      commonMaximum: maxMark,
      count: values.length,
    };
  }, [directMarks]);

  const getPointsPreview = (registrationId: string, grade: string | null, rank: string | null) => {
    if (published && !forceRepublishConfirmed) {
      const recorded = (existingResults as any[] | undefined)?.find(r => r.registration_id === registrationId);
      return { total: recorded?.points_awarded ?? '—', rankPts: recorded?.points_calculation?.rank_points ?? '—',
        gradePts: recorded?.points_calculation?.grade_points ?? '—', rule12Applies: recorded?.points_calculation?.rule12_applied === true };
    }
    const rankNum = typeof rank === 'string' ? parseInt(rank.replace(/\D/g, ''), 10) : null;
    
    if (scoringErrors.length || !resolvePointBracket(flexiblePointsConfig, effectiveGroupSize, isGroupEvent, resolvedBracketKey)) {
      return { total: '—', rankPts: '—', gradePts: '—', rule12Applies: false };
    }
    const calculation = calculateFlexiblePoints({
      grade,
      rank: Number.isFinite(rankNum) ? rankNum : null,
      groupSize: effectiveGroupSize,
      competingTeamsCount: (registrations as any[]).length,
      isGroup: isGroupEvent,
      config: flexiblePointsConfig,
      itemId: schedule?.item_id,
      bracketOverride: resolvedBracketKey,
    });

    return {
      ...calculation,
      rankPts: calculation.rankPoints,
      gradePts: calculation.gradePoints,
    };
  };

  const expectedJudges = schedule?.expected_judge_count || 3;
  const activeJudgeSummary = React.useMemo(
    () => deriveEffectiveJudgeSummary(judgeSummary as any[], markEntries as any[]),
    [judgeSummary, markEntries],
  );
  const assignedJudgeIds = React.useMemo(
    () => new Set(activeJudgeSummary.map((judge) => judge.judge_id)),
    [activeJudgeSummary],
  );
  const effectiveJudgeCount = activeJudgeSummary.length > 0 ? activeJudgeSummary.length : expectedJudges;
  const missingJudgeSlots = React.useCallback((reg: any): string[] => {
    if (mode === 'direct') {
      const marks = directMarks[reg.id]?.marks ?? {};
      const missing = Array.from({ length: expectedJudges }, (_, index) => index + 1)
        .filter(slot => marks[slot] === undefined)
        .map(slot => `Judge ${slot}`);
      const unexpected = Object.keys(marks)
        .map(Number)
        .filter(slot => !Number.isInteger(slot) || slot < 1 || slot > expectedJudges)
        .map(slot => `Unexpected Judge ${slot}`);
      const invalid = Object.entries(marks)
        .filter(([, total]) => !Number.isFinite(Number(total))
          || Number(total) < 0
          || !Number.isFinite(Number(directMarks[reg.id]?.maxMark))
          || Number(total) > Number(directMarks[reg.id]?.maxMark))
        .map(([slot]) => `Invalid Judge ${slot}`);
      return [...missing, ...unexpected, ...invalid];
    }

    const submittedJudgeIds = new Set(getJudgeMarks(reg.id)
      .filter((mark: any) => isMarkFinalized(mark)
        && assignedJudgeIds.has(mark.judge_id)
        && mark.total_mark !== null
        && mark.total_mark !== undefined
        && Number.isFinite(Number(mark.total_mark))
        && Number.isFinite(Number(mark.max_mark_snapshot ?? 100))
        && Number(mark.max_mark_snapshot ?? 100) > 0
        && Number(mark.total_mark) >= 0
        && Number(mark.total_mark) <= Number(mark.max_mark_snapshot ?? 100))
      .map((mark: any) => mark.judge_id));
    return activeJudgeSummary
      .filter((judge) => !submittedJudgeIds.has(judge.judge_id))
      .map((judge, index: number) => judge.judge_name || `Judge ${index + 1}`);
  }, [mode, directMarks, expectedJudges, getJudgeMarks, assignedJudgeIds, activeJudgeSummary]);

  // Overall readiness banner for the schedule
  const overallReadiness = React.useMemo(() => {
    if (published) return { label: 'Results Published Live', color: 'bg-core-success-soft-green-100', textColor: 'text-core-success-green-800' };

    const regs = (registrations as any[]) || [];
    if (!regs.length) return null;

    if (mode === 'marks' && activeJudgeSummary.length === 0) {
      return {
        label: 'Waiting for judges to be assigned or submit marks',
        color: 'bg-core-warning-soft-yellow-50',
        textColor: 'text-core-warning-yellow-700',
      };
    }

    let fullyReadyCount = 0;
    let anySubmissions = false;
    let anyDrafts = false;

    regs.forEach(reg => {
      const regMarks = getJudgeMarks(reg.id);
      const marksCount = mode === 'direct'
        ? Object.keys(directMarks[reg.id]?.marks ?? {}).length
        : regMarks.filter((mark: any) => isMarkFinalized(mark) && assignedJudgeIds.has(mark.judge_id)).length;
      if (marksCount > 0) anySubmissions = true;
      if (mode === 'marks' && regMarks.some((mark: any) => !isMarkFinalized(mark))) anyDrafts = true;
      if (missingJudgeSlots(reg).length === 0) fullyReadyCount++;
    });

    if (fullyReadyCount === regs.length && regs.length > 0) {
      return {
        label: `All ${effectiveJudgeCount} ${effectiveJudgeCount === 1 ? 'judge' : 'judges'} submitted — Ready to confirm & send to Tally`,
        color: 'bg-core-success-soft-green-50',
        textColor: 'text-core-success-green-700',
      };
    }
    if (anySubmissions || anyDrafts) {
      return {
        label: `${fullyReadyCount}/${regs.length} participants finalized${anyDrafts ? ' (draft marks visible below)' : ''}`,
        color: 'bg-core-warning-soft-orange-50',
        textColor: 'text-core-warning-orange-700',
      };
    }
    return { label: 'Waiting for judge submissions', color: 'bg-core-warning-soft-yellow-50', textColor: 'text-core-warning-yellow-700' };
  }, [registrations, effectiveJudgeCount, published, getJudgeMarks, mode, directMarks, activeJudgeSummary, assignedJudgeIds, missingJudgeSlots]);

  const hasAtLeastOneResult = React.useMemo(() => {
    return Object.values(results).some(
      r => (r.rank && r.rank !== '-') || (r.grade && r.grade !== '-')
    );
  }, [results]);

  const autoFill = React.useCallback(() => {
    if (!scoringRegistrationIds.length || (!forceRepublishConfirmed && (published ||
      (!hasInitialized.current && (existingResults as any[] | undefined)?.some(r => r.published === true || r.result_status === 'published'))))) return;

    // 1. Calculate avgs and grades
    const scores = scoringRegistrationIds.map(registrationId => {
      const markSummary = mode === 'direct' ? getDirectMarkSummary(registrationId) : getMarkSummary(registrationId);
      const normalizedAverage = markSummary?.percentageAverage ?? null;
      let grade = normalizedAverage !== null
        ? calculateGradeFromConfig(normalizedAverage, 100, flexiblePointsConfig)
        : null;
      // Convert null to '-'
      if (!grade) grade = '-';
      return {
        id: registrationId,
        avg: normalizedAverage ?? 0,
        grade,
      };
    });

    // 2. Assign consecutive ranks to distinct scores (1, 2, 2, 3).
    const sorted = [...scores].sort((a, b) => b.avg - a.avg);
    
    let currentRank = 0;
    let previousAvg = -1;
    const rankMapping: Record<string, string> = {};
    
    sorted.forEach((item) => {
      if (item.avg === 0) {
        rankMapping[item.id] = '-';
        return;
      }
      if (item.avg !== previousAvg) {
        currentRank += 1;
      }
      previousAvg = item.avg;
      
      let rStr = '-';
      if (currentRank === 1) rStr = '1st';
      else if (currentRank === 2) rStr = '2nd';
      else if (currentRank === 3) rStr = '3rd';
      else if (currentRank === 4) rStr = '4th';
      else if (currentRank === 5) rStr = '5th';
      
      rankMapping[item.id] = rStr;
    });

    setResults(prev => {
      const next = { ...prev };
      scores.forEach(s => {
        if (next[s.id]) {
          next[s.id] = {
            ...next[s.id],
            grade: s.grade,
            rank: rankMapping[s.id]
          };
        }
      });
      return next;
    });
  }, [scoringRegistrationIds, getMarkSummary, getDirectMarkSummary, flexiblePointsConfig, mode, published, forceRepublishConfirmed, existingResults]);

  // Run auto-calculation whenever in marks or direct mode and data is available
  React.useEffect(() => {
    if (mode === 'marks' || mode === 'direct') {
      autoFill();
    }
  }, [mode, autoFill, directMarks, markEntries]);

  // ── Save & Confirm (Tally Area by default, or Publish Now) ─────────────────
  const handlePublish = async (
    targetStage: 'tally' | 'public' = 'tally',
    confirmedZeroSignature?: string,
  ) => {
    setActionBanner(null);
    setConfirmDirectPublish(false);
    setPendingTargetStage(targetStage);

    if ((mode === 'direct' && !directEntryEnabled) || (mode === 'marks' && !judgePortalEnabled)) {
      const message = mode === 'direct' ? 'Direct Entry is disabled for this tenant.' : 'Judge Portal is disabled for this tenant.';
      setActionBanner({ tone: 'error', text: message });
      return;
    }
    if (pointsConfigError || !pointsConfig || scoringErrors.length) {
      const message = pointsConfigError?.message || scoringErrors[0] || 'Configure points before confirming results.';
      setActionBanner({ tone: 'error', text: message });
      return;
    }
    if (!resolvedBracketKey) {
      setActionBanner({ tone: 'error', text: 'Select the Official Participant Bracket before confirming.' });
      return;
    }

    let zeroSummary: ZeroMarkSummary[] = [];
    const confirmedMissingMarks: NonNullable<CompetitionPublication['confirmedMissingMarks']> = [];
    if (mode === 'marks' || mode === 'direct') {
      const regs = (registrations as any[]) || [];

      if (mode === 'marks') {
        if (markEntriesLoading || judgeSummaryLoading) {
          setActionBanner({ tone: 'info', text: 'Wait for judge marks to finish loading before confirming.' });
          return;
        }
        if (markEntriesError || judgeSummaryError || !markEntries) {
          setActionBanner({ tone: 'error', text: 'Judge marks could not be loaded. Refresh this page and try again.' });
          return;
        }
        if (activeJudgeSummary.length === 0) {
          setActionBanner({ tone: 'error', text: 'No judges have been assigned or submitted marks for this schedule yet.' });
          return;
        }
      }

      const missingRows = regs.flatMap(reg => {
        const missing = missingJudgeSlots(reg);
        return missing.length > 0 ? [`Code ${reg.code_letter || reg.participants?.chest_number || '—'}: ${missing.join(', ')}`] : [];
      });
      const hasInvalidDirectMarks = mode === 'direct' && regs.some(reg =>
        missingJudgeSlots(reg).some(slot => !/^Judge \d+$/.test(slot)));
      if (missingRows.length > 0 && hasInvalidDirectMarks) {
        setActionBanner({
          tone: 'error',
          text: `Some direct-entry marks are invalid (${missingRows.length} participant(s)). Review highlighted scores first.`,
        });
        return;
      }

      if (mode === 'marks') {
        for (const reg of regs) {
          for (const judge of activeJudgeSummary) {
            const mark = getJudgeMarks(reg.id).find((entry: any) => entry.judge_id === judge.judge_id);
            if (isMarkFinalized(mark)) {
              const maxSnapshot = Number(mark.max_mark_snapshot ?? 100);
              if (mark.total_mark == null || !Number.isFinite(Number(mark.total_mark)) || Number(mark.total_mark) < 0
                || !Number.isFinite(maxSnapshot) || maxSnapshot <= 0
                || Number(mark.total_mark) > maxSnapshot) {
                setActionBanner({
                  tone: 'error',
                  text: `Code ${reg.code_letter || '—'} has an invalid final mark. Review it before confirming.`,
                });
                return;
              }
            } else {
              confirmedMissingMarks.push({ registration_id: reg.id, judge_id: judge.judge_id,
                mark_id: mark?.id ?? null, updated_at: mark?.updated_at ?? null,
                snapshot: mark ? { criteria_scores: mark.criteria_scores ?? null, total_mark: mark.total_mark ?? null,
                  entry_mode_snapshot: mark.entry_mode_snapshot ?? null, max_mark_snapshot: mark.max_mark_snapshot ?? null,
                  criteria_snapshot: mark.criteria_snapshot ?? null, is_draft: mark.is_draft ?? null } : null });
            }
          }
        }
      }
      zeroSummary = regs.flatMap(reg => {
        const zeroJudges = mode === 'direct'
          ? Array.from({ length: expectedJudges }, (_, index) => index + 1)
            .filter(slot => directMarks[reg.id]?.marks?.[slot] === undefined || directMarks[reg.id]?.marks?.[slot] === 0)
            .map(slot => `Judge ${slot}`)
          : activeJudgeSummary.flatMap((judge, index: number) => {
            const mark = getJudgeMarks(reg.id).find((entry: any) => entry.judge_id === judge.judge_id);
            const name = judge.judge_name || `Judge ${index + 1}`;
            if (!mark) return [`${name}: 0`];
            if (!isMarkFinalized(mark)) return [`${name}: saved draft will be included`];
            return Number(mark.total_mark) === 0 ? [`${name}: 0`] : [];
          });
        return zeroJudges.length > 0 ? [{ registrationId: reg.id, codeLetter: reg.code_letter || reg.participants?.chest_number || '—', judges: zeroJudges }] : [];
      });
    }

    // Inline lock guard for republishing (no browser confirm popups)
    if (published && !forceRepublishConfirmed) {
      setConfirmRepublishPrompt(true);
      return;
    }

    const zeroSignature = JSON.stringify({ targetStage, zeroSummary, confirmedMissingMarks });
    if (zeroSummary.length > 0 && confirmedZeroSignature !== zeroSignature) {
      setZeroMarkSummary(zeroSummary);
      setZeroConfirmationSignature(zeroSignature);
      setZeroMarksExpanded(false);
      setShowZeroMarkConfirmation(true);
      return;
    }

    setSaving(true);
    try {
      if (!resolvedFestivalId) {
        throw new Error('Festival is missing for this schedule.');
      }

      let defaultMaximum: number | undefined;
      if ((mode === 'direct' && (registrations as any[]).some(registration => !directMarks[registration.id]))
        || (mode === 'marks' && confirmedMissingMarks.length > 0)) {
        if (!schedule) throw new Error('Schedule details are not loaded.');
        const rules = await getScoringRulesForItem(schedule.items?.item_name_en, schedule.items?.item_name_ml,
          schedule.items?.type, schedule.tenant_id, mode === 'direct' ? undefined : scheduleId as string);
        defaultMaximum = rules.total_marks;
      }

      const input: CompetitionPublication = {
        scheduleId: scheduleId as string,
        expectedVersion: flexiblePointsConfig.version,
        mode: mode === 'direct' ? 'manual' : 'judges',
        targetStage,
        bracket: resolvedBracketKey,
        groupSize: isGeneralItem && flexiblePointsConfig.memberBracketsEnabled && configuredGroupSize === null ? manualGeneralSize : null,
        requestId: '',
        ...(mode === 'marks' && confirmedMissingMarks.length ? { confirmedMissingMarks, zeroMaximum: defaultMaximum } : {}),
        entries: (registrations as any[]).map(registration => ({
          registration_id: registration.id,
          ...(mode === 'direct' ? { raw_marks: Object.entries(completeDirectMarks(directMarks[registration.id]?.marks ?? {}, expectedJudges))
            .map(([slot, total]) => ({
              judge_slot: Number(slot),
              total,
              maximum: directMarks[registration.id]?.maxMark ?? defaultMaximum ?? 0,
            }))
            .sort((left, right) => left.judge_slot - right.judge_slot) } : {}),
        })),
      };
      const signature = JSON.stringify(input);
      if (!publication.current || publication.current.signature !== signature) {
        publication.current = { signature, id: createRequestId() };
      }
      input.requestId = publication.current.id;
      await publishResultsMutation.mutateAsync(input);
      publication.current = null;

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['staged-program-results'] }),
        queryClient.invalidateQueries({ queryKey: ['admin-leaderboard'] }),
        queryClient.invalidateQueries({ queryKey: ['public-leaderboard'] }),
        queryClient.invalidateQueries({ queryKey: ['public-published-results'] }),
      ]);

      if (targetStage === 'public') {
        setPublished(true);
        setForceRepublishConfirmed(false);
        setActionBanner({
          tone: 'success',
          text: 'Results are now live on the Public Page and synced to Result Tally & Publish.',
          showTallyLink: true,
        });
      } else {
        setForceRepublishConfirmed(false);
        setActionBanner({
          tone: 'success',
          text: 'Confirmed and sent to the Result Tally Area. Preview live team points there before publishing to the public.',
          showTallyLink: true,
        });
      }
    } catch (e: any) {
      setActionBanner({ tone: 'error', text: e?.message || 'Could not confirm results.' });
    } finally {
      setSaving(false);
    }
  };

  const closeUnlockDialog = () => {
    setUnlockDialogVisible(false);
    setUnlockCode('');
    setUnlockError('');
  };

  const confirmUnlock = () => {
    if (unlockScheduleMarks.isPending) return;
    if (!schedule?.tenant_id || unlockCode.trim().toLowerCase() !== schedule.tenant_id.toLowerCase()) {
      setUnlockError('Tenant ID does not match this schedule.');
      return;
    }
    unlockScheduleMarks.mutate(scheduleId, {
      onSuccess: () => {
        setPublished(false);
        setForceRepublishConfirmed(false);
        closeUnlockDialog();
      },
    });
  };

  // ── UI helpers ─────────────────────────────────────────────────────────────
  if (isLoading) return <ActivityIndicator color={coreColor("#1B6B3A", 'primaryText')} style={{ marginTop: 60 }} />;

  // ── Mode selector screen ───────────────────────────────────────────────────
  if (mode === 'none') {
    return (
      <View className="flex-1 bg-ssf-bg">
        <View className="border-b border-ui-border bg-core-surface-white px-4 py-3">
          <View className="flex-row items-center mb-2">
            <TouchableOpacity onPress={goBack} className="mr-3 h-9 w-9 items-center justify-center rounded-lg border border-ui-border bg-core-surface-white">
              <ArrowLeft size={18} color={coreColor("#0F172A", 'overlay')} />
            </TouchableOpacity>
            <Text className="text-lg font-poppins-black text-ssf-text flex-1" numberOfLines={1}>
              Result Entry
            </Text>
          </View>
          <Text className="ml-12 text-[11px] font-poppins text-ssf-text-muted">
            {schedule?.items?.item_name_ml ?? 'Event'}
          </Text>
        </View>

        <View className="flex-1 px-4 pt-5 gap-y-3">
          <Text className="font-poppins-bold text-ssf-text text-lg mb-2 text-center">
            How were marks collected?
          </Text>

          {/* Mode A: Judges used the system */}
          {judgePortalEnabled && <TouchableOpacity
            onPress={() => {
              userPickedMode.current = true;
              setMode('marks');
            }}
            className="bg-core-surface-white border border-button-border rounded-lg p-4"
          >
            <View className="flex-row items-center gap-x-3 mb-2">
              <View className="w-10 h-10 rounded-full bg-ssf-primary/10 items-center justify-center">
                <ClipboardList size={20} color={coreColor("#1B6B3A", 'buttonText')} />
              </View>
              <View className="flex-1">
                <Text className="font-poppins-black text-ssf-text text-base">
                  Judges Used the System
                </Text>
                {(markEntries as any[] | undefined)?.length ? (
                  <Text className="font-poppins-bold text-xs text-emerald-700 mt-0.5">
                    {activeJudgeSummary.length} judge(s) already recorded marks — tap to review &amp; send to Tally
                  </Text>
                ) : null}
              </View>
            </View>
            <Text className="font-poppins text-ssf-text-muted text-sm">
              Review scores submitted in Judge Portal, verify calculated ranks &amp; grades, and send them to Result Tally &amp; Publish.
            </Text>
          </TouchableOpacity>}

          {/* Mode B: Direct entry */}
          {directEntryEnabled && (!markEntries || (markEntries as any[]).length === 0) && (
            <TouchableOpacity
              onPress={() => {
                userPickedMode.current = true;
                setMode('direct');
              }}
              className="bg-core-surface-white border border-core-border-gray-200 rounded-lg p-4"
            >
              <View className="flex-row items-center gap-x-3 mb-2">
                <View className="w-10 h-10 rounded-full bg-core-surface-muted-gray-100 items-center justify-center">
                  <PenLine size={20} color={coreColor("#6B7280", 'text')} />
                </View>
                <Text className="font-poppins-black text-ssf-text text-base">
                  Direct Entry (Manual)
                </Text>
              </View>
              <Text className="font-poppins text-ssf-text-muted text-sm">
                Enter paper marks directly when judges did not use the online Judge Portal.
              </Text>
            </TouchableOpacity>
          )}
          {!directEntryEnabled && !judgePortalEnabled && <Text className="font-poppins text-sm text-ssf-text-muted text-center">Result entry is disabled for this tenant. Existing published results remain available to review.</Text>}
        </View>
      </View>
    );
  }

  // ── Entry screen (shared for both modes) ──────────────────────────────────
  return (
    <View className="flex-1 bg-ssf-bg">
      {/* Header */}
      <View className="border-b border-ui-border bg-core-surface-white px-4 py-3">
        <View className="flex-row items-center mb-1">
          <TouchableOpacity
            onPress={() => {
              userPickedMode.current = true;
              setMode('none');
            }}
            className="mr-3 h-9 w-9 items-center justify-center rounded-lg border border-ui-border bg-core-surface-white"
          >
            <ArrowLeft size={18} color={coreColor("#0F172A", 'overlay')} />
          </TouchableOpacity>
          <Text className="text-lg font-poppins-black text-ssf-text flex-1" numberOfLines={1}>
            {mode === 'marks' ? 'Judge Marks Review & Confirmation' : 'Direct Mark Entry'}
          </Text>
        </View>
        <Text className="ml-12 text-[11px] font-poppins text-ssf-text-muted">
          {schedule?.items?.item_name_en || schedule?.items?.item_name_ml || 'Event'}
          {published && schedule?.official_participant_bracket && ` · Official Bracket: ${schedule.official_participant_bracket}`}
        </Text>
      </View>

      <ScrollView className="flex-1 px-3 pt-3" contentContainerStyle={{ width: '100%', maxWidth: 960, alignSelf: 'center' }}>
        {actionBanner && (
          <View
            testID="result-entry-status-banner"
            className={`mb-3 rounded-xl border px-3.5 py-3 ${
              actionBanner.tone === 'success'
                ? 'border-emerald-200 bg-emerald-50'
                : actionBanner.tone === 'error'
                  ? 'border-red-200 bg-red-50'
                  : 'border-indigo-200 bg-indigo-50'
            }`}
          >
            <View className="flex-row items-center justify-between gap-3 flex-wrap">
              <Text
                className={`flex-1 font-poppins-bold text-xs ${
                  actionBanner.tone === 'success'
                    ? 'text-emerald-800'
                    : actionBanner.tone === 'error'
                      ? 'text-red-700'
                      : 'text-indigo-800'
                }`}
              >
                {actionBanner.text}
              </Text>
              {actionBanner.showTallyLink && (
                <TouchableOpacity
                  accessibilityRole="button"
                  onPress={() => router.push('/(admin)/settings/leaderboard/result-tally' as any)}
                  className="rounded-lg bg-indigo-600 px-3 py-1.5"
                >
                  <Text className="font-poppins-bold text-xs text-white">Open Result Tally &amp; Publish</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        )}

        {(pointsConfigError || scoringErrors.length > 0) && <Text className="font-poppins text-core-danger-red-700 mb-3">{pointsConfigError?.message || scoringErrors[0]}</Text>}
        {/* Readiness Banner (marks mode only) */}
        {mode === 'marks' && overallReadiness && (
          <View className={`${overallReadiness.color} border border-core-warning-soft-amber-200 rounded-lg px-3 py-2.5 mb-3`}>
            <Text className={`font-poppins-bold text-[12px] ${overallReadiness.textColor}`}>
              {overallReadiness.label}
            </Text>
            {activeJudgeSummary.length > 0 && (
              <View className="mt-1.5 gap-y-0.5">
                {activeJudgeSummary.map((j, idx: number) => {
                  const submitted = new Set(((markEntries as any[]) ?? [])
                    .filter((entry: any) => entry.judge_id === j.judge_id
                      && isMarkFinalized(entry)
                      && scoringRegistrationIds.includes(entry.registration_id))
                    .map((entry: any) => entry.registration_id)).size;
                  const drafts = new Set(((markEntries as any[]) ?? [])
                    .filter((entry: any) => entry.judge_id === j.judge_id
                      && !isMarkFinalized(entry)
                      && scoringRegistrationIds.includes(entry.registration_id))
                    .map((entry: any) => entry.registration_id)).size;
                  const total = scoringRegistrationIds.length;
                  return (
                    <Text key={j.judge_id} className="font-poppins text-[11px] text-core-text-gray-600">
                      {idx + 1}. {j.judge_name}:{' '}
                      {submitted >= total && total > 0
                        ? `Submitted (${submitted}/${total})`
                        : submitted > 0
                          ? `${submitted}/${total} final${drafts > 0 ? ` · ${drafts} draft` : ''}`
                          : drafts > 0
                            ? `${drafts}/${total} saved draft`
                            : 'Pending'}
                    </Text>
                  );
                })}
              </View>
            )}
          </View>
        )}

          {/* General Item Member Slot & Warning */}
          {isGeneralItem && flexiblePointsConfig.memberBracketsEnabled && configuredGroupSize === null && (
            <SsfCard className={`mb-3 p-3 ${!isGroupEvent ? 'border-core-warning-soft-amber-200 bg-core-warning-soft-amber-50' : 'border-core-info-soft-blue-200 bg-core-info-soft-blue-50'}`}>
              {!isGroupEvent && (
                <View className="mb-3">
                  <Text className="font-poppins-bold text-core-warning-amber-900 text-[12px] mb-1">
                    Warning: General Item Registered as Individual
                  </Text>
                  <Text className="font-poppins text-[10px] text-core-warning-amber-800 leading-4">
                    ശ്രദ്ധിക്കുക: ഇതൊരു ജനറൽ ഐറ്റം ആണ്, എന്നാൽ സെറ്റിംഗ്സിൽ &apos;Individual&apos; എന്നാണ് കൊടുത്തിരിക്കുന്നത്. ശരിയായ ഗ്രേഡ് പോയിൻ്റ് ലഭിക്കുന്നതിന് ദയവായി Settings -&gt; Items പോയി ഇതിനെ &apos;Group&apos; ആക്കി മാറ്റുക.
                  </Text>
                </View>
              )}
              
              <View>
                <Text className="font-poppins-bold text-core-info-blue-900 text-[12px] mb-1">
                  General Item Members Count
                </Text>
                <Text className="font-poppins text-[10px] text-core-info-blue-800 mb-2 leading-4">
                  ഈ ജനറൽ ഐറ്റത്തിൽ എത്ര പേർ പങ്കെടുത്തു എന്ന് താഴെ നിന്ന് സെലക്ട് ചെയ്യുക. ഇതിനനുസരിച്ചായിരിക്കും ഗ്രേഡ് പോയിൻ്റ് കണക്കാക്കുക.
                </Text>
                <View className="flex-row flex-wrap gap-2">
                  {[2, 3, 4, 5, 6, 7, 8, 9, 10].map(num => (
                    <TouchableOpacity
                      key={num}
                      onPress={() => setManualGeneralSize(num)}
                      disabled={!isGroupEvent}
                      className={`px-3 py-1.5 rounded-md border ${manualGeneralSize === num ? 'bg-button-primary border-button-border' : 'bg-core-surface-white border-ui-border'} ${!isGroupEvent ? 'opacity-50' : ''}`}
                    >
                      <Text className={`font-poppins-bold text-xs ${manualGeneralSize === num ? 'text-button-foreground' : 'text-ui-text'}`}>{num}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            </SsfCard>
          )}

        {/* Official Participant Bracket Configuration */}
        {isGroupEvent && flexiblePointsConfig.memberBracketsEnabled && (
        <SsfCard className="mb-3 border-core-info-soft-blue-200 p-3">
          <Text className="font-poppins-bold text-core-info-blue-900 text-[12px] mb-0.5">
            👥 ഈ മത്സരത്തിൽ ഒരു ടീമിൽ എത്ര കുട്ടികളുണ്ട്?
          </Text>
          <Text className="font-poppins text-[10px] text-core-info-blue-700 mb-2 leading-4">
            {flexiblePointsConfig.autoBracketSelection && !bracketManuallyOverridden
              ? `${configuredGroupSize !== null ? 'Configured for this item' : 'Calculated from registrations'}: ${defaultGroupSize} members per entry → ${resolvedBracketKey} bracket selected automatically.`
              : 'Select the participant bracket for grade calculation. Manual overrides are stored with the result.'}
          </Text>
          <View className="flex-row flex-wrap gap-1.5">
            {(flexiblePointsConfig.separateGroupBrackets ? flexiblePointsConfig.groupBrackets : flexiblePointsConfig.brackets).filter((bracket) => bracket.enabled).map((bracket) => {
              const isSelected = resolvedBracketKey === bracket.key;
              // If published, strictly disable other buttons unless forceRepublish is toggled
              const isDisabled =
                (published && !forceRepublishConfirmed && !isSelected)
                || (!flexiblePointsConfig.allowBracketOverride
                  && flexiblePointsConfig.autoBracketSelection
                  && !isSelected);
              return (
                <TouchableOpacity
                  key={bracket.key}
                  onPress={() => {
                    setOfficialBracket(bracket.key);
                    setBracketManuallyOverridden(true);
                  }}
                  disabled={isDisabled}
                  className={`h-8 px-3 rounded-lg border items-center justify-center ${
                    isSelected 
                      ? 'bg-button-primary border-button-border'
                      : isDisabled 
                        ? 'bg-core-surface-muted-gray-100 border-core-border-gray-200 opacity-50'
                        : 'bg-core-surface-white border-core-info-soft-blue-200'
                  }`}
                >
                  <Text className={`font-poppins-bold text-[10px] ${isSelected ? 'text-button-foreground' : isDisabled ? 'text-core-text-muted-gray-400' : 'text-core-info-blue-800'}`}>
                    {bracket.label} {bracket.max === 1 ? 'Person' : 'People'}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </SsfCard>
        )}

        {mode === 'direct' && <View className="mb-3 h-10 flex-row items-center rounded-lg border border-ui-border bg-core-surface-white px-3">
          <TextInput value={participantSearch} onChangeText={setParticipantSearch} placeholder="Search chest number or code letter" accessibilityLabel="Search participants by chest number or code letter" className="h-full flex-1 font-poppins text-sm text-ui-text outline-none" />
          {!!participantSearch && <TouchableOpacity accessibilityRole="button" accessibilityLabel="Clear participant search" onPress={() => setParticipantSearch('')} className="h-9 w-9 items-center justify-center"><Text className="font-poppins-bold text-sm text-ui-text-muted">×</Text></TouchableOpacity>}
        </View>}
        {mode === 'direct' && participantSearch.trim() && visibleRegistrations.length === 0 && <Text className="mb-3 text-center font-poppins text-xs text-ui-text-muted">No participants match this search.</Text>}
        {visibleRegistrations.map((reg: any) => {
          const entry = results[reg.id];
          const judgeMarks = getJudgeMarks(reg.id);
          const markSummary = mode === 'direct' ? getDirectMarkSummary(reg.id) : getMarkSummary(reg.id);
          const avg = markSummary?.rawAverage ?? null;
          const ptsPreview = getPointsPreview(reg.id, entry?.grade ?? null, entry?.rank ?? null);
          const directEntryMarksCount = directMarks[reg.id] ? Object.keys(directMarks[reg.id].marks).length : 0;

          return (
            <SsfCard key={reg.id} className="mb-2.5 border-core-success-soft-emerald-100 p-3">
              {/* Code Letter + avg (if marks mode) */}
              <View className="flex-row justify-between items-center mb-2 pb-2 border-b border-core-border-gray-100">
                <View className="flex-row items-center gap-x-2">
                  <View className="w-9 h-9 rounded-lg bg-core-success-soft-emerald-50 border border-core-success-soft-emerald-200 items-center justify-center">
                    <Text className="font-poppins-black text-core-success-emerald-700 text-sm">
                      {reg.code_letter}
                    </Text>
                  </View>
                  <View>
                    <Text className="font-poppins-bold text-[12px] text-ssf-text">Code: {reg.code_letter}</Text>
                    <Text className="font-poppins text-[10px] text-ssf-text-muted">
                      Chest #{reg.participants?.chest_number}
                    </Text>
                  </View>
                </View>

                {/* Show avg for both marks and direct mode */}
                {(mode === 'marks' || mode === 'direct') && avg !== null && (
                  <View className="bg-core-success-soft-emerald-50 border border-core-success-soft-emerald-100 px-2 py-1 rounded-md">
                    <Text className="font-poppins-bold text-core-success-emerald-700 text-[10px]">
                      {markSummary?.commonMaximum
                        ? `Avg: ${avg}/${markSummary.commonMaximum}`
                        : `Avg: ${markSummary?.percentageAverage}%`}
                    </Text>
                  </View>
                )}
              </View>

              {/* Judge marks breakdown — marks mode only */}
              {mode === 'marks' && (
                <View className="border-l-2 border-core-info-soft-blue-200 pl-3 py-1 mb-2">
                  <View className="flex-row justify-between items-center mb-1">
                    <Text className="font-poppins-bold text-[10px] text-ssf-text-muted">
                    Judge Marks:
                    </Text>
                    {!published && (
                      <TouchableOpacity onPress={() => setEditingRegistration(reg)} className="bg-core-info-soft-blue-50 border border-core-info-soft-blue-200 px-2 py-1 rounded shadow-sm">
                        <Text className="text-core-info-blue-700 font-poppins-bold text-[10px]">?? Edit Marks</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                  {judgeMarks.map((m: any, i: number) => (
                    <View key={m.id} className="flex-row justify-between mb-1">
                      <Text className="font-poppins text-[10px] text-ssf-text">
                        {m.judges?.name ?? `Judge ${i + 1}`}
                      </Text>
                      <Text className="font-poppins-bold text-[10px] text-ui-primary-text">
                        {m.total_mark}/{m.max_mark_snapshot ?? '—'} {m.is_final ? '✓' : '(draft)'}
                      </Text>
                    </View>
                  ))}
                  {judgeMarks.length === 0 && (
                     <Text className="font-poppins text-[10px] text-core-text-muted-gray-500 italic mt-1">No marks submitted yet.</Text>
                  )}
                  {judgeMarks.length > 0 && judgeMarks.length < expectedJudges && (
                    <Text className="font-poppins text-[10px] text-core-warning-orange-600 mt-1">
                      ?? Only {judgeMarks.length}/{expectedJudges} judges submitted
                    </Text>
                  )}
                </View>
              )}

              {/* Direct Entry Marks breakdown */}
              {mode === 'direct' && (
                <View className="border-l-2 border-core-info-soft-purple-200 pl-3 py-1 mb-3">
                  <View className="flex-row justify-between items-center mb-2">
                    <Text className="font-poppins-bold text-[10px] text-ssf-text-muted">
                      Enter Marks ({directEntryMarksCount}/{expectedJudges} Judges)
                    </Text>
                  </View>
                  <View className="flex-row flex-wrap gap-2">
                    {Array.from({ length: expectedJudges }).map((_, i) => {
                      const judgeIndex = i + 1;
                      const hasMark = directMarks[reg.id]?.marks?.[judgeIndex] !== undefined;
                      const markValue = directMarks[reg.id]?.marks?.[judgeIndex];
                      const maxVal = directMarks[reg.id]?.maxMark ?? '—';
                      
                      return (
                        <TouchableOpacity
                          key={judgeIndex}
                          onPress={() => setDirectEntryModal({
                            visible: true,
                            regId: reg.id,
                            judgeIndex,
                            participantName: reg.participants?.name ?? 'Unknown',
                            codeLetter: reg.code_letter,
                          })}
                          disabled={published}
                          className={`flex-row items-center justify-between px-3 py-1.5 rounded-lg border ${hasMark ? 'bg-core-info-soft-purple-50 border-core-info-soft-purple-200' : 'bg-core-surface-white border-dashed border-core-border-gray-300'} ${published ? 'opacity-70' : ''}`}
                        >
                          <Text className={`font-poppins text-[10px] ${hasMark ? 'text-core-info-purple-800' : 'text-core-text-muted-gray-500'}`}>
                            Judge {judgeIndex}
                          </Text>
                          {hasMark && (
                            <Text className="font-poppins-bold text-[10px] text-core-info-purple-900 ml-2">
                              {markValue}/{maxVal}
                            </Text>
                          )}
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>
              )}

              {/* Rank selector */}
              <View className="mb-2">
                <Text className="font-poppins-bold text-ssf-text text-[11px] mb-1.5">
                  🏆 Final Rank
                </Text>
                {(mode === 'marks' || mode === 'direct') ? (
                  <View className="h-9 flex-row items-center justify-between rounded-lg border border-core-success-soft-emerald-200 bg-core-success-soft-emerald-50 px-3">
                    <Text className="font-poppins-bold text-[11px] text-core-success-emerald-800">
                      {entry?.rank && entry.rank !== '-' ? entry.rank : 'No rank'}
                    </Text>
                    <Text className="font-poppins text-[9px] text-core-success-emerald-700">Calculated from marks</Text>
                  </View>
                ) : (
                  <View />
                )}
              </View>

              {/* Grade selector */}
              <View>
                <Text className="font-poppins-bold text-ssf-text text-[11px] mb-1.5">
                  📊 Final Grade
                </Text>
                {(mode === 'marks' || mode === 'direct') ? (
                  <View className="h-9 flex-row items-center justify-between rounded-lg border border-core-info-soft-blue-200 bg-core-info-soft-blue-50 px-3">
                    <Text className="font-poppins-black text-[11px] text-core-info-blue-800">
                      {entry?.grade && entry.grade !== '-' ? entry.grade : 'No grade'}
                    </Text>
                    <Text className="font-poppins text-[9px] text-core-info-blue-700">Calculated from marks</Text>
                  </View>
                ) : (
                  <View />
                )}
              </View>

              {/* Point Preview per Participant for Audit Visibility */}
              <View className="mt-3 pt-2 border-t border-core-border-gray-100 flex-row justify-between items-center">
                <Text className="font-poppins-bold text-[10px] text-ssf-text-muted">
                  Points Preview:
                </Text>
                <View className="flex-row items-center gap-x-2">
                  <Text className="font-poppins text-[10px] text-core-text-gray-600">
                    Rnk: <Text className="font-poppins-bold">{ptsPreview.rankPts}</Text>
                  </Text>
                  <Text className="font-poppins text-[10px] text-core-text-muted-gray-400">+</Text>
                  <Text className="font-poppins text-[10px] text-core-text-gray-600">
                    Grd: <Text className="font-poppins-bold text-core-success-green-700">{ptsPreview.gradePts}</Text>
                  </Text>
                  <Text className="font-poppins text-[10px] text-core-text-muted-gray-400">=</Text>
                  <View className="bg-ssf-primary/10 px-2 py-0.5 rounded">
                    <Text className="font-poppins-bold text-[11px] text-ui-primary-text">
                      {ptsPreview.total} pts
                    </Text>
                  </View>
                </View>
              </View>
              {ptsPreview.rule12Applies && (
                <View className="self-start bg-core-warning-soft-amber-50 border border-core-warning-soft-amber-200 px-2 py-1 rounded-lg mt-2">
                  <Text className="font-poppins-bold text-[10px] text-core-warning-amber-700">
                    Rule 12 applied · {flexiblePointsConfig.rule12Behavior === 'grade_only'
                      ? 'rank points removed'
                      : flexiblePointsConfig.rule12Behavior === 'no_points'
                        ? 'no points awarded'
                        : 'rank and grade points retained'}
                  </Text>
                </View>
              )}

            </SsfCard>
          );
        })}
        <View className="h-3" />
      </ScrollView>

      {/* Action buttons */}
      <View className="border-t border-ui-border bg-core-surface-white px-4 py-3">
        {confirmRepublishPrompt && (
          <View className="mb-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3 flex-row flex-wrap items-center justify-between gap-2">
            <Text className="flex-1 font-poppins-bold text-xs text-amber-900">
              Recalculate and update previously published results with the current bracket?
            </Text>
            <View className="flex-row gap-2">
              <TouchableOpacity
                onPress={() => setConfirmRepublishPrompt(false)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5"
              >
                <Text className="font-poppins-bold text-xs text-slate-700">Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => {
                  setConfirmRepublishPrompt(false);
                  setForceRepublishConfirmed(true);
                }}
                className="rounded-lg bg-amber-700 px-3 py-1.5"
              >
                <Text className="font-poppins-bold text-xs text-white">Allow Recalculate</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {confirmDirectPublish && (
          <View className="mb-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3 flex-row flex-wrap items-center justify-between gap-2">
            <Text className="flex-1 font-poppins-bold text-xs text-emerald-900">
              Publish directly to the live Public Page now? (You can also send to Tally Area first to preview team point changes.)
            </Text>
            <View className="flex-row gap-2">
              <TouchableOpacity
                onPress={() => setConfirmDirectPublish(false)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5"
              >
                <Text className="font-poppins-bold text-xs text-slate-700">Not Yet</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => { void handlePublish('public'); }}
                className="rounded-lg bg-emerald-700 px-3 py-1.5"
              >
                <Text className="font-poppins-bold text-xs text-white">Confirm Publish Live</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {published && forceRepublishConfirmed && (
          <View className="bg-core-danger-soft-red-50 border border-core-danger-soft-red-200 p-2 rounded-xl mb-2 flex-row items-center justify-center">
            <Text className="font-poppins-bold text-[11px] text-core-danger-red-600 text-center">
              Republishing unlocked. Click Save to Tally or Publish Now to save updates.
            </Text>
          </View>
        )}

        <View className="flex-row flex-wrap items-center gap-2">
          {published && (mode === 'marks' || mode === 'direct') && (
            <TouchableOpacity
              accessibilityRole="button"
              onPress={() => {
                setUnlockCode('');
                setUnlockError('');
                setUnlockDialogVisible(true);
              }}
              disabled={unlockScheduleMarks.isPending}
              className={`h-11 px-4 rounded-xl items-center justify-center border border-core-danger-soft-red-200 bg-core-danger-soft-red-50 ${unlockScheduleMarks.isPending ? 'opacity-50' : ''}`}
            >
              <Text className="font-poppins-bold text-xs text-core-danger-red-700">Unlock Marks</Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Save to Tally"
            testID="confirm-send-to-tally-btn"
            onPress={() => { void handlePublish('tally'); }}
            disabled={saving || ((mode === 'direct' && !directEntryEnabled) || (mode === 'marks' && !judgePortalEnabled)) || (!hasAtLeastOneResult && !((mode === 'direct' || mode === 'marks') && registrations.length > 0))}
            className="flex-1 min-w-[200px] h-11 rounded-xl bg-indigo-600 px-4 flex-row items-center justify-center gap-2"
            style={{ opacity: saving ? 0.65 : 1 }}
          >
            {saving && pendingTargetStage === 'tally' ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <>
                <Send size={15} color="#FFFFFF" />
                <Text className="font-poppins-bold text-sm text-white">
                  Save to Tally
                </Text>
              </>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            accessibilityRole="button"
            testID="publish-now-direct-btn"
            onPress={() => setConfirmDirectPublish(true)}
            disabled={saving || ((mode === 'direct' && !directEntryEnabled) || (mode === 'marks' && !judgePortalEnabled)) || (!hasAtLeastOneResult && !((mode === 'direct' || mode === 'marks') && registrations.length > 0))}
            className="h-11 rounded-xl border border-emerald-300 bg-emerald-50 px-4 flex-row items-center justify-center gap-1.5"
            style={{ opacity: saving ? 0.65 : 1 }}
          >
            {saving && pendingTargetStage === 'public' ? (
              <ActivityIndicator size="small" color="#047857" />
            ) : (
              <>
                {published && !forceRepublishConfirmed ? (
                  <CheckCircle2 size={15} color="#047857" />
                ) : (
                  <Globe size={15} color="#047857" />
                )}
                <Text className="font-poppins-bold text-xs text-emerald-800">
                  {published && !forceRepublishConfirmed ? 'Published Live' : 'Publish Now'}
                </Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      </View>

      <Modal visible={unlockDialogVisible} transparent animationType="fade" onRequestClose={() => { if (!unlockScheduleMarks.isPending) closeUnlockDialog(); }}>
        <View className="flex-1 bg-black/40 items-center justify-center p-4">
          <View className="w-full max-w-md rounded-2xl bg-core-surface-white p-5">
            <Text className="font-poppins-bold text-lg text-ssf-text">Unlock Marks</Text>
            <Text className="font-poppins text-sm text-ssf-text-muted mt-2 mb-4">
              {mode === 'direct'
                ? 'Enter this schedule’s tenant ID to unpublish the results. You can then edit direct-entry marks and publish again.'
                : 'Enter this schedule’s tenant ID to unpublish the results. Judge marks remain finalized; you can edit and save corrections.'}
            </Text>
            <TextInput
              accessibilityLabel="Tenant ID unlock code"
              placeholder="Tenant ID"
              secureTextEntry
              value={unlockCode}
              onChangeText={(value) => { setUnlockCode(value); setUnlockError(''); }}
              autoCapitalize="none"
              autoCorrect={false}
              editable={!unlockScheduleMarks.isPending}
              onSubmitEditing={confirmUnlock}
              className="h-11 rounded-lg border border-ui-border px-3 font-poppins text-ssf-text"
            />
            {!!unlockError && <Text accessibilityRole="alert" className="mt-2 font-poppins text-sm text-core-danger-red-700">{unlockError}</Text>}
            <View className="mt-4 flex-row justify-end gap-2">
              <TouchableOpacity onPress={closeUnlockDialog} disabled={unlockScheduleMarks.isPending} className="h-11 justify-center rounded-lg border border-ui-border px-4">
                <Text className="font-poppins-bold text-ssf-text">Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={confirmUnlock} disabled={unlockScheduleMarks.isPending || !unlockCode.trim()} className={`h-11 justify-center rounded-lg bg-core-danger-red-700 px-4 ${unlockScheduleMarks.isPending || !unlockCode.trim() ? 'opacity-50' : ''}`}>
                <Text className="font-poppins-bold text-white">{unlockScheduleMarks.isPending ? 'Unlocking…' : 'Unlock'}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <Modal
        visible={showZeroMarkConfirmation}
        transparent
        animationType="fade"
        onRequestClose={() => setShowZeroMarkConfirmation(false)}
      >
        <View className="flex-1 bg-black/50 items-center justify-center px-4 py-6">
          <View className="w-full max-w-lg max-h-[85%] overflow-hidden rounded-2xl bg-white shadow-xl">
            <View className="px-5 py-4 border-b border-amber-200 bg-amber-50">
              <Text className="font-poppins-bold text-lg text-amber-900">Review marks before publishing</Text>
              <Text className="font-poppins text-sm text-amber-800 mt-1">
                {mode === 'direct'
                  ? `${zeroMarkSummary.length} participant(s) have at least one zero or blank judge mark. Blank marks will be submitted as 0.`
                  : `${zeroMarkSummary.length} participant(s) have zero, missing or draft marks. Missing marks become 0; draft scores are preserved and submitted.`}
              </Text>
              <Text className="font-poppins text-sm text-amber-800 mt-1">Publishing closes this event&#39;s active judge codes.</Text>
            </View>
            <TouchableOpacity
              onPress={() => setZeroMarksExpanded(value => !value)}
              className="px-5 py-3 border-b border-slate-100"
              accessibilityRole="button"
            >
              <Text className="font-poppins-bold text-sm text-slate-800">
                {zeroMarksExpanded ? 'Hide details' : `View affected participants (${zeroMarkSummary.length})`}
              </Text>
            </TouchableOpacity>
            {zeroMarksExpanded && (
              <ScrollView className="px-5 py-2" keyboardShouldPersistTaps="handled">
                {zeroMarkSummary.map(row => (
                  <View key={row.registrationId} className="py-2 border-b border-slate-100">
                    <Text className="font-poppins-bold text-sm text-slate-800">Code {row.codeLetter}</Text>
                    <Text className="font-poppins text-xs text-slate-600 mt-0.5">{row.judges.join(', ')}</Text>
                  </View>
                ))}
              </ScrollView>
            )}
            <View className="flex-row gap-3 p-4 border-t border-slate-100">
              <TouchableOpacity
                onPress={() => setShowZeroMarkConfirmation(false)}
                className="flex-1 h-11 rounded-xl border border-slate-300 items-center justify-center"
              >
                <Text className="font-poppins-bold text-slate-700">Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                disabled={saving}
                onPress={() => {
                  const signature = zeroConfirmationSignature;
                  setShowZeroMarkConfirmation(false);
                  void handlePublish(pendingTargetStage, signature);
                }}
                className={`flex-1 h-11 rounded-xl items-center justify-center ${saving ? 'bg-slate-400' : 'bg-amber-700'}`}
              >
                <Text className="font-poppins-bold text-white">
                  {pendingTargetStage === 'tally' ? 'Save to Tally' : 'Confirm & Publish Live'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Admin Re-Entry Modal */}
      {editingRegistration && schedule && activeFestival && (
        <AdminMarkEntryModal
          visible={true}
          onClose={() => setEditingRegistration(null)}
          scheduleId={scheduleId as string}
          registrationId={editingRegistration.id}
          participantName={editingRegistration.participants?.name ?? 'Unknown'}
          codeLetter={registrations.find((reg: any) => reg.id === editingRegistration.id)?.code_letter ?? editingRegistration.code_letter}
          tenantId={schedule.tenant_id}
          itemNameEn={schedule.items?.item_name_en}
          itemNameMl={schedule.items?.item_name_ml}
          itemType={schedule.items?.type}
          existingMarks={getJudgeMarks(editingRegistration.id)}
          assignedJudges={schedule.assigned_judges}
        />
      )}

      {/* Direct Mark Entry Modal */}
      {directEntryModal && schedule && activeFestival && (
        <DirectMarkEntryModal
          visible={true}
          onClose={() => setDirectEntryModal(null)}
          onSave={(marks, maxMark) => {
             setDirectMarks(prev => {
                const regState = prev[directEntryModal.regId] || { marks: {}, maxMark };
                return {
                   ...prev,
                   [directEntryModal.regId]: {
                      ...regState,
                      marks: { ...regState.marks, ...marks },
                      maxMark
                   }
                };
             });
          }}
          participantName={directEntryModal.participantName}
          codeLetter={registrations.find((reg: any) => reg.id === directEntryModal.regId)?.code_letter ?? directEntryModal.codeLetter}
          tenantId={schedule.tenant_id}
          itemNameEn={schedule.items?.item_name_en}
          itemNameMl={schedule.items?.item_name_ml}
          itemType={schedule.items?.type}
          judgeIndex={directEntryModal.judgeIndex}
          judgeCount={expectedJudges}
          initialMarks={directMarks[directEntryModal.regId]?.marks ?? {}}
        />
      )}
    </View>
  );
}
