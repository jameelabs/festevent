import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  Download,
  Edit3,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Globe,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Square,
  Trash2,
  Trophy,
  X,
} from 'lucide-react-native';
import { ui } from '@/constants/designSystem';
import { apiClient } from '@/core/config/apiClient';
import { useAdminLeaderboard } from '@/core/hooks/useAdminLeaderboard';
import { useFestival } from '@/core/hooks/useFestival';
import { useResultVisibility } from '@/core/hooks/useResultVisibility';
import { useAuthStore } from '@/core/store/authStore';
import {
  buildMilestoneCsv,
  buildMilestonePrintHtml,
  buildPublishedSnapshotCsv,
  buildPublishedSnapshotExcelRows,
  buildPublishedSnapshotPrintHtml,
  buildPublishedTalliedResultsCsv,
  buildReconciliationCsv,
  computeActiveTally,
  computeLiveScoreboardStandings,
  computeProgramTeamScoreSummary,
  computePublishedBatchSnapshots,
  computePublishedTeamStandings,
  computeStageTeamTotals,
  filterStagedPrograms,
  getOrderedTalliedAndPublishedPrograms,
  isPlaceholderTeamName,
  isPublishedStage,
  isWaitingStage,
  normalizeWinnerEntries,
  resolveStagedProgramsTeamNames,
  selectProgramRangeIds,
  summarizeProgramEntries,
  type DbTallyTeamStandingRow,
  type MilestoneExportFormat,
  type MilestoneReport,
  type ParticipantDirectoryEntry,
  type PublicBaselineTeam,
  type PublishedBatchRecord,
  type PublishedBatchSnapshot,
  type StagedProgramDraft,
  type StagedProgramResult,
} from '@/core/utils/resultTallyEngine';
import { resultTallyService } from '@/services/resultTallyService';
import {
  PreSaveResultsModal,
  type FestivalItemOption,
  type OrganisationOption,
  type PreSaveModalTab,
} from '@/components/leaderboard/PreSaveResultsModal';
import { ActiveTallyPanel, LiveTeamScoreboard } from '@/components/leaderboard/ActiveTallyPanel';

type TallySectionTab = 'waiting' | 'team_marks' | 'published';

function getSourceLabel(program: StagedProgramResult): string {
  if (program.source_type === 'festival_results') return 'From Programs';
  if (program.batch_label) return program.batch_label;
  if (program.source_type === 'bulk_import') return 'Imported Sheet';
  return 'Added Manually';
}

export default function ResultTallyAndPublishScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const isSplitDesktop = width >= 1080;
  const queryClient = useQueryClient();
  const { tenant_id, user } = useAuthStore();
  const { useActiveFestival } = useFestival();
  const { data: activeFestival } = useActiveFestival();
  const festivalId = activeFestival?.id ?? '';

  // UI state
  const [activeTab, setActiveTab] = useState<TallySectionTab>('waiting');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [publishedSearch, setPublishedSearch] = useState('');
  const [publishedCategory, setPublishedCategory] = useState('ALL');
  const [selectedBatchId, setSelectedBatchId] = useState<string | null>(null);
  const [publishedListBatchFilter, setPublishedListBatchFilter] = useState<string>('ALL');
  const [customExportProgramIds, setCustomExportProgramIds] = useState<string[] | null>(null);
  const [showExportSelector, setShowExportSelector] = useState(false);
  const [pendingUnpublishId, setPendingUnpublishId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [selectedWaitingIds, setSelectedWaitingIds] = useState<string[]>([]);
  const [stagedForCountIds, setStagedForCountIds] = useState<string[]>([]);
  const [publishedBatchRecords, setPublishedBatchRecords] = useState<PublishedBatchRecord[]>([]);
  const [rangeStart, setRangeStart] = useState('1');
  const [rangeEnd, setRangeEnd] = useState('5');
  const [isStageMutating, setIsStageMutating] = useState(false);

  const [modalVisible, setModalVisible] = useState(false);
  const [modalTab, setModalTab] = useState<PreSaveModalTab>('single');
  const [editingProgram, setEditingProgram] = useState<StagedProgramResult | null>(null);
  const [savingModal, setSavingModal] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);
  const mutationLockRef = useRef(false);
  const isActionInProgress = isStageMutating || busyId !== null || publishing;
  const [feedbackBanner, setFeedbackBanner] = useState<{
    tone: 'success' | 'error';
    message: string;
    undoProgramId?: string;
    undoAction?: 'return_to_waiting' | 'move_to_tally';
  } | null>(null);

  const queryKey = ['staged-program-results', tenant_id, festivalId];
  const liveStandingsQueryKey = ['tally-live-team-standings', tenant_id, festivalId];

  // Hydrate per-festival Stage/Staged toggle selections & explicit publish batch log on web
  useEffect(() => {
    if (!festivalId || Platform.OS !== 'web' || typeof window === 'undefined') {
      setStagedForCountIds([]);
      setPublishedBatchRecords([]);
      return;
    }
    try {
      const savedStaged = window.localStorage.getItem(`tally_staged_ids:${festivalId}`);
      if (savedStaged) {
        const parsed = JSON.parse(savedStaged);
        setStagedForCountIds(Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : []);
      } else {
        setStagedForCountIds([]);
      }
    } catch {
      setStagedForCountIds([]);
    }
    try {
      const savedBatches = window.localStorage.getItem(`tally_publish_batches:${festivalId}`);
      if (savedBatches) {
        const parsed = JSON.parse(savedBatches);
        setPublishedBatchRecords(Array.isArray(parsed) ? (parsed as PublishedBatchRecord[]) : []);
      } else {
        setPublishedBatchRecords([]);
      }
    } catch {
      setPublishedBatchRecords([]);
    }
  }, [festivalId]);

  const persistStagedIds = (nextIds: string[]) => {
    setStagedForCountIds(nextIds);
    if (!festivalId || Platform.OS !== 'web' || typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(`tally_staged_ids:${festivalId}`, JSON.stringify(nextIds));
    } catch {
      // Ignore storage quota errors
    }
  };

  const persistPublishedBatches = (nextBatches: PublishedBatchRecord[]) => {
    setPublishedBatchRecords(nextBatches);
    if (!festivalId || Platform.OS !== 'web' || typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(`tally_publish_batches:${festivalId}`, JSON.stringify(nextBatches));
    } catch {
      // Ignore storage quota errors
    }
  };

  // Auto-sync uploaded/judged festival results into the Tally Area on load
  const stagedQuery = useQuery({
    queryKey,
    enabled: Boolean(tenant_id && festivalId),
    queryFn: async () => {
      const synced = await resultTallyService.syncFestivalResults(tenant_id!, festivalId);
      if (Array.isArray(synced.team_standings)) {
        queryClient.setQueryData<DbTallyTeamStandingRow[]>(
          liveStandingsQueryKey,
          synced.team_standings,
        );
      }
      return synced.programs;
    },
  });

  // Live published public team standings (baseline for projected totals & rank deltas)
  const adminLeaderboardQuery = useAdminLeaderboard(
    festivalId ? tenant_id : null,
    festivalId || undefined,
  );

  // Load festival items for optional manual entry linking
  const festivalItemsQuery = useQuery({
    queryKey: ['result-tally-items', tenant_id, festivalId],
    enabled: Boolean(tenant_id && festivalId),
    queryFn: async (): Promise<FestivalItemOption[]> => {
      const { data } = await apiClient
        .from('items')
        .select('id, item_code, item_name_en, item_name_ml, category_codes, participation_type')
        .eq('tenant_id', tenant_id!)
        .eq('festival_id', festivalId)
        .order('item_code', { ascending: true });
      const rows = Array.isArray(data) ? data : [];
      return rows.map((row: any) => {
        const cats = Array.isArray(row.category_codes) ? row.category_codes : [];
        return {
          id: String(row.id),
          item_code: String(row.item_code || ''),
          item_name: String(row.item_name_en || row.item_name_ml || 'Program'),
          item_name_ml: String(row.item_name_ml || ''),
          category_name: cats[0] ? String(cats[0]) : 'General',
          is_group: String(row.participation_type || '').toLowerCase() === 'group',
        };
      });
    },
  });

  // Load visible festival teams/organisations (handles multi-level/hosted child teams)
  const orgsQuery = useQuery({
    queryKey: ['result-tally-orgs', tenant_id, festivalId],
    enabled: Boolean(tenant_id && festivalId),
    queryFn: async (): Promise<OrganisationOption[]> => {
      const byId = new Map<string, OrganisationOption>();
      const addTeam = (idRaw: unknown, nameRaw: unknown) => {
        const id = String(idRaw ?? '').trim();
        const name = String(nameRaw ?? '').trim();
        if (!id || !name || isPlaceholderTeamName(name)) return;
        if (!byId.has(id)) {
          byId.set(id, { id, name });
        }
      };

      const [visibleRes, festivalTeamsRes] = await Promise.all([
        (async () => {
          try {
            return await apiClient.rpc('get_visible_organisations', { p_tenant_id: tenant_id! });
          } catch {
            return { data: null, error: null };
          }
        })(),
        (async () => {
          try {
            return await apiClient
              .from('festival_teams')
              .select('organisation_id, organisations(id, name)')
              .eq('festival_id', festivalId)
              .eq('is_active', true);
          } catch {
            return { data: null, error: null };
          }
        })(),
      ]);

      const visibleRows = Array.isArray(visibleRes?.data) ? visibleRes.data : [];
      for (const row of visibleRows) {
        addTeam(row?.id, row?.name);
      }

      const ftRows = Array.isArray(festivalTeamsRes?.data) ? festivalTeamsRes.data : [];
      for (const row of ftRows) {
        const org = Array.isArray(row?.organisations) ? row.organisations[0] : row?.organisations;
        addTeam(org?.id ?? row?.organisation_id, org?.name);
      }

      if (byId.size === 0) {
        const { data } = await apiClient
          .from('organisations')
          .select('id, name')
          .eq('tenant_id', tenant_id!)
          .order('name', { ascending: true });
        const rows = Array.isArray(data) ? data : [];
        for (const o of rows) {
          addTeam((o as any)?.id, (o as any)?.name);
        }
      }

      return Array.from(byId.values()).sort((a, b) => a.name.localeCompare(b.name));
    },
  });

  // Load festival participants directory (including org_name) to heal any stale "Unassigned" entries
  const participantsDirQuery = useQuery({
    queryKey: ['result-tally-participants-dir', tenant_id, festivalId],
    enabled: Boolean(tenant_id && festivalId),
    queryFn: async (): Promise<ParticipantDirectoryEntry[]> => {
      try {
        const { data } = await apiClient
          .from('participants')
          .select('id, name, chest_number, organisation_id, org_name')
          .eq('festival_id', festivalId);
        return Array.isArray(data) ? (data as ParticipantDirectoryEntry[]) : [];
      } catch {
        return [];
      }
    },
  });

  const { results: festivalResults = [] } = useResultVisibility(
    festivalId ? tenant_id : null,
    festivalId || undefined,
  );

  const baselineTeams = useMemo<PublicBaselineTeam[]>(() => {
    const rows = adminLeaderboardQuery.data ?? [];
    return rows.map((row) => ({
      organisation_id: row.organisation_id ?? null,
      organisation_name: row.organisation_name,
      total_points: row.total_points,
      first_place_count: row.first_place_count,
      second_place_count: row.second_place_count,
      third_place_count: row.third_place_count,
      result_count: row.result_count,
    }));
  }, [adminLeaderboardQuery.data]);

  const allPrograms = useMemo(
    () =>
      resolveStagedProgramsTeamNames(stagedQuery.data ?? [], {
        organisations: orgsQuery.data ?? [],
        baselineTeams,
        festivalResults,
        participants: participantsDirQuery.data ?? [],
      }),
    [stagedQuery.data, orgsQuery.data, baselineTeams, festivalResults, participantsDirQuery.data],
  );

  const waitingProgramsAll = useMemo(
    () => allPrograms.filter((p) => isWaitingStage(p.workflow_stage)),
    [allPrograms],
  );

  const activePrograms = useMemo(
    () =>
      filterStagedPrograms(allPrograms, {
        stage: 'tally_staging',
      }),
    [allPrograms],
  );

  const publishedProgramsAll = useMemo(
    () =>
      getOrderedTalliedAndPublishedPrograms(allPrograms).filter((p) =>
        isPublishedStage(p.workflow_stage),
      ),
    [allPrograms],
  );

  const waitingCategories = useMemo(() => {
    const set = new Set<string>();
    for (const p of waitingProgramsAll) {
      if (p.category_name) set.add(p.category_name);
    }
    return ['ALL', ...Array.from(set).sort((a, b) => a.localeCompare(b))];
  }, [waitingProgramsAll]);

  const filteredWaitingPrograms = useMemo(
    () =>
      filterStagedPrograms(allPrograms, {
        stage: 'waiting_list',
        search: searchQuery,
        category: selectedCategory,
      }),
    [allPrograms, searchQuery, selectedCategory],
  );

  const selectedWaitingIdSet = useMemo(() => {
    const visibleIds = new Set(filteredWaitingPrograms.map((p) => p.id));
    return new Set(selectedWaitingIds.filter((id) => visibleIds.has(id)));
  }, [selectedWaitingIds, filteredWaitingPrograms]);

  const selectedWaitingPrograms = useMemo(
    () => filteredWaitingPrograms.filter((p) => selectedWaitingIdSet.has(p.id)),
    [filteredWaitingPrograms, selectedWaitingIdSet],
  );

  const publishedCategories = useMemo(() => {
    const set = new Set<string>();
    for (const p of publishedProgramsAll) {
      if (p.category_name) set.add(p.category_name);
    }
    return ['ALL', ...Array.from(set).sort((a, b) => a.localeCompare(b))];
  }, [publishedProgramsAll]);

  const filteredPublishedPrograms = useMemo(() => {
    const needle = publishedSearch.trim().toLowerCase();
    return publishedProgramsAll.filter((p) => {
      if (publishedCategory !== 'ALL' && p.category_name !== publishedCategory) return false;
      if (!needle) return true;
      const inMeta =
        p.item_name.toLowerCase().includes(needle) ||
        p.item_code.toLowerCase().includes(needle) ||
        p.category_name.toLowerCase().includes(needle);
      if (inMeta) return true;
      return (p.entries_json ?? []).some(
        (e) =>
          (e.participant_name || '').toLowerCase().includes(needle) ||
          (e.organisation_name || '').toLowerCase().includes(needle),
      );
    });
  }, [publishedProgramsAll, publishedSearch, publishedCategory]);

  const stagedProgramIdSet = useMemo(() => {
    const activeIdSet = new Set(activePrograms.map((p) => p.id));
    return new Set(stagedForCountIds.filter((id) => activeIdSet.has(id)));
  }, [activePrograms, stagedForCountIds]);

  const stagedProgramsList = useMemo(
    () => activePrograms.filter((p) => stagedProgramIdSet.has(p.id)),
    [activePrograms, stagedProgramIdSet],
  );

  const activeTally = useMemo(
    () => computeActiveTally(allPrograms, orgsQuery.data ?? []),
    [allPrograms, orgsQuery.data],
  );

  // Dynamically calculate Live Scoreboard as SUM(published + currently toggled Staged programs),
  // automatically re-sorting Highest -> Lowest on every Stage / Staged toggle.
  const projectedScoreboard = useMemo(
    () =>
      computeLiveScoreboardStandings(
        allPrograms,
        orgsQuery.data ?? [],
        baselineTeams,
        stagedProgramIdSet,
      ),
    [allPrograms, orgsQuery.data, baselineTeams, stagedProgramIdSet],
  );

  const publishedTeamStandings = useMemo(
    () => computePublishedTeamStandings(baselineTeams, publishedProgramsAll, orgsQuery.data ?? []),
    [baselineTeams, publishedProgramsAll, orgsQuery.data],
  );

  const publishedBatchSnapshots = useMemo(
    () =>
      computePublishedBatchSnapshots(
        publishedProgramsAll,
        orgsQuery.data ?? [],
        publishedBatchRecords,
      ),
    [publishedProgramsAll, orgsQuery.data, publishedBatchRecords],
  );

  // Chronological order for milestone selector chips (After 5 -> After 10 -> After 15)
  const chronologicalBatchSnapshots = useMemo(
    () => [...publishedBatchSnapshots].reverse(),
    [publishedBatchSnapshots],
  );

  // Currently active published milestone/batch in the Published Scoreboard top widget (defaults to latest)
  const activePublishedSnapshot = useMemo<PublishedBatchSnapshot | null>(() => {
    if (publishedBatchSnapshots.length === 0) return null;
    if (selectedBatchId) {
      const match = publishedBatchSnapshots.find((s) => s.batch_id === selectedBatchId);
      if (match) return match;
    }
    return publishedBatchSnapshots[0];
  }, [publishedBatchSnapshots, selectedBatchId]);

  // Program IDs to include in PDF/CSV/Excel export: defaults to ONLY the new programs in the selected batch,
  // or uses the admin's manual checkbox selection override when customized.
  const effectiveExportProgramIdSet = useMemo(() => {
    const validIds = new Set(publishedProgramsAll.map((p) => p.id));
    if (customExportProgramIds !== null) {
      return new Set(customExportProgramIds.filter((id) => validIds.has(id)));
    }
    return new Set(
      (activePublishedSnapshot?.included_programs ?? [])
        .map((p) => p.id)
        .filter((id) => validIds.has(id)),
    );
  }, [customExportProgramIds, activePublishedSnapshot, publishedProgramsAll]);

  const effectiveExportPrograms = useMemo(
    () => publishedProgramsAll.filter((p) => effectiveExportProgramIdSet.has(p.id)),
    [publishedProgramsAll, effectiveExportProgramIdSet],
  );

  const isCustomExportOverride = customExportProgramIds !== null;

  const filteredPublishedSnapshots = useMemo(() => {
    const allowedIds = new Set(filteredPublishedPrograms.map((p) => p.id));
    const hasTextOrCatFilter = publishedCategory !== 'ALL' || publishedSearch.trim().length > 0;
    return publishedBatchSnapshots
      .filter(
        (snap) =>
          publishedListBatchFilter === 'ALL' || snap.batch_id === publishedListBatchFilter,
      )
      .map((snap) => ({
        ...snap,
        included_programs: hasTextOrCatFilter
          ? snap.included_programs.filter((p) => allowedIds.has(p.id))
          : snap.included_programs,
      }))
      .filter((snap) => snap.included_programs.length > 0);
  }, [
    publishedBatchSnapshots,
    filteredPublishedPrograms,
    publishedCategory,
    publishedSearch,
    publishedListBatchFilter,
  ]);

  const waitingTeamTotals = useMemo(
    () => computeStageTeamTotals(allPrograms, 'waiting_list', orgsQuery.data ?? []),
    [allPrograms, orgsQuery.data],
  );

  const existingItemNames = useMemo(
    () => new Set(allPrograms.map((p) => p.item_name.trim().toLowerCase())),
    [allPrograms],
  );

  const openModal = (tab: PreSaveModalTab, editTarget: StagedProgramResult | null = null) => {
    setEditingProgram(editTarget);
    setModalTab(tab);
    setModalVisible(true);
  };

  const invalidateAllResultCaches = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey }),
      queryClient.invalidateQueries({ queryKey: liveStandingsQueryKey }),
      queryClient.invalidateQueries({ queryKey: ['admin-leaderboard'] }),
      queryClient.invalidateQueries({ queryKey: ['public-leaderboard'] }),
      queryClient.invalidateQueries({ queryKey: ['leaderboard'] }),
      queryClient.invalidateQueries({ queryKey: ['festival-results'] }),
      queryClient.invalidateQueries({ queryKey: ['results'] }),
      queryClient.invalidateQueries({ queryKey: ['schedules'] }),
    ]);
  };

  const toggleWaitingSelection = (id: string) => {
    setSelectedWaitingIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleSelectAllWaiting = () => {
    const visibleIds = filteredWaitingPrograms.map((p) => p.id);
    if (visibleIds.length === 0) return;
    const allSelected = visibleIds.every((id) => selectedWaitingIdSet.has(id));
    setSelectedWaitingIds(allSelected ? [] : visibleIds);
  };

  const handleSelectWaitingRange = (startVal: number, endVal: number) => {
    const ids = selectProgramRangeIds(filteredWaitingPrograms, startVal, endVal);
    setSelectedWaitingIds(ids);
  };

  const handleSaveBatch = async (drafts: StagedProgramDraft[]) => {
    if (!tenant_id || !festivalId) {
      throw new Error('Select an active festival first.');
    }
    setSavingModal(true);
    try {
      const inserted = await resultTallyService.preSaveBatch(
        tenant_id,
        festivalId,
        drafts,
        user?.id ?? null,
      );
      await queryClient.invalidateQueries({ queryKey });
      setFeedbackBanner({
        tone: 'success',
        message: `Saved ${inserted.length} ${inserted.length === 1 ? 'program result' : 'program results'} to Waiting List. Select programs and move them to Tally Staging to preview team points.`,
      });
    } finally {
      setSavingModal(false);
    }
  };

  const handleUpdateProgram = async (id: string, draft: StagedProgramDraft) => {
    const targetBefore = allPrograms.find((p) => p.id === id) ?? null;
    const wasPublished = Boolean(targetBefore && isPublishedStage(targetBefore.workflow_stage));
    setSavingModal(true);
    try {
      const updatedProgram = await resultTallyService.updateProgramResult(
        id,
        draft,
        festivalId || undefined,
      );
      const normalizedEntries = normalizeWinnerEntries(draft.entries);
      const summary = summarizeProgramEntries(normalizedEntries);
      queryClient.setQueryData<StagedProgramResult[]>(queryKey, (old) =>
        (old ?? []).map((p) =>
          p.id === id
            ? {
                ...p,
                ...updatedProgram,
                entries_json: updatedProgram.entries_json.length > 0 ? updatedProgram.entries_json : normalizedEntries,
                total_points: updatedProgram.total_points ?? summary.total_points,
                winner_count: updatedProgram.winner_count ?? summary.winner_count,
              }
            : p,
        ),
      );
      if (wasPublished) {
        await invalidateAllResultCaches();
      } else {
        await Promise.all([
          queryClient.invalidateQueries({ queryKey }),
          queryClient.invalidateQueries({ queryKey: liveStandingsQueryKey }),
        ]);
      }
      setFeedbackBanner({
        tone: 'success',
        message: wasPublished
          ? `Updated published program "${draft.item_name}" and recalculated all team totals and rankings.`
          : `Updated "${draft.item_name}" and refreshed team points.`,
      });
    } finally {
      setSavingModal(false);
    }
  };

  const handleToggleStageProgram = (program: StagedProgramResult) => {
    if (mutationLockRef.current || isActionInProgress) return;
    const currentlyStaged = stagedProgramIdSet.has(program.id);
    const nextIds = currentlyStaged
      ? stagedForCountIds.filter((id) => id !== program.id)
      : [...stagedForCountIds.filter((id) => id !== program.id), program.id];
    persistStagedIds(nextIds);
    setFeedbackBanner({
      tone: 'success',
      message: currentlyStaged
        ? `Unstaged "${program.item_name}" (−${program.total_points} pts deducted from Live Scoreboard).`
        : `Staged "${program.item_name}" (+${program.total_points} pts added to Live Scoreboard). Rankings updated live.`,
    });
  };

  const handleMoveProgramsToStaging = async (programsToMove: StagedProgramResult[]) => {
    if (!festivalId || programsToMove.length === 0 || mutationLockRef.current) return;
    mutationLockRef.current = true;
    const previous = queryClient.getQueryData<StagedProgramResult[]>(queryKey);
    const maxOrder = activePrograms.reduce((max, p) => Math.max(max, p.tally_order || 0), 0);
    const idsToMove = programsToMove.map((p) => p.id);
    const idSet = new Set(idsToMove);
    const nowIso = new Date().toISOString();

    let cursor = maxOrder;
    // Move into Tallying Workspace (Programs to Tally) in default unstaged state ("Stage")
    setIsStageMutating(true);
    queryClient.setQueryData<StagedProgramResult[]>(queryKey, (old) =>
      (old ?? []).map((p) => {
        if (!idSet.has(p.id)) return p;
        cursor += 1;
        return {
          ...p,
          workflow_stage: 'tally_staging',
          tally_order: cursor,
          moved_to_tally_at: nowIso,
        };
      }),
    );
    setSelectedWaitingIds((prev) => prev.filter((id) => !idSet.has(id)));
    setBusyId(programsToMove.length === 1 ? programsToMove[0].id : '__batch_move__');

    try {
      const res = await resultTallyService.transitionProgramsStage(
        festivalId,
        idsToMove,
        'tally_staging',
        maxOrder + 1,
      );
      if (Array.isArray(res.team_standings)) {
        queryClient.setQueryData<DbTallyTeamStandingRow[]>(
          liveStandingsQueryKey,
          res.team_standings,
        );
      } else {
        queryClient.setQueryData(liveStandingsQueryKey, null);
        await queryClient.invalidateQueries({ queryKey: liveStandingsQueryKey });
      }
      await queryClient.invalidateQueries({ queryKey });
      const single = programsToMove.length === 1 ? programsToMove[0] : null;
      setFeedbackBanner({
        tone: 'success',
        message: single
          ? `Moved "${single.item_name}" into Team Marks. Click "Stage" to add its points to the Live Scoreboard.`
          : `Moved ${programsToMove.length} programs into Team Marks. Click "Stage" on each program to preview team standings.`,
        undoProgramId: single?.id,
        undoAction: single ? 'return_to_waiting' : undefined,
      });
    } catch (err: any) {
      if (previous) queryClient.setQueryData(queryKey, previous);
      setFeedbackBanner({
        tone: 'error',
        message: err?.message || 'Could not move selected programs to Team Marks.',
      });
    } finally {
      mutationLockRef.current = false;
      setIsStageMutating(false);
      setBusyId(null);
    }
  };

  const handleAddToTally = async (program: StagedProgramResult) => {
    await handleMoveProgramsToStaging([program]);
  };

  const handleReturnToWaiting = async (program: StagedProgramResult) => {
    if (!festivalId || mutationLockRef.current) return;
    mutationLockRef.current = true;
    const previous = queryClient.getQueryData<StagedProgramResult[]>(queryKey);
    const wasStaged = stagedForCountIds.includes(program.id);
    const previousStagedIds = [...stagedForCountIds];
    // If currently Staged, deduct its points from the Live Scoreboard first before moving back
    if (wasStaged) {
      persistStagedIds(stagedForCountIds.filter((id) => id !== program.id));
    }
    setIsStageMutating(true);
    queryClient.setQueryData<StagedProgramResult[]>(queryKey, (old) =>
      (old ?? []).map((p) =>
        p.id === program.id
          ? {
              ...p,
              workflow_stage: 'waiting_list',
              tally_order: 0,
              moved_to_tally_at: null,
            }
          : p,
      ),
    );
    setBusyId(program.id);
    try {
      const res = await resultTallyService.transitionProgramsStage(
        festivalId,
        [program.id],
        'waiting_list',
      );
      if (Array.isArray(res.team_standings)) {
        queryClient.setQueryData<DbTallyTeamStandingRow[]>(
          liveStandingsQueryKey,
          res.team_standings,
        );
      } else {
        queryClient.setQueryData(liveStandingsQueryKey, null);
        await queryClient.invalidateQueries({ queryKey: liveStandingsQueryKey });
      }
      await queryClient.invalidateQueries({ queryKey });
      setFeedbackBanner({
        tone: 'success',
        message: wasStaged
          ? `Deducted ${program.total_points} pts from Live Scoreboard and moved "${program.item_name}" back to Waiting to Tally.`
          : `Moved "${program.item_name}" back to Waiting to Tally.`,
        undoProgramId: program.id,
        undoAction: 'move_to_tally',
      });
    } catch (err: any) {
      if (previous) queryClient.setQueryData(queryKey, previous);
      if (wasStaged) persistStagedIds(previousStagedIds);
      setFeedbackBanner({
        tone: 'error',
        message: err?.message || 'Could not move program back to Waiting to Tally.',
      });
    } finally {
      mutationLockRef.current = false;
      setIsStageMutating(false);
      setBusyId(null);
    }
  };

  const handleReturnAllToWaiting = async () => {
    if (!festivalId || activePrograms.length === 0 || mutationLockRef.current) return;
    mutationLockRef.current = true;
    const previous = queryClient.getQueryData<StagedProgramResult[]>(queryKey);
    const activeIdsList = activePrograms.map((p) => p.id);
    const activeIds = new Set(activeIdsList);
    persistStagedIds([]);
    setIsStageMutating(true);
    queryClient.setQueryData<StagedProgramResult[]>(queryKey, (old) =>
      (old ?? []).map((p) =>
        activeIds.has(p.id)
          ? {
              ...p,
              workflow_stage: 'waiting_list',
              tally_order: 0,
              moved_to_tally_at: null,
            }
          : p,
      ),
    );
    setBusyId('__all__');
    try {
      const res = await resultTallyService.transitionProgramsStage(
        festivalId,
        activeIdsList,
        'waiting_list',
      );
      if (Array.isArray(res.team_standings)) {
        queryClient.setQueryData<DbTallyTeamStandingRow[]>(
          liveStandingsQueryKey,
          res.team_standings,
        );
      } else {
        queryClient.setQueryData(liveStandingsQueryKey, null);
        await queryClient.invalidateQueries({ queryKey: liveStandingsQueryKey });
      }
      await queryClient.invalidateQueries({ queryKey });
      setFeedbackBanner({
        tone: 'success',
        message: `Moved all ${activeIdsList.length} programs back to Waiting to Tally.`,
      });
    } catch (err: any) {
      if (previous) queryClient.setQueryData(queryKey, previous);
      setFeedbackBanner({
        tone: 'error',
        message: err?.message || 'Could not move programs back to Waiting to Tally.',
      });
    } finally {
      mutationLockRef.current = false;
      setIsStageMutating(false);
      setBusyId(null);
    }
  };

  const handlePublishPrograms = async (programs: StagedProgramResult[]) => {
    if (!festivalId || programs.length === 0 || mutationLockRef.current) return;
    mutationLockRef.current = true;
    const previous = queryClient.getQueryData<StagedProgramResult[]>(queryKey);
    const previousLiveStandings = queryClient.getQueryData<DbTallyTeamStandingRow[] | null>(
      liveStandingsQueryKey,
    );
    const previousStagedIds = [...stagedForCountIds];
    const previousBatchRecords = [...publishedBatchRecords];
    const ids = programs.map((p) => p.id);
    const idSet = new Set(ids);
    const nowIso = new Date().toISOString();
    const newBatchRecord: PublishedBatchRecord = {
      id: `pub-batch-${Date.now()}`,
      published_at: nowIso,
      program_ids: ids,
    };

    // Atomically move the staged programs to `published` and record the publish batch snapshot
    setIsStageMutating(true);
    setPublishing(true);
    persistStagedIds(stagedForCountIds.filter((id) => !idSet.has(id)));
    persistPublishedBatches([...publishedBatchRecords, newBatchRecord]);
    queryClient.setQueryData<StagedProgramResult[]>(queryKey, (old) =>
      (old ?? []).map((p) =>
        idSet.has(p.id)
          ? {
              ...p,
              workflow_stage: 'published',
              reconciliation_status: 'verified',
              reconciled_at: nowIso,
              updated_at: nowIso,
            }
          : p,
      ),
    );
    try {
      const res = await resultTallyService.publishPrograms(festivalId, ids);
      if (Array.isArray(res.team_standings)) {
        queryClient.setQueryData<DbTallyTeamStandingRow[]>(
          liveStandingsQueryKey,
          res.team_standings,
        );
      } else {
        queryClient.setQueryData(liveStandingsQueryKey, null);
      }
      await invalidateAllResultCaches();
      const nextCumulativeCount = publishedProgramsAll.length + programs.length;
      const milestoneHeading = `After ${nextCumulativeCount} ${nextCumulativeCount === 1 ? 'Program' : 'Programs'}`;
      setSelectedBatchId(newBatchRecord.id);
      setCustomExportProgramIds(null);
      const label =
        programs.length === 1
          ? `"${programs[0].item_name}"`
          : `${res.published_count} programs`;
      const extraNote =
        res.manual_only_count > 0 && res.published_results_count === 0
          ? ` Saved to Published Scoreboard ("${milestoneHeading}").`
          : ` Created Published Scoreboard batch "${milestoneHeading}" and updated the Public Leaderboard.`;
      setFeedbackBanner({
        tone: 'success',
        message: `Published ${label}!${extraNote}`,
      });
    } catch (err: any) {
      if (previous) queryClient.setQueryData(queryKey, previous);
      if (previousLiveStandings !== undefined) {
        queryClient.setQueryData(liveStandingsQueryKey, previousLiveStandings);
      }
      persistStagedIds(previousStagedIds);
      persistPublishedBatches(previousBatchRecords);
      setFeedbackBanner({
        tone: 'error',
        message: err?.message || 'Could not publish scoreboard. Please try again.',
      });
    } finally {
      mutationLockRef.current = false;
      setIsStageMutating(false);
      setPublishing(false);
    }
  };

  const handleUnpublishProgram = async (
    program: StagedProgramResult,
    targetStage: 'tally_staging' | 'waiting_list',
  ) => {
    if (!festivalId || mutationLockRef.current) return;
    mutationLockRef.current = true;
    const previous = queryClient.getQueryData<StagedProgramResult[]>(queryKey);
    const previousLiveStandings = queryClient.getQueryData<DbTallyTeamStandingRow[] | null>(
      liveStandingsQueryKey,
    );
    const previousStagedIds = [...stagedForCountIds];
    const previousBatchRecords = [...publishedBatchRecords];
    const nowIso = new Date().toISOString();

    setPendingUnpublishId(null);
    setIsStageMutating(true);
    setBusyId(program.id);

    // Ensure returned program lands unstaged (never pre-counted in Live Scoreboard)
    if (stagedForCountIds.includes(program.id)) {
      persistStagedIds(stagedForCountIds.filter((id) => id !== program.id));
    }
    // Remove from local publish batch records so milestone counts stay accurate
    persistPublishedBatches(
      publishedBatchRecords
        .map((rec) => ({
          ...rec,
          program_ids: rec.program_ids.filter((id) => id !== program.id),
        }))
        .filter((rec) => rec.program_ids.length > 0),
    );
    if (customExportProgramIds !== null) {
      setCustomExportProgramIds(customExportProgramIds.filter((id) => id !== program.id));
    }

    queryClient.setQueryData<StagedProgramResult[]>(queryKey, (old) =>
      (old ?? []).map((p) =>
        p.id === program.id
          ? {
              ...p,
              workflow_stage: targetStage,
              tally_order: targetStage === 'waiting_list' ? 0 : p.tally_order,
              moved_to_tally_at: targetStage === 'waiting_list' ? null : nowIso,
              reconciled_at: null,
              updated_at: nowIso,
            }
          : p,
      ),
    );

    try {
      const res = await resultTallyService.unpublishProgram(festivalId, program.id, targetStage);
      if (Array.isArray(res.team_standings)) {
        queryClient.setQueryData<DbTallyTeamStandingRow[]>(
          liveStandingsQueryKey,
          res.team_standings,
        );
      } else {
        queryClient.setQueryData(liveStandingsQueryKey, null);
      }
      await invalidateAllResultCaches();
      setFeedbackBanner({
        tone: 'success',
        message:
          targetStage === 'waiting_list'
            ? `Unpublished "${program.item_name}" (−${program.total_points} pts deducted) and moved it back to Waiting to Tally.`
            : `Unpublished "${program.item_name}" (−${program.total_points} pts deducted) and moved it to Team Marks (unstaged).`,
      });
    } catch (err: any) {
      if (previous) queryClient.setQueryData(queryKey, previous);
      if (previousLiveStandings !== undefined) {
        queryClient.setQueryData(liveStandingsQueryKey, previousLiveStandings);
      }
      persistStagedIds(previousStagedIds);
      persistPublishedBatches(previousBatchRecords);
      setFeedbackBanner({
        tone: 'error',
        message: err?.message || 'Could not unpublish program. Please try again.',
      });
    } finally {
      mutationLockRef.current = false;
      setIsStageMutating(false);
      setBusyId(null);
    }
  };

  const handleDeleteProgram = async (program: StagedProgramResult) => {
    setBusyId(program.id);
    try {
      await resultTallyService.deleteStagedResult(program.id);
      setPendingDeleteId(null);
      await queryClient.invalidateQueries({ queryKey });
      setFeedbackBanner({
        tone: 'success',
        message: `Deleted "${program.item_name}" from the Tally Area.`,
      });
    } catch (err: any) {
      setFeedbackBanner({
        tone: 'error',
        message: err?.message || 'Could not delete saved program.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleUndoBanner = async () => {
    if (mutationLockRef.current || isActionInProgress) return;
    if (!feedbackBanner?.undoProgramId || !feedbackBanner.undoAction) return;
    const target = allPrograms.find((p) => p.id === feedbackBanner.undoProgramId);
    if (!target) {
      setFeedbackBanner(null);
      return;
    }
    if (feedbackBanner.undoAction === 'return_to_waiting') {
      await handleReturnToWaiting(target);
    } else {
      await handleAddToTally(target);
    }
  };

  const handleExportTallyCsv = () => {
    if (activePrograms.length === 0) return;
    const csv = buildReconciliationCsv(activePrograms, activeTally.unitStandings);
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `team-tally-sheet-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      setFeedbackBanner({
        tone: 'success',
        message: `Downloaded tally sheet for ${activePrograms.length} programs.`,
      });
    }
  };

  const handleDownloadPublishedResults = () => {
    if (publishedProgramsAll.length === 0 && publishedTeamStandings.length === 0) {
      setFeedbackBanner({
        tone: 'error',
        message: 'No published tallied results are available to download yet.',
      });
      return;
    }
    const csv = buildPublishedTalliedResultsCsv({
      festivalName: activeFestival?.custom_name || 'Festival Results',
      publishedPrograms: publishedProgramsAll,
      teamStandings: publishedTeamStandings,
    });
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `published-tallied-results-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      setFeedbackBanner({
        tone: 'success',
        message: `Downloaded ranked published results (${publishedTeamStandings.length} ${publishedTeamStandings.length === 1 ? 'team' : 'teams'}, ${publishedProgramsAll.length} published ${publishedProgramsAll.length === 1 ? 'program' : 'programs'}).`,
      });
    }
  };

  const handleSelectPublishedBatch = (batchId: string) => {
    setSelectedBatchId(batchId);
    // Reset manual selection override so the default scope becomes ONLY the new programs in the newly selected batch
    setCustomExportProgramIds(null);
  };

  const handleToggleExportProgram = (programId: string) => {
    const baseIds =
      customExportProgramIds !== null
        ? customExportProgramIds
        : (activePublishedSnapshot?.included_programs ?? []).map((p) => p.id);
    const exists = baseIds.includes(programId);
    const nextIds = exists ? baseIds.filter((id) => id !== programId) : [...baseIds, programId];
    setCustomExportProgramIds(nextIds);
  };

  const handleDownloadPublishedSnapshotCsv = (
    snapshot: PublishedBatchSnapshot,
    overridePrograms?: StagedProgramResult[],
  ) => {
    const csv = buildPublishedSnapshotCsv(
      snapshot,
      activeFestival?.custom_name || 'Festival Results',
      undefined,
      overridePrograms,
    );
    const count = (overridePrograms ?? snapshot.included_programs).length;
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `published-scoreboard-after-${snapshot.cumulative_program_count}-programs.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      setFeedbackBanner({
        tone: 'success',
        message: `Downloaded CSV for "${snapshot.heading}" (${count} ${count === 1 ? 'program' : 'programs'}).`,
      });
    }
  };

  const handleDownloadPublishedSnapshotExcel = (
    snapshot: PublishedBatchSnapshot,
    overridePrograms?: StagedProgramResult[],
  ) => {
    const { scoreboardRows, programsRows } = buildPublishedSnapshotExcelRows(
      snapshot,
      activeFestival?.custom_name || 'Festival Results',
      undefined,
      overridePrograms,
    );
    const count = (overridePrograms ?? snapshot.included_programs).length;
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const wb = XLSX.utils.book_new();
      const wsScoreboard = XLSX.utils.aoa_to_sheet(scoreboardRows);
      const wsPrograms = XLSX.utils.aoa_to_sheet(programsRows);
      XLSX.utils.book_append_sheet(wb, wsScoreboard, 'Published Scoreboard');
      XLSX.utils.book_append_sheet(wb, wsPrograms, 'Included Programs');
      const arrayBuf = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
      const blob = new Blob([arrayBuf], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `published-scoreboard-after-${snapshot.cumulative_program_count}-programs.xlsx`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      setFeedbackBanner({
        tone: 'success',
        message: `Downloaded Excel (.xlsx) for "${snapshot.heading}" (${count} ${count === 1 ? 'program' : 'programs'}).`,
      });
    }
  };

  const handleDownloadPublishedSnapshotPdf = (
    snapshot: PublishedBatchSnapshot,
    overridePrograms?: StagedProgramResult[],
  ) => {
    const festivalName = activeFestival?.custom_name || 'Published Scoreboard';
    const programsToExport = overridePrograms ?? snapshot.included_programs;
    const isCustom = overridePrograms !== undefined;
    const scopeLabel = isCustom
      ? `Custom selection: ${programsToExport.length} ${programsToExport.length === 1 ? 'program' : 'programs'}`
      : `${snapshot.range_label} (${programsToExport.length} new in this batch)`;

    if (Platform.OS !== 'web') return;

    try {
      const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(16);
      doc.setTextColor(6, 95, 70);
      doc.text(festivalName, 14, 16);

      doc.setFontSize(13);
      doc.setTextColor(30, 36, 51);
      doc.text(`Published Scoreboard — ${snapshot.heading}`, 14, 23);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      doc.setTextColor(92, 102, 122);
      doc.text(
        `${scopeLabel}  |  Total Published Points: ${snapshot.total_points}  |  Generated: ${new Date().toLocaleString()}`,
        14,
        29,
      );

      autoTable(doc, {
        startY: 34,
        head: [['Rank', 'Team / Unit', 'Batch +', '1st / 2nd / 3rd', 'Total Pts']],
        body: snapshot.scoreboard.map((team) => [
          `#${team.rank}`,
          team.organisation_name,
          team.batch_points_added > 0 ? `+${team.batch_points_added}` : '-',
          `${team.first_count} / ${team.second_count} / ${team.third_count}`,
          String(team.total_points),
        ]),
        theme: 'grid',
        styles: { font: 'helvetica', fontSize: 9, cellPadding: 2.5 },
        headStyles: { fillColor: [0, 133, 77], textColor: [255, 255, 255], fontStyle: 'bold' },
        alternateRowStyles: { fillColor: [244, 252, 248] },
        columnStyles: {
          0: { cellWidth: 16, fontStyle: 'bold' },
          2: { halign: 'right', cellWidth: 24 },
          3: { halign: 'center', cellWidth: 32 },
          4: { halign: 'right', cellWidth: 26, fontStyle: 'bold' },
        },
      });

      let cursorY = ((doc as any).lastAutoTable?.finalY ?? 54) + 10;

      if (programsToExport.length > 0) {
        if (cursorY > 255) {
          doc.addPage();
          cursorY = 18;
        }
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(11);
        doc.setTextColor(30, 36, 51);
        doc.text(
          `Included Published Programs (${programsToExport.length})`,
          14,
          cursorY,
        );
        cursorY += 4;

        const programRows: string[][] = [];
        for (const prog of programsToExport) {
          const entries = normalizeWinnerEntries(prog.entries_json);
          const progTitle = prog.item_code ? `${prog.item_code} · ${prog.item_name}` : prog.item_name;
          if (entries.length === 0) {
            programRows.push([progTitle, prog.category_name, '-', '-', '-', '-', '0']);
          } else {
            for (const entry of entries) {
              programRows.push([
                progTitle,
                prog.category_name,
                entry.rank > 0 ? `#${entry.rank}` : '-',
                entry.participant_name || '-',
                isPlaceholderTeamName(entry.organisation_name) ? '-' : entry.organisation_name,
                entry.grade || '-',
                String(entry.points),
              ]);
            }
          }
        }

        autoTable(doc, {
          startY: cursorY,
          head: [['Program', 'Category', 'Rank', 'Participant', 'Team / Unit', 'Grade', 'Pts']],
          body: programRows,
          theme: 'grid',
          styles: { font: 'helvetica', fontSize: 8, cellPadding: 2, overflow: 'linebreak' },
          headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontStyle: 'bold' },
          alternateRowStyles: { fillColor: [248, 250, 252] },
          columnStyles: {
            2: { halign: 'center', cellWidth: 13 },
            5: { halign: 'center', cellWidth: 14 },
            6: { halign: 'right', cellWidth: 14, fontStyle: 'bold' },
          },
        });
      }

      doc.save(`published-scoreboard-after-${snapshot.cumulative_program_count}-programs.pdf`);
      setFeedbackBanner({
        tone: 'success',
        message: `Downloaded PDF for "${snapshot.heading}" (${programsToExport.length} ${programsToExport.length === 1 ? 'program' : 'programs'}).`,
      });
    } catch {
      // Fallback to XSS-safe printable HTML if direct PDF generation fails
      const html = buildPublishedSnapshotPrintHtml(
        snapshot,
        festivalName,
        undefined,
        overridePrograms,
      );
      if (typeof document !== 'undefined') {
        const iframe = document.createElement('iframe');
        iframe.style.position = 'fixed';
        iframe.style.right = '0';
        iframe.style.bottom = '0';
        iframe.style.width = '0';
        iframe.style.height = '0';
        iframe.style.border = '0';
        iframe.setAttribute('aria-hidden', 'true');
        document.body.appendChild(iframe);
        const iframeDoc = iframe.contentDocument || iframe.contentWindow?.document;
        if (iframeDoc) {
          iframeDoc.open();
          iframeDoc.write(html);
          iframeDoc.close();
          window.setTimeout(() => {
            try {
              iframe.contentWindow?.focus();
              iframe.contentWindow?.print();
            } finally {
              window.setTimeout(() => {
                if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
              }, 1500);
            }
          }, 180);
        }
      }
    }
  };

  const handleDownloadMilestoneCsv = (
    report: MilestoneReport,
    format: MilestoneExportFormat,
  ) => {
    if (report.included_count === 0) return;
    const csv = buildMilestoneCsv(
      report,
      format,
      activeFestival?.custom_name || 'Festival Results',
    );
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const slug = format === 'grand_total' ? 'grand-total' : 'detailed';
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `standings-after-${report.included_count}-programs-${slug}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      setFeedbackBanner({
        tone: 'success',
        message: `Downloaded ${format === 'grand_total' ? 'Grand Total Only' : 'Detailed Printout'} CSV for ${report.label}.`,
      });
    }
  };

  const handlePrintMilestone = (
    report: MilestoneReport,
    format: MilestoneExportFormat,
  ) => {
    if (report.included_count === 0) return;
    const html = buildMilestonePrintHtml(
      report,
      format,
      activeFestival?.custom_name || 'Festival Leaderboard',
    );
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      try {
        const iframe = document.createElement('iframe');
        iframe.style.position = 'fixed';
        iframe.style.right = '0';
        iframe.style.bottom = '0';
        iframe.style.width = '0';
        iframe.style.height = '0';
        iframe.style.border = '0';
        iframe.setAttribute('aria-hidden', 'true');
        document.body.appendChild(iframe);
        const doc = iframe.contentDocument || iframe.contentWindow?.document;
        if (doc) {
          doc.open();
          doc.write(html);
          doc.close();
          window.setTimeout(() => {
            try {
              iframe.contentWindow?.focus();
              iframe.contentWindow?.print();
            } finally {
              window.setTimeout(() => {
                if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
              }, 1500);
            }
          }, 180);
        }
        setFeedbackBanner({
          tone: 'success',
          message: `Opened ${format === 'grand_total' ? 'Grand Total Only' : 'Detailed Printout'} for ${report.label}.`,
        });
      } catch {
        const slug = format === 'grand_total' ? 'grand-total' : 'detailed';
        const blob = new Blob([html], { type: 'text/html;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `standings-after-${report.included_count}-programs-${slug}.html`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
        setFeedbackBanner({
          tone: 'success',
          message: `Saved printable report HTML for ${report.label}.`,
        });
      }
    }
  };

  const renderWaitingPane = () => (
    <View style={styles.leftCard} testID="presaved-vault-section">
      {/* Header */}
      <View style={styles.leftHeader}>
        <View style={{ flex: 1, minWidth: 200 }}>
          <Text style={styles.leftTitle}>Waiting to Tally ({waitingProgramsAll.length})</Text>
          <Text style={styles.leftSubtitle}>
            Uploaded program results not yet added to Team Marks. Move programs individually or in batches.
          </Text>
        </View>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Refresh waiting list"
            onPress={() => void stagedQuery.refetch()}
            style={styles.iconActionBtn}
          >
            <RefreshCw size={14} color="#475569" />
          </TouchableOpacity>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Add Result Manually"
            onPress={() => openModal('single')}
            style={styles.manualAddBtn}
          >
            <Plus size={14} color={ui.colors.primary} />
            <Text style={styles.manualAddBtnText}>Add Manually</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Search Bar */}
      <View style={styles.searchBox}>
        <Search size={15} color="#64748B" />
        <TextInput
          accessibilityLabel="Search waiting program results"
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder="Search waiting program, winner, or team..."
          placeholderTextColor="#94A3B8"
          style={styles.searchInput}
        />
        {!!searchQuery && (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Clear search"
            onPress={() => setSearchQuery('')}
          >
            <X size={14} color="#64748B" />
          </TouchableOpacity>
        )}
      </View>

      {/* Category Filter */}
      {waitingCategories.length > 1 && (
        <View style={styles.categoryRow}>
          {waitingCategories.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <TouchableOpacity
                key={cat}
                accessibilityRole="button"
                onPress={() => setSelectedCategory(cat)}
                style={[styles.catChip, active && styles.catChipActive]}
              >
                <Text style={[styles.catChipText, active && styles.catChipTextActive]}>
                  {cat === 'ALL' ? 'All Categories' : cat}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      )}

      {/* Batch & Range Selection Bar */}
      {filteredWaitingPrograms.length > 0 && (
        <View style={styles.batchBar} testID="waiting-batch-bar">
          <View style={styles.batchBarTop}>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Select or deselect all waiting programs"
              onPress={handleSelectAllWaiting}
              style={styles.batchSelectAllBtn}
              testID="waiting-select-all-btn"
            >
              {selectedWaitingPrograms.length > 0 &&
              selectedWaitingPrograms.length === filteredWaitingPrograms.length ? (
                <CheckSquare size={15} color="#0073EA" />
              ) : (
                <Square size={15} color="#64748B" />
              )}
              <Text style={styles.batchSelectAllText}>
                {selectedWaitingPrograms.length > 0
                  ? `${selectedWaitingPrograms.length} of ${filteredWaitingPrograms.length} selected`
                  : `Select All (${filteredWaitingPrograms.length})`}
              </Text>
            </TouchableOpacity>

            <View style={styles.batchQuickRow}>
              {filteredWaitingPrograms.length >= 2 && (
                <TouchableOpacity
                  accessibilityRole="button"
                  onPress={() => handleSelectWaitingRange(1, Math.min(5, filteredWaitingPrograms.length))}
                  style={styles.rangePresetChip}
                  testID="waiting-select-first-5"
                >
                  <Text style={styles.rangePresetText}>
                    First {Math.min(5, filteredWaitingPrograms.length)}
                  </Text>
                </TouchableOpacity>
              )}
              {filteredWaitingPrograms.length > 5 && (
                <TouchableOpacity
                  accessibilityRole="button"
                  onPress={() => handleSelectWaitingRange(1, Math.min(10, filteredWaitingPrograms.length))}
                  style={styles.rangePresetChip}
                  testID="waiting-select-first-10"
                >
                  <Text style={styles.rangePresetText}>
                    First {Math.min(10, filteredWaitingPrograms.length)}
                  </Text>
                </TouchableOpacity>
              )}
              <View style={styles.rangeInputsWrap}>
                <Text style={styles.rangeLabel}>#</Text>
                <TextInput
                  accessibilityLabel="Range start number"
                  value={rangeStart}
                  onChangeText={(t) => setRangeStart(t.replace(/[^0-9]/g, ''))}
                  keyboardType="numeric"
                  style={styles.rangeInput}
                  testID="waiting-range-start"
                />
                <Text style={styles.rangeLabel}>–</Text>
                <TextInput
                  accessibilityLabel="Range end number"
                  value={rangeEnd}
                  onChangeText={(t) => setRangeEnd(t.replace(/[^0-9]/g, ''))}
                  keyboardType="numeric"
                  style={styles.rangeInput}
                  testID="waiting-range-end"
                />
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel="Apply range selection"
                  onPress={() =>
                    handleSelectWaitingRange(
                      Number(rangeStart || '1'),
                      Number(rangeEnd || String(filteredWaitingPrograms.length)),
                    )
                  }
                  style={styles.rangeApplyBtn}
                  testID="waiting-range-apply-btn"
                >
                  <Text style={styles.rangeApplyText}>Select Range</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>

          {selectedWaitingPrograms.length > 0 && (
            <View style={styles.batchActionRow}>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Clear selection"
                onPress={() => setSelectedWaitingIds([])}
                style={styles.subtleBtn}
              >
                <Text style={styles.subtleBtnText}>Clear</Text>
              </TouchableOpacity>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={`Move ${selectedWaitingPrograms.length} selected programs to Team Marks`}
                disabled={isActionInProgress}
                onPress={() => void handleMoveProgramsToStaging(selectedWaitingPrograms)}
                style={[styles.batchMoveBtn, isActionInProgress && styles.disabledBtn]}
                testID="move-selected-to-staging-btn"
              >
                {busyId === '__batch_move__' ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <>
                    <ArrowRight size={14} color="#FFFFFF" />
                    <Text style={styles.batchMoveBtnText}>
                      Move Selected to Team Marks ({selectedWaitingPrograms.length})
                    </Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          )}
        </View>
      )}

      {/* Waiting Stage Team Scores (Sorted Highest -> Lowest, Unassigned omitted) */}
      {waitingProgramsAll.length > 0 && waitingTeamTotals.length > 0 && (
        <View style={styles.stageScoresStrip} testID="waiting-stage-team-scores">
          <View style={styles.stageScoresHead}>
            <Text style={styles.stageScoresTitle}>Waiting Stage Team Scores</Text>
            <Text style={styles.stageScoresHint}>Highest → Lowest</Text>
          </View>
          <View style={styles.stageScoresList}>
            {waitingTeamTotals.map((t) => (
              <View key={t.organisation_name} style={styles.stageScoreChip}>
                <Text style={styles.stageScoreRank}>#{t.rank}</Text>
                <Text style={styles.stageScoreTeam} numberOfLines={1}>
                  {t.organisation_name}
                </Text>
                <Text style={[styles.stageScorePts, styles.tabularNum]}>{t.points} pts</Text>
              </View>
            ))}
          </View>
        </View>
      )}

      {/* Waiting Program List */}
      {stagedQuery.isLoading ? (
        <View style={styles.loadingState}>
          <ActivityIndicator size="small" color={ui.colors.primary} />
          <Text style={styles.loadingText}>Loading waiting list...</Text>
        </View>
      ) : stagedQuery.isError ? (
        <View style={styles.errorState}>
          <AlertTriangle size={20} color="#B91C1C" />
          <Text style={styles.errorTitle}>Could not load program results</Text>
          <Text style={styles.errorSub}>
            {(stagedQuery.error as Error)?.message || 'Please check your connection and try again.'}
          </Text>
          <TouchableOpacity
            accessibilityRole="button"
            onPress={() => void stagedQuery.refetch()}
            style={styles.retryBtn}
          >
            <RefreshCw size={14} color="#FFFFFF" />
            <Text style={styles.retryBtnText}>Try Again</Text>
          </TouchableOpacity>
        </View>
      ) : filteredWaitingPrograms.length === 0 ? (
        <View style={styles.emptyCard}>
          <FolderOpen size={24} color="#64748B" />
          <Text style={styles.emptyTitle}>
            {waitingProgramsAll.length === 0
              ? 'No programs in the Waiting List'
              : 'No matching programs found'}
          </Text>
          <Text style={styles.emptySub}>
            {waitingProgramsAll.length === 0
              ? 'Save results from Programs or Result Entry using "Save to Tally" and they will automatically appear right here.'
              : 'Clear your search or switch category to view all waiting programs.'}
          </Text>
          {waitingProgramsAll.length === 0 && (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 }}>
              <TouchableOpacity
                accessibilityRole="button"
                onPress={() => router.push('/(admin)/participants/programs' as any)}
                style={styles.primaryCtaBtn}
              >
                <Text style={styles.primaryCtaText}>Go to Programs</Text>
                <ArrowRight size={14} color="#FFFFFF" />
              </TouchableOpacity>
              <TouchableOpacity
                accessibilityRole="button"
                onPress={() => openModal('single')}
                style={styles.secondaryCtaBtn}
              >
                <Plus size={14} color={ui.colors.primary} />
                <Text style={styles.secondaryCtaText}>Add Manually</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      ) : (
        <View style={{ gap: 10 }}>
          {filteredWaitingPrograms.map((program, idx) => {
            const isExpanded = expandedId === program.id;
            const isConfirmingDelete = pendingDeleteId === program.id;
            const isRowBusy = busyId === program.id || busyId === '__batch_move__';
            const isSelected = selectedWaitingIdSet.has(program.id);

            return (
              <View
                key={program.id}
                style={[styles.programCard, isSelected && styles.programCardSelected]}
                testID={`vault-program-${program.id}`}
              >
                <View style={styles.cardTop}>
                  <TouchableOpacity
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: isSelected }}
                    accessibilityLabel={`Select ${program.item_name} for batch staging`}
                    onPress={() => toggleWaitingSelection(program.id)}
                    style={styles.checkboxHit}
                    testID={`select-waiting-${program.id}`}
                  >
                    {isSelected ? (
                      <CheckSquare size={18} color="#0073EA" />
                    ) : (
                      <Square size={18} color="#94A3B8" />
                    )}
                    <Text style={styles.waitingIndexTag}>#{idx + 1}</Text>
                  </TouchableOpacity>

                  <View style={{ flex: 1, minWidth: 150 }}>
                    <View style={styles.stageTitleRow}>
                      <View style={styles.waitingStageBadge}>
                        <Text style={styles.waitingStageBadgeText}>Waiting</Text>
                      </View>
                      <Text style={[styles.programTitle, { flex: 1 }]} numberOfLines={2}>
                        {program.item_code ? `${program.item_code} · ` : ''}
                        {program.item_name}
                      </Text>
                    </View>
                    <Text style={styles.programMeta}>
                      {program.category_name} · {program.winner_count}{' '}
                      {program.winner_count === 1 ? 'winner' : 'winners'} ·{' '}
                      <Text style={styles.metaPtsStrong}>{program.total_points} pts</Text> ·{' '}
                      {getSourceLabel(program)}
                    </Text>
                  </View>

                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel={`Move ${program.item_name} to Team Marks`}
                    disabled={isActionInProgress}
                    onPress={() => void handleAddToTally(program)}
                    style={[styles.addToTallyBtn, isActionInProgress && styles.disabledBtn]}
                    testID={`add-to-tally-${program.id}`}
                  >
                    {isRowBusy ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <>
                        <Text style={styles.addToTallyText}>Move to Team Marks</Text>
                        <ArrowRight size={14} color="#FFFFFF" />
                      </>
                    )}
                  </TouchableOpacity>
                </View>

                {(() => {
                  const teamScores = computeProgramTeamScoreSummary(program, orgsQuery.data ?? []);
                  if (teamScores.length === 0) return null;
                  return (
                    <View style={styles.cardTeamScoresRow} testID={`waiting-team-scores-${program.id}`}>
                      {teamScores.map((ts) => (
                        <View key={ts.organisation_name} style={styles.cardTeamScorePill}>
                          <Text style={styles.cardTeamScoreName} numberOfLines={1}>
                            {ts.organisation_name}
                          </Text>
                          <Text style={[styles.cardTeamScorePts, styles.tabularNum]}>
                            +{ts.points}
                          </Text>
                        </View>
                      ))}
                    </View>
                  );
                })()}

                <View style={styles.winnerLines}>
                  {program.entries_json.slice(0, 3).map((e) => {
                    const hasTeam = Boolean(e.organisation_name && !isPlaceholderTeamName(e.organisation_name));
                    const displayParticipant =
                      e.participant_name && !isPlaceholderTeamName(e.participant_name)
                        ? e.participant_name
                        : hasTeam
                        ? e.organisation_name
                        : 'Winner';
                    return (
                      <Text key={e.id} style={styles.winnerLine} numberOfLines={1}>
                        <Text style={styles.winnerRank}>
                          {e.rank > 0 ? `#${e.rank}` : '•'}
                        </Text>{' '}
                        {displayParticipant}
                        {hasTeam && displayParticipant !== e.organisation_name
                          ? ` (${e.organisation_name})`
                          : ''}{' '}
                        · <Text style={styles.winnerPts}>{e.points} pts</Text>
                      </Text>
                    );
                  })}
                  {program.entries_json.length > 3 && (
                    <Text style={styles.moreText}>
                      +{program.entries_json.length - 3} more winners
                    </Text>
                  )}
                </View>

                <View style={styles.cardFooter}>
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel={`View winners for ${program.item_name}`}
                    onPress={() => setExpandedId(isExpanded ? null : program.id)}
                    style={styles.subtleBtn}
                  >
                    <Text style={styles.subtleBtnText}>
                      {isExpanded ? 'Hide Winners' : `View Winners (${program.winner_count})`}
                    </Text>
                    {isExpanded ? (
                      <ChevronUp size={13} color="#475569" />
                    ) : (
                      <ChevronDown size={13} color="#475569" />
                    )}
                  </TouchableOpacity>

                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <TouchableOpacity
                      accessibilityRole="button"
                      accessibilityLabel={`Edit ${program.item_name}`}
                      onPress={() => openModal('single', program)}
                      style={styles.subtleBtn}
                    >
                      <Edit3 size={13} color="#475569" />
                      <Text style={styles.subtleBtnText}>Edit</Text>
                    </TouchableOpacity>

                    {!isConfirmingDelete ? (
                      <TouchableOpacity
                        accessibilityRole="button"
                        accessibilityLabel={`Delete ${program.item_name}`}
                        onPress={() => setPendingDeleteId(program.id)}
                        style={styles.subtleDeleteBtn}
                      >
                        <Trash2 size={13} color="#B91C1C" />
                      </TouchableOpacity>
                    ) : (
                      <View style={styles.inlineDeleteRow}>
                        <TouchableOpacity
                          accessibilityRole="button"
                          onPress={() => setPendingDeleteId(null)}
                          style={styles.subtleBtn}
                        >
                          <Text style={styles.subtleBtnText}>Cancel</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          accessibilityRole="button"
                          accessibilityLabel={`Confirm delete ${program.item_name}`}
                          onPress={() => void handleDeleteProgram(program)}
                          style={styles.confirmDeleteBtn}
                        >
                          <Text style={styles.confirmDeleteText}>Delete</Text>
                        </TouchableOpacity>
                      </View>
                    )}
                  </View>
                </View>

                {isExpanded && (
                  <View style={styles.expandedTable}>
                    {program.entries_json.map((e) => (
                      <View key={e.id} style={styles.detailRow}>
                        <Text style={[styles.vtd, { width: 38, fontFamily: 'Outfit_700Bold' }]}>
                          {e.rank > 0 ? `#${e.rank}` : '—'}
                        </Text>
                        <Text style={[styles.vtd, { flex: 1.3 }]}>
                          {e.participant_name || '—'}
                          {e.chest_number ? ` (#${e.chest_number})` : ''}
                        </Text>
                        <Text style={[styles.vtd, { flex: 1 }]}>
                          {e.organisation_name && !isPlaceholderTeamName(e.organisation_name)
                            ? e.organisation_name
                            : '—'}
                        </Text>
                        <Text style={[styles.vtd, { width: 40, textAlign: 'center' }]}>
                          {e.grade || '—'}
                        </Text>
                        <Text
                          style={[
                            styles.vtd,
                            styles.tabularNum,
                            { width: 54, textAlign: 'right', fontFamily: 'Outfit_700Bold' },
                          ]}
                        >
                          {e.points} pts
                        </Text>
                      </View>
                    ))}
                  </View>
                )}
              </View>
            );
          })}
        </View>
      )}
    </View>
  );

  const renderPublishedArea = () => {
    const activeSnap = activePublishedSnapshot;
    const exportOverrideArg = isCustomExportOverride ? effectiveExportPrograms : undefined;
    const exportCount = effectiveExportPrograms.length;
    const activeBatchTimeLabel = activeSnap?.published_at
      ? new Date(activeSnap.published_at).toLocaleString(undefined, {
          month: 'short',
          day: 'numeric',
          hour: 'numeric',
          minute: '2-digit',
        })
      : null;

    // Map program ID -> batch heading for display in manual export selector
    const batchLabelByProgramId = new Map<string, string>();
    for (const snap of chronologicalBatchSnapshots) {
      for (const prog of snap.included_programs) {
        batchLabelByProgramId.set(prog.id, snap.heading);
      }
    }

    return (
      <View style={styles.sectionShellPublished} testID="published-area-section">
        {publishedProgramsAll.length === 0 ? (
          <View style={styles.emptyCard}>
            <Globe size={24} color="#00854D" />
            <Text style={styles.emptyTitle}>No published scoreboard yet</Text>
            <Text style={styles.emptySub}>
              Move programs from Waiting to Tally into Team Marks, toggle &ldquo;Stage&rdquo; to preview live team standings, and click &ldquo;Publish&rdquo; to create your first milestone batch.
            </Text>
            <TouchableOpacity
              accessibilityRole="button"
              onPress={() => setActiveTab('team_marks')}
              style={[styles.primaryCtaBtn, { marginTop: 8 }]}
            >
              <Text style={styles.primaryCtaText}>Go to Team Marks</Text>
              <ArrowRight size={14} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
        ) : (
          <>
            {/* TOP WIDGET: Published Scoreboard + Milestone Batch Selector + Export (PDF / CSV / Excel) */}
            {activeSnap && (
              <View
                style={styles.publishedSnapshotCard}
                testID={`published-snapshot-${activeSnap.cumulative_program_count}`}
              >
                {/* Dynamic Milestone Heading */}
                <View style={styles.snapshotHeader}>
                  <View style={{ flex: 1, minWidth: 220 }}>
                    <View style={styles.snapshotHeadingRow}>
                      <View style={styles.snapshotHeadingPill}>
                        <Trophy size={14} color="#FFFFFF" />
                        <Text style={styles.snapshotHeadingText} testID="published-milestone-heading">
                          {activeSnap.heading}
                        </Text>
                      </View>
                      <Text style={styles.snapshotMetaText}>
                        {activeSnap.range_label} (+{activeSnap.batch_program_count}{' '}
                        {activeSnap.batch_program_count === 1 ? 'program' : 'programs'} in batch) ·{' '}
                        {activeSnap.total_points} total pts
                      </Text>
                    </View>
                    {activeBatchTimeLabel && (
                      <Text style={styles.snapshotTimestamp}>
                        Published {activeBatchTimeLabel} · {publishedProgramsAll.length} cumulative published{' '}
                        {publishedProgramsAll.length === 1 ? 'program' : 'programs'}
                      </Text>
                    )}
                  </View>

                  <View style={styles.liveBadge}>
                    <View style={styles.liveDot} />
                    <Text style={styles.liveBadgeText}>Published Scoreboard</Text>
                  </View>
                </View>

                {/* Milestone / Batch Selector */}
                <View style={styles.batchSelectorBox} testID="published-batch-selector">
                  <Text style={styles.batchSelectorLabel}>Select Published Milestone / Batch</Text>
                  <View style={styles.batchChipsRow}>
                    {chronologicalBatchSnapshots.map((snap) => {
                      const isSelectedBatch = snap.batch_id === activeSnap.batch_id;
                      return (
                        <TouchableOpacity
                          key={snap.batch_id}
                          accessibilityRole="button"
                          accessibilityState={{ selected: isSelectedBatch }}
                          onPress={() => handleSelectPublishedBatch(snap.batch_id)}
                          style={[
                            styles.batchSelectorChip,
                            isSelectedBatch && styles.batchSelectorChipActive,
                          ]}
                          testID={`select-batch-${snap.cumulative_program_count}`}
                        >
                          <Text
                            style={[
                              styles.batchSelectorChipTitle,
                              isSelectedBatch && styles.batchSelectorChipTitleActive,
                            ]}
                          >
                            {snap.heading}
                          </Text>
                          <Text
                            style={[
                              styles.batchSelectorChipSub,
                              isSelectedBatch && styles.batchSelectorChipSubActive,
                            ]}
                          >
                            {snap.range_start === snap.range_end
                              ? `#${snap.range_start}`
                              : `#${snap.range_start}–${snap.range_end}`}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>

                {/* Ranked Published Team Scoreboard (Highest -> Lowest) */}
                <View
                  style={styles.snapshotScoreboardWrap}
                  testID={`snapshot-scoreboard-${activeSnap.cumulative_program_count}`}
                >
                  <View style={styles.snapshotSubheaderRow}>
                    <Text style={styles.snapshotSubheading}>
                      Team Standings — {activeSnap.heading} ({activeSnap.scoreboard.length}{' '}
                      {activeSnap.scoreboard.length === 1 ? 'team' : 'teams'})
                    </Text>
                    <Text style={styles.snapshotSubhint}>Highest → Lowest</Text>
                  </View>

                  {activeSnap.scoreboard.length === 0 ? (
                    <Text style={styles.snapshotEmptyText}>
                      No assigned team scores recorded in this milestone.
                    </Text>
                  ) : (
                    <View style={styles.snapshotTable}>
                      <View style={styles.snapshotTableHead}>
                        <Text style={[styles.snapshotTh, { width: 52 }]}>Rank</Text>
                        <Text style={[styles.snapshotTh, { flex: 1 }]}>Team</Text>
                        <Text
                          style={[
                            styles.snapshotTh,
                            styles.tabularNum,
                            { width: 84, textAlign: 'right' },
                          ]}
                        >
                          Batch +
                        </Text>
                        <Text
                          style={[
                            styles.snapshotTh,
                            styles.tabularNum,
                            { width: 92, textAlign: 'right' },
                          ]}
                        >
                          Total Pts
                        </Text>
                      </View>
                      {activeSnap.scoreboard.map((team) => (
                        <View
                          key={`${activeSnap.batch_id}-${team.organisation_name}`}
                          style={[
                            styles.snapshotTableRow,
                            team.rank === 1 && styles.snapshotTableRowFirst,
                          ]}
                        >
                          <Text
                            style={[
                              styles.snapshotRankCell,
                              { width: 52 },
                              team.rank === 1 && styles.snapshotRankFirst,
                            ]}
                          >
                            #{team.rank}
                          </Text>
                          <Text style={[styles.snapshotTeamCell, { flex: 1 }]} numberOfLines={1}>
                            {team.organisation_name}
                          </Text>
                          <Text
                            style={[
                              styles.snapshotBatchGainCell,
                              styles.tabularNum,
                              { width: 84, textAlign: 'right' },
                            ]}
                          >
                            {team.batch_points_added > 0 ? `+${team.batch_points_added}` : '—'}
                          </Text>
                          <Text
                            style={[
                              styles.snapshotTotalCell,
                              styles.tabularNum,
                              { width: 92, textAlign: 'right' },
                            ]}
                          >
                            {team.total_points}
                          </Text>
                        </View>
                      ))}
                    </View>
                  )}
                </View>

                {/* Export Scope + Manual Selection Override + PDF / CSV / Excel Download Controls */}
                <View style={styles.exportPanel} testID="published-export-panel">
                  <View style={styles.exportPanelTop}>
                    <View style={{ flex: 1, minWidth: 220 }}>
                      <Text style={styles.exportPanelTitle}>
                        Export {activeSnap.heading} (Scoreboard + Programs)
                      </Text>
                      <Text style={styles.exportPanelSub}>
                        {isCustomExportOverride
                          ? `Custom selection: ${exportCount} of ${publishedProgramsAll.length} published ${publishedProgramsAll.length === 1 ? 'program' : 'programs'} selected`
                          : `Default batch scope: ${activeSnap.range_label} (${exportCount} new ${exportCount === 1 ? 'program' : 'programs'} in this batch)`}
                      </Text>
                    </View>

                    <View style={styles.exportActionsRow}>
                      <TouchableOpacity
                        accessibilityRole="button"
                        accessibilityLabel="Customize exported programs"
                        onPress={() => setShowExportSelector((prev) => !prev)}
                        style={[
                          styles.customizeExportBtn,
                          (showExportSelector || isCustomExportOverride) &&
                            styles.customizeExportBtnActive,
                        ]}
                        testID="toggle-export-selector-btn"
                      >
                        <SlidersHorizontal
                          size={13}
                          color={showExportSelector || isCustomExportOverride ? '#0073EA' : '#475569'}
                        />
                        <Text
                          style={[
                            styles.customizeExportBtnText,
                            (showExportSelector || isCustomExportOverride) &&
                              styles.customizeExportBtnTextActive,
                          ]}
                        >
                          {showExportSelector ? 'Hide Program Picker' : `Customize (${exportCount})`}
                        </Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        accessibilityRole="button"
                        accessibilityLabel={`Download ${activeSnap.heading} as PDF`}
                        onPress={() =>
                          handleDownloadPublishedSnapshotPdf(activeSnap, exportOverrideArg)
                        }
                        style={styles.exportFormatBtnPdf}
                        testID="export-published-pdf-btn"
                      >
                        <FileText size={13} color="#FFFFFF" />
                        <Text style={styles.exportFormatBtnPrimaryText}>PDF</Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        accessibilityRole="button"
                        accessibilityLabel={`Download ${activeSnap.heading} as CSV`}
                        onPress={() =>
                          handleDownloadPublishedSnapshotCsv(activeSnap, exportOverrideArg)
                        }
                        style={styles.exportFormatBtnCsv}
                        testID="export-published-csv-btn"
                      >
                        <Download size={13} color="#065F46" />
                        <Text style={styles.exportFormatBtnSecondaryText}>CSV</Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        accessibilityRole="button"
                        accessibilityLabel={`Download ${activeSnap.heading} as Excel`}
                        onPress={() =>
                          handleDownloadPublishedSnapshotExcel(activeSnap, exportOverrideArg)
                        }
                        style={styles.exportFormatBtnExcel}
                        testID="export-published-excel-btn"
                      >
                        <FileSpreadsheet size={13} color="#1E40AF" />
                        <Text style={styles.exportFormatBtnExcelText}>Excel</Text>
                      </TouchableOpacity>
                    </View>
                  </View>

                  {showExportSelector && (
                    <View style={styles.exportPickerBox} testID="export-program-picker">
                      <View style={styles.exportPickerPresetsRow}>
                        <Text style={styles.exportPickerHint}>
                          Check/uncheck programs to override the default export scope:
                        </Text>
                        <View style={styles.exportPresetChips}>
                          <TouchableOpacity
                            accessibilityRole="button"
                            onPress={() => setCustomExportProgramIds(null)}
                            style={[
                              styles.rangePresetChip,
                              !isCustomExportOverride && styles.exportPresetChipActive,
                            ]}
                          >
                            <Text
                              style={[
                                styles.rangePresetText,
                                !isCustomExportOverride && styles.exportPresetTextActive,
                              ]}
                            >
                              Batch Only ({activeSnap.range_label})
                            </Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            accessibilityRole="button"
                            onPress={() =>
                              setCustomExportProgramIds([...activeSnap.cumulative_program_ids])
                            }
                            style={styles.rangePresetChip}
                          >
                            <Text style={styles.rangePresetText}>
                              All Up To {activeSnap.heading}
                            </Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            accessibilityRole="button"
                            onPress={() =>
                              setCustomExportProgramIds(publishedProgramsAll.map((p) => p.id))
                            }
                            style={styles.rangePresetChip}
                          >
                            <Text style={styles.rangePresetText}>
                              All Published ({publishedProgramsAll.length})
                            </Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            accessibilityRole="button"
                            onPress={() => setCustomExportProgramIds([])}
                            style={styles.rangePresetChip}
                          >
                            <Text style={styles.rangePresetText}>Scoreboard Only (0)</Text>
                          </TouchableOpacity>
                        </View>
                      </View>

                      <View style={styles.exportPickerGrid}>
                        {publishedProgramsAll.map((prog, index) => {
                          const checked = effectiveExportProgramIdSet.has(prog.id);
                          const batchTag = batchLabelByProgramId.get(prog.id);
                          return (
                            <TouchableOpacity
                              key={`export-opt-${prog.id}`}
                              accessibilityRole="checkbox"
                              accessibilityState={{ checked }}
                              onPress={() => handleToggleExportProgram(prog.id)}
                              style={[
                                styles.exportPickerItem,
                                checked && styles.exportPickerItemChecked,
                              ]}
                              testID={`export-select-program-${prog.id}`}
                            >
                              {checked ? (
                                <CheckSquare size={15} color="#00854D" />
                              ) : (
                                <Square size={15} color="#94A3B8" />
                              )}
                              <Text style={styles.exportPickerItemTitle} numberOfLines={1}>
                                #{index + 1} · {prog.item_code ? `${prog.item_code} · ` : ''}
                                {prog.item_name}
                              </Text>
                              {batchTag && (
                                <View style={styles.exportPickerBatchTag}>
                                  <Text style={styles.exportPickerBatchTagText}>{batchTag}</Text>
                                </View>
                              )}
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    </View>
                  )}
                </View>
              </View>
            )}

            {/* BELOW SCOREBOARD: Published Programs List (Grouped & Filterable by Batch, with Undo & Edit) */}
            <View style={styles.publishedListShell} testID="published-programs-list-section">
              <View style={styles.publishedListHeader}>
                <View style={{ flex: 1, minWidth: 200 }}>
                  <Text style={styles.leftTitle}>
                    Published Programs ({publishedProgramsAll.length})
                  </Text>
                  <Text style={styles.leftSubtitle}>
                    Grouped by publish batch. Edit any published result to recalculate standings, or Undo to unpublish it back to Team Marks or Waiting to Tally.
                  </Text>
                </View>
              </View>

              {/* Batch Filter Chips */}
              <View style={styles.categoryRow} testID="published-list-batch-filter">
                <TouchableOpacity
                  accessibilityRole="button"
                  onPress={() => setPublishedListBatchFilter('ALL')}
                  style={[
                    styles.catChip,
                    publishedListBatchFilter === 'ALL' && styles.catChipPublishedActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.catChipText,
                      publishedListBatchFilter === 'ALL' && styles.catChipTextActive,
                    ]}
                  >
                    All Batches ({publishedBatchSnapshots.length})
                  </Text>
                </TouchableOpacity>
                {chronologicalBatchSnapshots.map((snap) => {
                  const active = publishedListBatchFilter === snap.batch_id;
                  return (
                    <TouchableOpacity
                      key={`filter-${snap.batch_id}`}
                      accessibilityRole="button"
                      onPress={() => setPublishedListBatchFilter(snap.batch_id)}
                      style={[styles.catChip, active && styles.catChipPublishedActive]}
                    >
                      <Text style={[styles.catChipText, active && styles.catChipTextActive]}>
                        {snap.heading} ({snap.range_label})
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {/* Search & Category Filters */}
              <View style={styles.publishedFilterRow}>
                <View style={[styles.searchBox, { flex: 1, minWidth: 220 }]}>
                  <Search size={15} color="#64748B" />
                  <TextInput
                    accessibilityLabel="Search published programs"
                    value={publishedSearch}
                    onChangeText={setPublishedSearch}
                    placeholder="Search published program, winner, or team..."
                    placeholderTextColor="#94A3B8"
                    style={styles.searchInput}
                  />
                  {!!publishedSearch && (
                    <TouchableOpacity
                      accessibilityRole="button"
                      accessibilityLabel="Clear published search"
                      onPress={() => setPublishedSearch('')}
                    >
                      <X size={14} color="#64748B" />
                    </TouchableOpacity>
                  )}
                </View>

                {publishedCategories.length > 1 && (
                  <View style={styles.categoryRow}>
                    {publishedCategories.map((cat) => {
                      const active = publishedCategory === cat;
                      return (
                        <TouchableOpacity
                          key={cat}
                          accessibilityRole="button"
                          onPress={() => setPublishedCategory(cat)}
                          style={[styles.catChip, active && styles.catChipPublishedActive]}
                        >
                          <Text style={[styles.catChipText, active && styles.catChipTextActive]}>
                            {cat === 'ALL' ? 'All Categories' : cat}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                )}
              </View>

              {filteredPublishedSnapshots.length === 0 ? (
                <View style={styles.emptyCard}>
                  <Globe size={22} color="#64748B" />
                  <Text style={styles.emptyTitle}>No published programs match your filter</Text>
                  <Text style={styles.emptySub}>
                    Clear your search or choose All Batches / All Categories to view all published programs.
                  </Text>
                </View>
              ) : (
                <View style={styles.publishedSnapshotsList} testID="published-snapshots-list">
                  {filteredPublishedSnapshots.map((snapshot) => {
                    const publishedTimeLabel = snapshot.published_at
                      ? new Date(snapshot.published_at).toLocaleString(undefined, {
                          month: 'short',
                          day: 'numeric',
                          hour: 'numeric',
                          minute: '2-digit',
                        })
                      : null;

                    return (
                      <View
                        key={snapshot.batch_id}
                        style={styles.publishedBatchGroup}
                        testID={`published-batch-group-${snapshot.cumulative_program_count}`}
                      >
                        <View style={styles.publishedBatchGroupHeader}>
                          <View style={styles.snapshotHeadingRow}>
                            <View style={styles.batchGroupPill}>
                              <Text style={styles.batchGroupPillText}>{snapshot.heading}</Text>
                            </View>
                            <Text style={styles.snapshotMetaText}>
                              {snapshot.range_label} · {snapshot.included_programs.length}{' '}
                              {snapshot.included_programs.length === 1 ? 'program' : 'programs'}
                              {publishedTimeLabel ? ` · ${publishedTimeLabel}` : ''}
                            </Text>
                          </View>

                          <TouchableOpacity
                            accessibilityRole="button"
                            onPress={() => handleSelectPublishedBatch(snapshot.batch_id)}
                            style={styles.viewBatchScoreboardBtn}
                          >
                            <Text style={styles.viewBatchScoreboardText}>
                              {activeSnap?.batch_id === snapshot.batch_id
                                ? 'Viewing Above'
                                : 'View Scoreboard'}
                            </Text>
                          </TouchableOpacity>
                        </View>

                        <View style={styles.publishedGrid}>
                          {snapshot.included_programs.map((program) => {
                            const publishOrder =
                              publishedProgramsAll.findIndex((p) => p.id === program.id) + 1;
                            const isExpanded = expandedId === program.id;
                            const isConfirmingUnpublish = pendingUnpublishId === program.id;
                            const isRowBusy = busyId === program.id;

                            return (
                              <View
                                key={program.id}
                                style={[
                                  styles.programCard,
                                  styles.programCardPublished,
                                  isSplitDesktop && styles.publishedGridCardDesktop,
                                ]}
                                testID={`published-program-${program.id}`}
                              >
                                <View style={styles.cardTop}>
                                  <View style={{ flex: 1, minWidth: 150 }}>
                                    <Text style={styles.programTitle} numberOfLines={2}>
                                      #{publishOrder} ·{' '}
                                      {program.item_code ? `${program.item_code} · ` : ''}
                                      {program.item_name}
                                    </Text>
                                    <Text style={styles.programMeta}>
                                      {program.category_name} · {program.winner_count}{' '}
                                      {program.winner_count === 1 ? 'winner' : 'winners'} ·{' '}
                                      <Text style={styles.metaPtsStrong}>
                                        {program.total_points} pts
                                      </Text>
                                    </Text>
                                  </View>

                                  <View style={styles.liveBadge}>
                                    <View style={styles.liveDot} />
                                    <Text style={styles.liveBadgeText}>Published</Text>
                                  </View>
                                </View>

                                {(() => {
                                  const teamScores = computeProgramTeamScoreSummary(
                                    program,
                                    orgsQuery.data ?? [],
                                  );
                                  if (teamScores.length === 0) return null;
                                  return (
                                    <View
                                      style={styles.cardTeamScoresRow}
                                      testID={`published-team-scores-${program.id}`}
                                    >
                                      {teamScores.map((ts) => (
                                        <View
                                          key={ts.organisation_name}
                                          style={styles.cardTeamScorePill}
                                        >
                                          <Text style={styles.cardTeamScoreName} numberOfLines={1}>
                                            {ts.organisation_name}
                                          </Text>
                                          <Text
                                            style={[
                                              styles.cardTeamScorePtsPublished,
                                              styles.tabularNum,
                                            ]}
                                          >
                                            +{ts.points}
                                          </Text>
                                        </View>
                                      ))}
                                    </View>
                                  );
                                })()}

                                <View style={styles.winnerLines}>
                                  {program.entries_json.slice(0, 3).map((e) => {
                                    const hasTeam = Boolean(
                                      e.organisation_name &&
                                        !isPlaceholderTeamName(e.organisation_name),
                                    );
                                    const displayParticipant =
                                      e.participant_name &&
                                      !isPlaceholderTeamName(e.participant_name)
                                        ? e.participant_name
                                        : hasTeam
                                        ? e.organisation_name
                                        : 'Winner';
                                    return (
                                      <Text key={e.id} style={styles.winnerLine} numberOfLines={1}>
                                        <Text style={styles.winnerRank}>
                                          {e.rank > 0 ? `#${e.rank}` : '•'}
                                        </Text>{' '}
                                        {displayParticipant}
                                        {hasTeam && displayParticipant !== e.organisation_name
                                          ? ` (${e.organisation_name})`
                                          : ''}{' '}
                                        · <Text style={styles.winnerPts}>{e.points} pts</Text>
                                      </Text>
                                    );
                                  })}
                                  {program.entries_json.length > 3 && (
                                    <Text style={styles.moreText}>
                                      +{program.entries_json.length - 3} more winners
                                    </Text>
                                  )}
                                </View>

                                <View style={styles.cardFooter}>
                                  <TouchableOpacity
                                    accessibilityRole="button"
                                    accessibilityLabel={`View winners for ${program.item_name}`}
                                    onPress={() => setExpandedId(isExpanded ? null : program.id)}
                                    style={styles.subtleBtn}
                                  >
                                    <Text style={styles.subtleBtnText}>
                                      {isExpanded
                                        ? 'Hide Winners'
                                        : `View Winners (${program.winner_count})`}
                                    </Text>
                                    {isExpanded ? (
                                      <ChevronUp size={13} color="#475569" />
                                    ) : (
                                      <ChevronDown size={13} color="#475569" />
                                    )}
                                  </TouchableOpacity>

                                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                                    <TouchableOpacity
                                      accessibilityRole="button"
                                      accessibilityLabel={`Edit published program ${program.item_name}`}
                                      disabled={isActionInProgress}
                                      onPress={() => openModal('single', program)}
                                      style={[styles.subtleBtn, isActionInProgress && styles.disabledBtn]}
                                      testID={`edit-published-${program.id}`}
                                    >
                                      <Edit3 size={13} color="#475569" />
                                      <Text style={styles.subtleBtnText}>Edit</Text>
                                    </TouchableOpacity>

                                    <TouchableOpacity
                                      accessibilityRole="button"
                                      accessibilityLabel={`Undo publish for ${program.item_name}`}
                                      disabled={isActionInProgress}
                                      onPress={() =>
                                        setPendingUnpublishId(
                                          isConfirmingUnpublish ? null : program.id,
                                        )
                                      }
                                      style={[
                                        styles.unpublishTriggerBtn,
                                        isActionInProgress && styles.disabledBtn,
                                      ]}
                                      testID={`undo-published-${program.id}`}
                                    >
                                      {isRowBusy ? (
                                        <ActivityIndicator size="small" color="#B45309" />
                                      ) : (
                                        <>
                                          <RotateCcw size={13} color="#B45309" />
                                          <Text style={styles.unpublishTriggerText}>Undo</Text>
                                        </>
                                      )}
                                    </TouchableOpacity>
                                  </View>
                                </View>

                                {isConfirmingUnpublish && (
                                  <View
                                    style={styles.unpublishConfirmBox}
                                    testID={`unpublish-confirm-${program.id}`}
                                  >
                                    <Text style={styles.unpublishConfirmTitle}>
                                      Unpublish &ldquo;{program.item_name}&rdquo; (−{program.total_points}{' '}
                                      pts)? Choose destination:
                                    </Text>
                                    <View style={styles.unpublishConfirmActions}>
                                      <TouchableOpacity
                                        accessibilityRole="button"
                                        disabled={isActionInProgress}
                                        onPress={() =>
                                          void handleUnpublishProgram(program, 'tally_staging')
                                        }
                                        style={[
                                          styles.unpublishDestPrimaryBtn,
                                          isActionInProgress && styles.disabledBtn,
                                        ]}
                                        testID={`unpublish-to-team-marks-${program.id}`}
                                      >
                                        <Text style={styles.unpublishDestPrimaryText}>
                                          Team Marks (Unstaged)
                                        </Text>
                                      </TouchableOpacity>

                                      <TouchableOpacity
                                        accessibilityRole="button"
                                        disabled={isActionInProgress}
                                        onPress={() =>
                                          void handleUnpublishProgram(program, 'waiting_list')
                                        }
                                        style={[
                                          styles.unpublishDestSecondaryBtn,
                                          isActionInProgress && styles.disabledBtn,
                                        ]}
                                        testID={`unpublish-to-waiting-${program.id}`}
                                      >
                                        <Text style={styles.unpublishDestSecondaryText}>
                                          Waiting to Tally
                                        </Text>
                                      </TouchableOpacity>

                                      <TouchableOpacity
                                        accessibilityRole="button"
                                        onPress={() => setPendingUnpublishId(null)}
                                        style={styles.subtleBtn}
                                      >
                                        <Text style={styles.subtleBtnText}>Cancel</Text>
                                      </TouchableOpacity>
                                    </View>
                                  </View>
                                )}

                                {isExpanded && (
                                  <View style={styles.expandedTable}>
                                    {program.entries_json.map((e) => (
                                      <View key={e.id} style={styles.detailRow}>
                                        <Text
                                          style={[
                                            styles.vtd,
                                            { width: 38, fontFamily: 'Outfit_700Bold' },
                                          ]}
                                        >
                                          {e.rank > 0 ? `#${e.rank}` : '—'}
                                        </Text>
                                        <Text style={[styles.vtd, { flex: 1.3 }]}>
                                          {e.participant_name || '—'}
                                          {e.chest_number ? ` (#${e.chest_number})` : ''}
                                        </Text>
                                        <Text style={[styles.vtd, { flex: 1 }]}>
                                          {e.organisation_name &&
                                          !isPlaceholderTeamName(e.organisation_name)
                                            ? e.organisation_name
                                            : '—'}
                                        </Text>
                                        <Text style={[styles.vtd, { width: 40, textAlign: 'center' }]}>
                                          {e.grade || '—'}
                                        </Text>
                                        <Text
                                          style={[
                                            styles.vtd,
                                            styles.tabularNum,
                                            {
                                              width: 54,
                                              textAlign: 'right',
                                              fontFamily: 'Outfit_700Bold',
                                            },
                                          ]}
                                        >
                                          {e.points} pts
                                        </Text>
                                      </View>
                                    ))}
                                  </View>
                                )}
                              </View>
                            );
                          })}
                        </View>
                      </View>
                    );
                  })}
                </View>
              )}
            </View>
          </>
        )}
      </View>
    );
  };

  return (
    <View style={styles.page}>
      {/* 3-Tab Tally Area Navigation: Waiting to Tally | Team Marks | Published Scoreboard */}
      <View style={styles.tallyTabBar} testID="tally-section-tabs">
        <TouchableOpacity
          accessibilityRole="tab"
          accessibilityState={{ selected: activeTab === 'waiting' }}
          onPress={() => setActiveTab('waiting')}
          style={[styles.tallyTabBtn, activeTab === 'waiting' && styles.tallyTabBtnWaitingActive]}
          testID="tab-waiting-to-tally"
        >
          <View style={styles.tallyTabTopRow}>
            <FolderOpen
              size={15}
              color={activeTab === 'waiting' ? '#FFFFFF' : '#475569'}
            />
            <Text
              style={[
                styles.tallyTabTitle,
                activeTab === 'waiting' && styles.tallyTabTitleActive,
              ]}
            >
              Waiting to Tally
            </Text>
            <View
              style={[
                styles.tallyTabCountBadge,
                activeTab === 'waiting' && styles.tallyTabCountBadgeActive,
              ]}
            >
              <Text
                style={[
                  styles.tallyTabCountText,
                  activeTab === 'waiting' && styles.tallyTabCountTextActive,
                ]}
              >
                {waitingProgramsAll.length}
              </Text>
            </View>
          </View>
          <Text
            style={[
              styles.tallyTabSub,
              activeTab === 'waiting' && styles.tallyTabSubActive,
            ]}
            numberOfLines={1}
          >
            Uploaded results not yet in Team Marks
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          accessibilityRole="tab"
          accessibilityState={{ selected: activeTab === 'team_marks' }}
          onPress={() => setActiveTab('team_marks')}
          style={[styles.tallyTabBtn, activeTab === 'team_marks' && styles.tallyTabBtnMarksActive]}
          testID="tab-team-marks"
        >
          <View style={styles.tallyTabTopRow}>
            <Trophy
              size={15}
              color={activeTab === 'team_marks' ? '#FFFFFF' : '#475569'}
            />
            <Text
              style={[
                styles.tallyTabTitle,
                activeTab === 'team_marks' && styles.tallyTabTitleActive,
              ]}
            >
              Team Marks
            </Text>
            <View
              style={[
                styles.tallyTabCountBadge,
                activeTab === 'team_marks' && styles.tallyTabCountBadgeActive,
              ]}
            >
              <Text
                style={[
                  styles.tallyTabCountText,
                  activeTab === 'team_marks' && styles.tallyTabCountTextActive,
                ]}
              >
                {activePrograms.length}
              </Text>
            </View>
          </View>
          <Text
            style={[
              styles.tallyTabSub,
              activeTab === 'team_marks' && styles.tallyTabSubActive,
            ]}
            numberOfLines={1}
          >
            {stagedProgramIdSet.size > 0
              ? `${stagedProgramIdSet.size} staged (+${projectedScoreboard.total_added_points} pts live)`
              : 'Live scoreboard · Stage & Publish'}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          accessibilityRole="tab"
          accessibilityState={{ selected: activeTab === 'published' }}
          onPress={() => setActiveTab('published')}
          style={[
            styles.tallyTabBtn,
            activeTab === 'published' && styles.tallyTabBtnPublishedActive,
          ]}
          testID="tab-published-scoreboard"
        >
          <View style={styles.tallyTabTopRow}>
            <Globe
              size={15}
              color={activeTab === 'published' ? '#FFFFFF' : '#475569'}
            />
            <Text
              style={[
                styles.tallyTabTitle,
                activeTab === 'published' && styles.tallyTabTitleActive,
              ]}
            >
              Published Scoreboard
            </Text>
            <View
              style={[
                styles.tallyTabCountBadge,
                activeTab === 'published' && styles.tallyTabCountBadgeActive,
              ]}
            >
              <Text
                style={[
                  styles.tallyTabCountText,
                  activeTab === 'published' && styles.tallyTabCountTextActive,
                ]}
              >
                {publishedProgramsAll.length}
              </Text>
            </View>
          </View>
          <Text
            style={[
              styles.tallyTabSub,
              activeTab === 'published' && styles.tallyTabSubActive,
            ]}
            numberOfLines={1}
          >
            {activePublishedSnapshot
              ? `${activePublishedSnapshot.heading} · ${publishedBatchSnapshots.length} ${publishedBatchSnapshots.length === 1 ? 'batch' : 'batches'}`
              : 'Milestones, PDF/CSV/Excel & Undo'}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Inline Feedback Toast Banner */}
      {feedbackBanner && (
        <View
          style={[
            styles.banner,
            feedbackBanner.tone === 'error' ? styles.bannerError : styles.bannerSuccess,
          ]}
          testID="tally-feedback-banner"
        >
          {feedbackBanner.tone === 'error' ? (
            <AlertTriangle size={16} color="#B91C1C" />
          ) : (
            <CheckCircle2 size={16} color="#00854D" />
          )}
          <Text
            style={[
              styles.bannerText,
              { color: feedbackBanner.tone === 'error' ? '#B91C1C' : '#065F46' },
            ]}
          >
            {feedbackBanner.message}
          </Text>
          {feedbackBanner.undoProgramId && (
            <TouchableOpacity
              accessibilityRole="button"
              disabled={isActionInProgress}
              onPress={() => void handleUndoBanner()}
              style={[styles.undoBtn, isActionInProgress && styles.disabledBtn]}
            >
              <Text style={styles.undoBtnText}>Undo</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Dismiss notification"
            onPress={() => setFeedbackBanner(null)}
          >
            <X size={15} color="#64748B" />
          </TouchableOpacity>
        </View>
      )}

      {/* TAB 1: Waiting to Tally */}
      {activeTab === 'waiting' && renderWaitingPane()}

      {/* TAB 2: Team Marks (Live Scoreboard Top Widget + Unpublished Programs Below) */}
      {activeTab === 'team_marks' && (
        <View style={{ gap: 14 }} testID="team-marks-section">
          <LiveTeamScoreboard
            activePrograms={activePrograms}
            stagedPrograms={stagedProgramsList}
            allPrograms={allPrograms}
            festivalTeams={orgsQuery.data ?? []}
            projected={projectedScoreboard}
            publishedCount={publishedProgramsAll.length}
            onDownloadPublished={handleDownloadPublishedResults}
            onPrintMilestone={handlePrintMilestone}
            onDownloadMilestoneCsv={handleDownloadMilestoneCsv}
          />

          <ActiveTallyPanel
            activePrograms={activePrograms}
            stagedProgramIds={stagedProgramIdSet}
            festivalTeams={orgsQuery.data ?? []}
            tally={activeTally}
            projected={projectedScoreboard}
            baselineTeams={baselineTeams}
            busyId={busyId}
            publishing={publishing}
            isMutationBusy={isActionInProgress}
            onToggleStageProgram={handleToggleStageProgram}
            onReturnToWaiting={(p) => void handleReturnToWaiting(p)}
            onPublishPrograms={(list) => void handlePublishPrograms(list)}
            onEditProgram={(p) => openModal('single', p)}
            onExportCsv={handleExportTallyCsv}
            onReturnAllToWaiting={() => void handleReturnAllToWaiting()}
          />
        </View>
      )}

      {/* TAB 3: Published Scoreboard (Published Scoreboard Top Widget + Published Programs List Below) */}
      {activeTab === 'published' && renderPublishedArea()}

      {/* Optional Manual Entry / Sheet Paste / Edit Modal */}
      <PreSaveResultsModal
        visible={modalVisible}
        initialTab={modalTab}
        editingProgram={editingProgram}
        festivalItems={festivalItemsQuery.data ?? []}
        organisations={orgsQuery.data ?? []}
        festivalResults={festivalResults}
        existingItemNames={existingItemNames}
        saving={savingModal}
        onClose={() => {
          setModalVisible(false);
          setEditingProgram(null);
        }}
        onSaveBatch={handleSaveBatch}
        onUpdateProgram={handleUpdateProgram}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    gap: 14,
  },
  stepsCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E6E9EF',
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 12,
  },
  stepItem: {
    flex: 1,
    minWidth: 190,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  stepNum: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepNumActive: {
    backgroundColor: '#0073EA',
  },
  stepNumDone: {
    backgroundColor: '#0073EA',
  },
  stepNumGreen: {
    backgroundColor: '#00854D',
  },
  stepNumText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 13,
    color: '#475569',
  },
  stepNumTextActive: {
    color: '#FFFFFF',
  },
  stepTitle: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 13.5,
    color: '#1E2433',
  },
  stepDesc: {
    fontFamily: 'Outfit_400Regular',
    fontSize: 12,
    color: '#5C667A',
    marginTop: 1,
  },
  stepDivider: {
    width: 1,
    height: 26,
    backgroundColor: '#E6E9EF',
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 12,
    borderWidth: 1,
  },
  bannerSuccess: {
    backgroundColor: '#ECFDF5',
    borderColor: '#A7F3D0',
  },
  bannerError: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
  },
  bannerText: {
    flex: 1,
    fontFamily: 'Outfit_700Bold',
    fontSize: 13,
  },
  undoBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 7,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#6EE7B7',
  },
  undoBtnText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 12,
    color: '#00854D',
  },
  mobileSwitchRow: {
    flexDirection: 'row',
    gap: 8,
  },
  mobileSwitchBtn: {
    flex: 1,
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  mobileSwitchBtnActive: {
    backgroundColor: '#0073EA',
    borderColor: '#0073EA',
  },
  mobileSwitchBtnActiveGreen: {
    backgroundColor: '#00854D',
    borderColor: '#00854D',
  },
  mobileSwitchText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 13,
    color: '#475569',
  },
  mobileSwitchTextActive: {
    color: '#FFFFFF',
  },
  splitWorkspace: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 16,
  },
  leftPane: {
    flex: 0.85,
    minWidth: 0,
  },
  rightPane: {
    flex: 1.15,
    minWidth: 0,
  },
  leftCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E6E9EF',
    padding: 18,
    gap: 12,
  },
  leftHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#E6E9EF',
    paddingBottom: 12,
  },
  leftTitle: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 17,
    color: '#1E2433',
  },
  leftSubtitle: {
    fontFamily: 'Outfit_400Regular',
    fontSize: 12.5,
    color: '#5C667A',
    marginTop: 3,
    lineHeight: 18,
  },
  iconActionBtn: {
    width: 34,
    height: 34,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  manualAddBtn: {
    height: 34,
    paddingHorizontal: 11,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    backgroundColor: '#EFF6FF',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  manualAddBtnText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 12,
    color: ui.colors.primary,
  },
  tabRow: {
    flexDirection: 'row',
    gap: 8,
  },
  tabBtn: {
    flex: 1,
    height: 36,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  tabBtnActive: {
    backgroundColor: '#0073EA',
    borderColor: '#0073EA',
  },
  tabBtnPublishedActive: {
    backgroundColor: '#00854D',
    borderColor: '#00854D',
  },
  tabText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 12.5,
    color: '#475569',
  },
  tabTextActive: {
    color: '#FFFFFF',
  },
  publishedDownloadBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  publishedDownloadTitle: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 13,
    color: '#065F46',
  },
  publishedDownloadSub: {
    fontFamily: 'Outfit_400Regular',
    fontSize: 11.5,
    color: '#047857',
    marginTop: 2,
    lineHeight: 16,
  },
  publishedDownloadBtn: {
    height: 36,
    paddingHorizontal: 13,
    borderRadius: 9,
    backgroundColor: '#00854D',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  publishedDownloadBtnText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 12,
    color: '#FFFFFF',
  },
  searchBox: {
    height: 40,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontFamily: 'Outfit_400Regular',
    fontSize: 13,
    color: '#1E2433',
  },
  categoryRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  catChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
  },
  catChipActive: {
    backgroundColor: '#1E2433',
    borderColor: '#1E2433',
  },
  catChipText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 12,
    color: '#475569',
  },
  catChipTextActive: {
    color: '#FFFFFF',
  },
  loadingState: {
    paddingVertical: 32,
    alignItems: 'center',
    gap: 8,
  },
  loadingText: {
    fontFamily: 'Outfit_400Regular',
    fontSize: 13,
    color: '#5C667A',
  },
  errorState: {
    padding: 20,
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEF2F2',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  errorTitle: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 14,
    color: '#B91C1C',
  },
  errorSub: {
    fontFamily: 'Outfit_400Regular',
    fontSize: 12,
    color: '#991B1B',
    textAlign: 'center',
  },
  retryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 9,
    backgroundColor: '#B91C1C',
    marginTop: 4,
  },
  retryBtnText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 12,
    color: '#FFFFFF',
  },
  emptyCard: {
    alignItems: 'center',
    paddingVertical: 32,
    paddingHorizontal: 18,
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#CBD5E1',
    gap: 8,
  },
  emptyTitle: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 15,
    color: '#1E2433',
    textAlign: 'center',
  },
  emptySub: {
    fontFamily: 'Outfit_400Regular',
    fontSize: 13,
    color: '#5C667A',
    textAlign: 'center',
    maxWidth: 380,
    lineHeight: 19,
  },
  primaryCtaBtn: {
    height: 38,
    paddingHorizontal: 14,
    borderRadius: 9,
    backgroundColor: '#0073EA',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  primaryCtaText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 13,
    color: '#FFFFFF',
  },
  secondaryCtaBtn: {
    height: 38,
    paddingHorizontal: 14,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    backgroundColor: '#EFF6FF',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  secondaryCtaText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 13,
    color: '#0073EA',
  },
  programCard: {
    borderWidth: 1,
    borderColor: '#E6E9EF',
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    padding: 13,
    gap: 9,
  },
  programCardPublished: {
    backgroundColor: '#FAFFFC',
    borderColor: '#D1FAE5',
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  programTitle: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 14.5,
    color: '#1E2433',
  },
  programMeta: {
    fontFamily: 'Outfit_400Regular',
    fontSize: 12,
    color: '#5C667A',
    marginTop: 2,
  },
  metaPtsStrong: {
    fontFamily: 'Outfit_700Bold',
    color: '#1E2433',
  },
  addToTallyBtn: {
    height: 36,
    paddingHorizontal: 13,
    borderRadius: 9,
    backgroundColor: '#0073EA',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  addToTallyText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 12.5,
    color: '#FFFFFF',
  },
  liveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#D1FAE5',
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#00854D',
  },
  liveBadgeText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 11.5,
    color: '#065F46',
  },
  winnerLines: {
    gap: 3,
    paddingLeft: 2,
  },
  winnerLine: {
    fontFamily: 'Outfit_400Regular',
    fontSize: 12.5,
    color: '#334155',
  },
  winnerRank: {
    fontFamily: 'Outfit_700Bold',
    color: '#1E2433',
  },
  winnerPts: {
    fontFamily: 'Outfit_700Bold',
    color: '#0073EA',
  },
  moreText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 2,
  },
  inlineConfirm: {
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 9,
    padding: 10,
    gap: 8,
  },
  inlineConfirmText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 12,
    color: '#92400E',
    lineHeight: 17,
  },
  warnBtn: {
    height: 30,
    paddingHorizontal: 10,
    borderRadius: 7,
    backgroundColor: '#B45309',
    justifyContent: 'center',
  },
  warnBtnText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 12,
    color: '#FFFFFF',
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 7,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  subtleBtn: {
    height: 30,
    paddingHorizontal: 9,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  subtleBtnText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 12,
    color: '#475569',
  },
  subtleDeleteBtn: {
    height: 30,
    width: 30,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: '#FECACA',
    backgroundColor: '#FEF2F2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  inlineDeleteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  confirmDeleteBtn: {
    height: 30,
    paddingHorizontal: 10,
    borderRadius: 7,
    backgroundColor: '#B91C1C',
    justifyContent: 'center',
  },
  confirmDeleteText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 12,
    color: '#FFFFFF',
  },
  expandedTable: {
    backgroundColor: '#F8FAFC',
    borderRadius: 9,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 8,
    gap: 4,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 3,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  vtd: {
    fontFamily: 'Outfit_400Regular',
    fontSize: 12,
    color: '#1E2433',
  },
  tabularNum: {
    fontVariant: ['tabular-nums'],
  },
  sectionShellStaging: {
    backgroundColor: '#F8FAFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E0E7FF',
    padding: 14,
    gap: 14,
  },
  sectionShellPublished: {
    backgroundColor: '#F4FCF8',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#BBF7D0',
    padding: 16,
    gap: 14,
  },
  sectionBanner: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  sectionBadgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  sectionBadgeStaging: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#EEF2FF',
    borderWidth: 1,
    borderColor: '#C7D2FE',
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  sectionBadgeStagingText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 12.5,
    color: '#3730A3',
  },
  sectionBadgePublished: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#DCFCE7',
    borderWidth: 1,
    borderColor: '#86EFAC',
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  sectionBadgePublishedText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 12.5,
    color: '#065F46',
  },
  sectionCountText: {
    fontFamily: 'Outfit_600SemiBold',
    fontSize: 12.5,
    color: '#475569',
  },
  sectionSubtitle: {
    fontFamily: 'Outfit_400Regular',
    fontSize: 12.5,
    color: '#5C667A',
    marginTop: 4,
    lineHeight: 18,
  },
  publishedFilterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 10,
  },
  catChipPublishedActive: {
    backgroundColor: '#00854D',
    borderColor: '#00854D',
  },
  publishedGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  publishedGridCardDesktop: {
    width: '49%',
    minWidth: 320,
  },
  batchBar: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 10,
    gap: 8,
  },
  batchBarTop: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  batchSelectAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 4,
    paddingHorizontal: 6,
    borderRadius: 7,
  },
  batchSelectAllText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 12,
    color: '#1E2433',
  },
  batchQuickRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  rangePresetChip: {
    height: 28,
    paddingHorizontal: 9,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
  },
  rangePresetText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 11.5,
    color: '#334155',
  },
  rangeInputsWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  rangeLabel: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 11.5,
    color: '#64748B',
  },
  rangeInput: {
    width: 36,
    height: 28,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
    textAlign: 'center',
    fontFamily: 'Outfit_700Bold',
    fontSize: 12,
    color: '#1E2433',
    paddingHorizontal: 4,
  },
  rangeApplyBtn: {
    height: 28,
    paddingHorizontal: 9,
    borderRadius: 7,
    backgroundColor: '#EEF2FF',
    borderWidth: 1,
    borderColor: '#C7D2FE',
    justifyContent: 'center',
  },
  rangeApplyText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 11.5,
    color: '#3730A3',
  },
  batchActionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  batchMoveBtn: {
    minHeight: 34,
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 9,
    backgroundColor: '#0073EA',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  batchMoveBtnText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 12.5,
    color: '#FFFFFF',
  },
  programCardSelected: {
    borderColor: '#0073EA',
    backgroundColor: '#F4F9FF',
  },
  checkboxHit: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingTop: 2,
    paddingRight: 2,
  },
  waitingIndexTag: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 11,
    color: '#64748B',
  },
  stageTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  waitingStageBadge: {
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  waitingStageBadgeText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 10,
    color: '#1D4ED8',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  stageScoresStrip: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 11,
    padding: 10,
    gap: 7,
  },
  stageScoresStripPublished: {
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    borderRadius: 11,
    padding: 10,
    gap: 7,
  },
  stageScoresHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  stageScoresTitle: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 12,
    color: '#1E2433',
  },
  stageScoresTitlePublished: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 12,
    color: '#065F46',
  },
  stageScoresHint: {
    fontFamily: 'Outfit_600SemiBold',
    fontSize: 11,
    color: '#64748B',
  },
  stageScoresHintPublished: {
    fontFamily: 'Outfit_600SemiBold',
    fontSize: 11,
    color: '#047857',
  },
  stageScoresList: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  stageScoreChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  stageScoreChipPublished: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  stageScoreRank: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 11,
    color: '#0073EA',
  },
  stageScoreRankPublished: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 11,
    color: '#00854D',
  },
  stageScoreTeam: {
    fontFamily: 'Outfit_600SemiBold',
    fontSize: 12,
    color: '#1E2433',
    maxWidth: 140,
  },
  stageScorePts: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 12,
    color: '#1E2433',
  },
  stageScorePtsPublished: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 12,
    color: '#00854D',
  },
  cardTeamScoresRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  cardTeamScorePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  cardTeamScoreName: {
    fontFamily: 'Outfit_600SemiBold',
    fontSize: 11.5,
    color: '#1E2433',
    maxWidth: 130,
  },
  cardTeamScorePts: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 11.5,
    color: '#0073EA',
  },
  cardTeamScorePtsPublished: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 11.5,
    color: '#00854D',
  },
  disabledBtn: {
    opacity: 0.5,
  },
  lockedFooterBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 7,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  lockedFooterText: {
    fontFamily: 'Outfit_600SemiBold',
    fontSize: 11.5,
    color: '#065F46',
  },
  publishedSnapshotsList: {
    gap: 16,
  },
  publishedSnapshotCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#A7F3D0',
    padding: 16,
    gap: 14,
  },
  snapshotHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  snapshotHeadingRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 10,
  },
  snapshotHeadingPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#00854D',
    borderRadius: 9,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  snapshotHeadingText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 15,
    color: '#FFFFFF',
  },
  snapshotMetaText: {
    fontFamily: 'Outfit_600SemiBold',
    fontSize: 12.5,
    color: '#475569',
  },
  snapshotTimestamp: {
    fontFamily: 'Outfit_400Regular',
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 4,
  },
  snapshotScoreboardWrap: {
    gap: 8,
  },
  snapshotSubheaderRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  snapshotSubheading: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 13,
    color: '#1E2433',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  snapshotSubhint: {
    fontFamily: 'Outfit_500Medium',
    fontSize: 11.5,
    color: '#065F46',
  },
  snapshotEmptyText: {
    fontFamily: 'Outfit_400Regular',
    fontSize: 12.5,
    color: '#64748B',
  },
  snapshotTable: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    overflow: 'hidden',
  },
  snapshotTableHead: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  snapshotTh: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 11,
    color: '#64748B',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  snapshotTableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    backgroundColor: '#FFFFFF',
  },
  snapshotTableRowFirst: {
    backgroundColor: '#F0FDF9',
  },
  snapshotRankCell: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 13,
    color: '#475569',
  },
  snapshotRankFirst: {
    color: '#B45309',
  },
  snapshotTeamCell: {
    fontFamily: 'Outfit_600SemiBold',
    fontSize: 13,
    color: '#1E2433',
  },
  snapshotBatchGainCell: {
    fontFamily: 'Outfit_600SemiBold',
    fontSize: 12.5,
    color: '#00854D',
  },
  snapshotTotalCell: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 13.5,
    color: '#1E2433',
  },
  snapshotProgramsWrap: {
    gap: 10,
    paddingTop: 6,
  },
  snapshotHeaderActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  snapshotDownloadBtn: {
    height: 32,
    paddingHorizontal: 11,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#A7F3D0',
    backgroundColor: '#ECFDF5',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  snapshotDownloadBtnText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 12,
    color: '#065F46',
  },
  tallyTabBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  tallyTabBtn: {
    flex: 1,
    minWidth: 200,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 14,
    paddingVertical: 11,
    gap: 4,
  },
  tallyTabBtnWaitingActive: {
    backgroundColor: '#0073EA',
    borderColor: '#0073EA',
  },
  tallyTabBtnMarksActive: {
    backgroundColor: '#3730A3',
    borderColor: '#3730A3',
  },
  tallyTabBtnPublishedActive: {
    backgroundColor: '#00854D',
    borderColor: '#00854D',
  },
  tallyTabTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  tallyTabTitle: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 14,
    color: '#1E2433',
    flex: 1,
  },
  tallyTabTitleActive: {
    color: '#FFFFFF',
  },
  tallyTabCountBadge: {
    minWidth: 24,
    height: 22,
    paddingHorizontal: 7,
    borderRadius: 11,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tallyTabCountBadgeActive: {
    backgroundColor: 'rgba(255,255,255,0.22)',
  },
  tallyTabCountText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 12,
    color: '#334155',
  },
  tallyTabCountTextActive: {
    color: '#FFFFFF',
  },
  tallyTabSub: {
    fontFamily: 'Outfit_400Regular',
    fontSize: 11.5,
    color: '#64748B',
  },
  tallyTabSubActive: {
    color: 'rgba(255,255,255,0.88)',
  },
  batchSelectorBox: {
    gap: 8,
    padding: 12,
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  batchSelectorLabel: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 11.5,
    color: '#475569',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  batchChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  batchSelectorChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
  },
  batchSelectorChipActive: {
    backgroundColor: '#00854D',
    borderColor: '#00854D',
  },
  batchSelectorChipTitle: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 12.5,
    color: '#1E2433',
  },
  batchSelectorChipTitleActive: {
    color: '#FFFFFF',
  },
  batchSelectorChipSub: {
    fontFamily: 'Outfit_600SemiBold',
    fontSize: 11,
    color: '#64748B',
  },
  batchSelectorChipSubActive: {
    color: '#D1FAE5',
  },
  exportPanel: {
    gap: 10,
    padding: 12,
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  exportPanelTop: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  exportPanelTitle: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 13,
    color: '#1E2433',
  },
  exportPanelSub: {
    fontFamily: 'Outfit_400Regular',
    fontSize: 12,
    color: '#5C667A',
    marginTop: 2,
  },
  exportActionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 7,
  },
  customizeExportBtn: {
    height: 34,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  customizeExportBtnActive: {
    borderColor: '#0073EA',
    backgroundColor: '#EFF6FF',
  },
  customizeExportBtnText: {
    fontFamily: 'Outfit_600SemiBold',
    fontSize: 12,
    color: '#334155',
  },
  customizeExportBtnTextActive: {
    color: '#0073EA',
  },
  exportFormatBtnPdf: {
    height: 34,
    paddingHorizontal: 12,
    borderRadius: 8,
    backgroundColor: '#00854D',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  exportFormatBtnPrimaryText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 12,
    color: '#FFFFFF',
  },
  exportFormatBtnCsv: {
    height: 34,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#A7F3D0',
    backgroundColor: '#ECFDF5',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  exportFormatBtnSecondaryText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 12,
    color: '#065F46',
  },
  exportFormatBtnExcel: {
    height: 34,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    backgroundColor: '#EFF6FF',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  exportFormatBtnExcelText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 12,
    color: '#1E40AF',
  },
  exportPickerBox: {
    gap: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  exportPickerPresetsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  exportPickerHint: {
    fontFamily: 'Outfit_600SemiBold',
    fontSize: 12,
    color: '#475569',
  },
  exportPresetChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  exportPresetChipActive: {
    borderColor: '#00854D',
    backgroundColor: '#ECFDF5',
  },
  exportPresetTextActive: {
    color: '#065F46',
  },
  exportPickerGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  exportPickerItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
    minWidth: 210,
    flexGrow: 1,
  },
  exportPickerItemChecked: {
    borderColor: '#86EFAC',
    backgroundColor: '#F0FDF4',
  },
  exportPickerItemTitle: {
    fontFamily: 'Outfit_600SemiBold',
    fontSize: 12,
    color: '#1E2433',
    flex: 1,
  },
  exportPickerBatchTag: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 5,
    backgroundColor: '#F1F5F9',
  },
  exportPickerBatchTagText: {
    fontFamily: 'Outfit_600SemiBold',
    fontSize: 10.5,
    color: '#475569',
  },
  publishedListShell: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 16,
    gap: 12,
  },
  publishedListHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  publishedBatchGroup: {
    gap: 10,
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  publishedBatchGroupHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  batchGroupPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 7,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  batchGroupPillText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 12.5,
    color: '#065F46',
  },
  viewBatchScoreboardBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
  },
  viewBatchScoreboardText: {
    fontFamily: 'Outfit_600SemiBold',
    fontSize: 11.5,
    color: '#334155',
  },
  unpublishTriggerBtn: {
    height: 30,
    paddingHorizontal: 9,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: '#FCD34D',
    backgroundColor: '#FFFBEB',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  unpublishTriggerText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 11.5,
    color: '#B45309',
  },
  unpublishConfirmBox: {
    marginTop: 4,
    padding: 10,
    borderRadius: 9,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    gap: 8,
  },
  unpublishConfirmTitle: {
    fontFamily: 'Outfit_600SemiBold',
    fontSize: 12,
    color: '#92400E',
  },
  unpublishConfirmActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  unpublishDestPrimaryBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 7,
    backgroundColor: '#D97706',
  },
  unpublishDestPrimaryText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 11.5,
    color: '#FFFFFF',
  },
  unpublishDestSecondaryBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: '#F59E0B',
    backgroundColor: '#FFFFFF',
  },
  unpublishDestSecondaryText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 11.5,
    color: '#B45309',
  },
});
