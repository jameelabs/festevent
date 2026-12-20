import React, { useMemo, useState } from 'react';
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
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  Download,
  Edit3,
  FolderOpen,
  Globe,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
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
  buildPublishedTalliedResultsCsv,
  buildReconciliationCsv,
  computeActiveTally,
  computeProgramTeamScoreSummary,
  computeProjectedTeamStandings,
  computePublishedTeamStandings,
  computeStageTeamTotals,
  filterStagedPrograms,
  getOrderedTalliedAndPublishedPrograms,
  isPlaceholderTeamName,
  isPublishedStage,
  isWaitingStage,
  mergeDbTallyTeamStandings,
  resolveStagedProgramsTeamNames,
  selectProgramRangeIds,
  type DbTallyTeamStandingRow,
  type MilestoneExportFormat,
  type MilestoneReport,
  type ParticipantDirectoryEntry,
  type PublicBaselineTeam,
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
import { ActiveTallyPanel } from '@/components/leaderboard/ActiveTallyPanel';

type MobilePane = 'saved' | 'tally';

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
  const [mobilePane, setMobilePane] = useState<MobilePane>('saved');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [publishedSearch, setPublishedSearch] = useState('');
  const [publishedCategory, setPublishedCategory] = useState('ALL');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [pendingUnpublishId, setPendingUnpublishId] = useState<string | null>(null);
  const [selectedWaitingIds, setSelectedWaitingIds] = useState<string[]>([]);
  const [rangeStart, setRangeStart] = useState('1');
  const [rangeEnd, setRangeEnd] = useState('5');
  const [isStageMutating, setIsStageMutating] = useState(false);

  const [modalVisible, setModalVisible] = useState(false);
  const [modalTab, setModalTab] = useState<PreSaveModalTab>('single');
  const [editingProgram, setEditingProgram] = useState<StagedProgramResult | null>(null);
  const [savingModal, setSavingModal] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [feedbackBanner, setFeedbackBanner] = useState<{
    tone: 'success' | 'error';
    message: string;
    undoProgramId?: string;
    undoAction?: 'return_to_waiting' | 'move_to_tally';
  } | null>(null);

  const queryKey = ['staged-program-results', tenant_id, festivalId];
  const liveStandingsQueryKey = ['tally-live-team-standings', tenant_id, festivalId];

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

  // Live database-derived (SQL SUM of published + tally_staging) team standings
  const liveTeamStandingsQuery = useQuery({
    queryKey: liveStandingsQueryKey,
    enabled: Boolean(tenant_id && festivalId),
    queryFn: async (): Promise<DbTallyTeamStandingRow[] | null> => {
      const res = await resultTallyService.getLiveTeamStandings(festivalId);
      return res?.team_standings ?? null;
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

  const activeTally = useMemo(
    () => computeActiveTally(allPrograms, orgsQuery.data ?? []),
    [allPrograms, orgsQuery.data],
  );

  const localProjectedScoreboard = useMemo(
    () => computeProjectedTeamStandings(baselineTeams, allPrograms, orgsQuery.data ?? []),
    [baselineTeams, allPrograms, orgsQuery.data],
  );

  // Use authoritative DB SQL SUM standings when settled; fall back to instant optimistic local
  // calculation while a stage transition is in flight so UI remains 100% reactive with zero drift.
  const projectedScoreboard = useMemo(() => {
    if (isStageMutating) {
      return localProjectedScoreboard;
    }
    return mergeDbTallyTeamStandings(liveTeamStandingsQuery.data, localProjectedScoreboard);
  }, [isStageMutating, liveTeamStandingsQuery.data, localProjectedScoreboard]);

  const publishedTeamStandings = useMemo(
    () => computePublishedTeamStandings(baselineTeams, publishedProgramsAll, orgsQuery.data ?? []),
    [baselineTeams, publishedProgramsAll, orgsQuery.data],
  );

  const waitingTeamTotals = useMemo(
    () => computeStageTeamTotals(allPrograms, 'waiting_list', orgsQuery.data ?? []),
    [allPrograms, orgsQuery.data],
  );

  const publishedTeamTotals = useMemo(
    () => computeStageTeamTotals(allPrograms, 'published', orgsQuery.data ?? []),
    [allPrograms, orgsQuery.data],
  );

  const existingItemNames = useMemo(
    () => new Set(allPrograms.map((p) => p.item_name.trim().toLowerCase())),
    [allPrograms],
  );

  const activeStep: 1 | 2 | 3 =
    activePrograms.length > 0 ? 3 : waitingProgramsAll.length > 0 ? 1 : 2;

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
    setSavingModal(true);
    try {
      await resultTallyService.updateProgramResult(id, draft);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey }),
        queryClient.invalidateQueries({ queryKey: liveStandingsQueryKey }),
      ]);
      setFeedbackBanner({
        tone: 'success',
        message: `Updated "${draft.item_name}" and refreshed team points.`,
      });
    } finally {
      setSavingModal(false);
    }
  };

  const handleMoveProgramsToStaging = async (programsToMove: StagedProgramResult[]) => {
    if (!festivalId || programsToMove.length === 0) return;
    const previous = queryClient.getQueryData<StagedProgramResult[]>(queryKey);
    const maxOrder = activePrograms.reduce((max, p) => Math.max(max, p.tally_order || 0), 0);
    const idsToMove = programsToMove.map((p) => p.id);
    const idSet = new Set(idsToMove);
    const nowIso = new Date().toISOString();

    let cursor = maxOrder;
    // Optimistically move to tally_staging so Top Team Marks Widget updates immediately without reload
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
        setIsStageMutating(false);
      } else {
        await queryClient.invalidateQueries({ queryKey: liveStandingsQueryKey });
      }
      await queryClient.invalidateQueries({ queryKey });
      const totalPts = Math.round(programsToMove.reduce((s, p) => s + p.total_points, 0) * 100) / 100;
      const single = programsToMove.length === 1 ? programsToMove[0] : null;
      setFeedbackBanner({
        tone: 'success',
        message: single
          ? `Moved "${single.item_name}" (+${single.total_points} pts) into Tally Staging. Team standings updated.`
          : `Moved ${programsToMove.length} selected programs (+${totalPts} pts) into Tally Staging. Team standings updated.`,
        undoProgramId: single?.id,
        undoAction: single ? 'return_to_waiting' : undefined,
      });
    } catch (err: any) {
      if (previous) queryClient.setQueryData(queryKey, previous);
      setFeedbackBanner({
        tone: 'error',
        message: err?.message || 'Could not move selected programs to Tally Staging.',
      });
    } finally {
      setIsStageMutating(false);
      setBusyId(null);
    }
  };

  const handleAddToTally = async (program: StagedProgramResult) => {
    await handleMoveProgramsToStaging([program]);
  };

  const handleReturnToWaiting = async (program: StagedProgramResult) => {
    if (!festivalId) return;
    const previous = queryClient.getQueryData<StagedProgramResult[]>(queryKey);
    // Optimistically deduct program points immediately from Top Team Marks Widget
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
        setIsStageMutating(false);
      } else {
        await queryClient.invalidateQueries({ queryKey: liveStandingsQueryKey });
      }
      await queryClient.invalidateQueries({ queryKey });
      setFeedbackBanner({
        tone: 'success',
        message: `Moved "${program.item_name}" back to Waiting List (−${program.total_points} pts deducted from live tally).`,
        undoProgramId: program.id,
        undoAction: 'move_to_tally',
      });
    } catch (err: any) {
      if (previous) queryClient.setQueryData(queryKey, previous);
      setFeedbackBanner({
        tone: 'error',
        message: err?.message || 'Could not move program back to Waiting List.',
      });
    } finally {
      setIsStageMutating(false);
      setBusyId(null);
    }
  };

  const handleReturnAllToWaiting = async () => {
    if (!festivalId || activePrograms.length === 0) return;
    const previous = queryClient.getQueryData<StagedProgramResult[]>(queryKey);
    const activeIdsList = activePrograms.map((p) => p.id);
    const activeIds = new Set(activeIdsList);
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
        setIsStageMutating(false);
      } else {
        await queryClient.invalidateQueries({ queryKey: liveStandingsQueryKey });
      }
      await queryClient.invalidateQueries({ queryKey });
      setFeedbackBanner({
        tone: 'success',
        message: `Moved all ${activePrograms.length} staged programs back to Waiting List.`,
      });
    } catch (err: any) {
      if (previous) queryClient.setQueryData(queryKey, previous);
      setFeedbackBanner({
        tone: 'error',
        message: err?.message || 'Could not move programs back.',
      });
    } finally {
      setIsStageMutating(false);
      setBusyId(null);
    }
  };

  const handlePublishPrograms = async (programs: StagedProgramResult[]) => {
    if (!festivalId || programs.length === 0) return;
    const previous = queryClient.getQueryData<StagedProgramResult[]>(queryKey);
    const previousLiveStandings = queryClient.getQueryData<DbTallyTeamStandingRow[]>(
      liveStandingsQueryKey,
    );
    const ids = programs.map((p) => p.id);
    const idSet = new Set(ids);
    const nowIso = new Date().toISOString();

    const deltaByOrgId = new Map<string, number>();
    const deltaByOrgName = new Map<string, number>();
    for (const prog of programs) {
      for (const entry of prog.entries_json ?? []) {
        const pts = Number(entry.points) || 0;
        if (pts <= 0) continue;
        if (entry.organisation_id) {
          deltaByOrgId.set(
            entry.organisation_id,
            (deltaByOrgId.get(entry.organisation_id) ?? 0) + pts,
          );
        }
        const nameKey = String(entry.organisation_name ?? '').trim().toLowerCase();
        if (nameKey) {
          deltaByOrgName.set(nameKey, (deltaByOrgName.get(nameKey) ?? 0) + pts);
        }
      }
    }

    setPublishing(true);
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
    if (Array.isArray(previousLiveStandings) && previousLiveStandings.length > 0) {
      queryClient.setQueryData<DbTallyTeamStandingRow[]>(liveStandingsQueryKey, (old) =>
        (old ?? []).map((row) => {
          const delta =
            (row.organisation_id ? deltaByOrgId.get(row.organisation_id) : undefined) ??
            deltaByOrgName.get(row.organisation_name.trim().toLowerCase()) ??
            0;
          if (delta <= 0) return row;
          const nextPublished = Math.round((row.published_points + delta) * 100) / 100;
          const nextStaging = Math.max(0, Math.round((row.staging_points - delta) * 100) / 100);
          return {
            ...row,
            published_points: nextPublished,
            staging_points: nextStaging,
            total_points: Math.round((nextPublished + nextStaging) * 100) / 100,
          };
        }),
      );
    }
    try {
      const res = await resultTallyService.publishPrograms(festivalId, ids);
      if (Array.isArray(res.team_standings)) {
        queryClient.setQueryData<DbTallyTeamStandingRow[]>(
          liveStandingsQueryKey,
          res.team_standings,
        );
      }
      await invalidateAllResultCaches();
      const label =
        programs.length === 1
          ? `"${programs[0].item_name}"`
          : `${res.published_count} programs`;
      const extraNote =
        res.manual_only_count > 0 && res.published_results_count === 0
          ? ' (Marked published in Tally history; enter results in Programs to also display individual certificates.)'
          : ' Public Leaderboard and Public Results are now updated live.';
      setFeedbackBanner({
        tone: 'success',
        message: `Published ${label} to the public!${extraNote}`,
      });
    } catch (err: any) {
      if (previous) queryClient.setQueryData(queryKey, previous);
      if (previousLiveStandings) {
        queryClient.setQueryData(liveStandingsQueryKey, previousLiveStandings);
      }
      setFeedbackBanner({
        tone: 'error',
        message: err?.message || 'Could not publish results. Please try again.',
      });
    } finally {
      setIsStageMutating(false);
      setPublishing(false);
    }
  };

  const handleUnpublishProgram = async (program: StagedProgramResult) => {
    if (!festivalId) return;
    setBusyId(program.id);
    setIsStageMutating(true);
    try {
      const res = await resultTallyService.unpublishProgram(festivalId, program.id);
      if (Array.isArray(res.team_standings)) {
        queryClient.setQueryData<DbTallyTeamStandingRow[]>(
          liveStandingsQueryKey,
          res.team_standings,
        );
      }
      setPendingUnpublishId(null);
      await invalidateAllResultCaches();
      setFeedbackBanner({
        tone: 'success',
        message: `Moved "${program.item_name}" back to Tally Staging. It is now hidden from the public leaderboard.`,
      });
    } catch (err: any) {
      setFeedbackBanner({
        tone: 'error',
        message: err?.message || 'Could not move program back to tally.',
      });
    } finally {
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
      festivalName: activeFestival?.name || 'Festival Results',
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

  const handleDownloadMilestoneCsv = (
    report: MilestoneReport,
    format: MilestoneExportFormat,
  ) => {
    if (report.included_count === 0) return;
    const csv = buildMilestoneCsv(
      report,
      format,
      activeFestival?.name || 'Festival Results',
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
      activeFestival?.name || 'Festival Leaderboard',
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
          <Text style={styles.leftTitle}>Waiting List ({waitingProgramsAll.length})</Text>
          <Text style={styles.leftSubtitle}>
            Saved &amp; uploaded results waiting to be added into the Active Tally.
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
                accessibilityLabel={`Move ${selectedWaitingPrograms.length} selected programs to Tally Staging`}
                disabled={busyId !== null || publishing}
                onPress={() => void handleMoveProgramsToStaging(selectedWaitingPrograms)}
                style={styles.batchMoveBtn}
                testID="move-selected-to-staging-btn"
              >
                {busyId === '__batch_move__' ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <>
                    <ArrowRight size={14} color="#FFFFFF" />
                    <Text style={styles.batchMoveBtnText}>
                      Stage Selected ({selectedWaitingPrograms.length})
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
            const isBusy = busyId === program.id || busyId === '__batch_move__' || publishing;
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
                    accessibilityLabel={`Stage ${program.item_name} to Tally Staging`}
                    disabled={isBusy}
                    onPress={() => void handleAddToTally(program)}
                    style={styles.addToTallyBtn}
                    testID={`add-to-tally-${program.id}`}
                  >
                    {isBusy ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <>
                        <Text style={styles.addToTallyText}>Stage</Text>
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

  const renderPublishedArea = () => (
    <View style={styles.sectionShellPublished} testID="published-area-section">
      <View style={styles.sectionBanner}>
        <View style={{ flex: 1, minWidth: 220 }}>
          <View style={styles.sectionBadgeRow}>
            <View style={styles.sectionBadgePublished}>
              <Globe size={12} color="#065F46" />
              <Text style={styles.sectionBadgePublishedText}>Published Area</Text>
            </View>
            <Text style={styles.sectionCountText}>
              {publishedProgramsAll.length}{' '}
              {publishedProgramsAll.length === 1 ? 'program' : 'programs'} live on public leaderboard
            </Text>
          </View>
          <Text style={styles.sectionSubtitle}>
            Completed tallies synced to the database and visible to the public. Included first in milestone printouts.
          </Text>
        </View>

        {(publishedProgramsAll.length > 0 || baselineTeams.length > 0) && (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Download Published Tallied Results"
            onPress={handleDownloadPublishedResults}
            style={styles.publishedDownloadBtn}
            testID="download-published-results-btn"
          >
            <Download size={14} color="#FFFFFF" />
            <Text style={styles.publishedDownloadBtnText}>Download Published Results</Text>
          </TouchableOpacity>
        )}
      </View>

      {publishedProgramsAll.length > 0 && (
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
      )}

      {publishedProgramsAll.length > 0 && publishedTeamTotals.length > 0 && (
        <View style={styles.stageScoresStripPublished} testID="published-stage-team-scores">
          <View style={styles.stageScoresHead}>
            <Text style={styles.stageScoresTitlePublished}>Published Stage Team Scores</Text>
            <Text style={styles.stageScoresHintPublished}>Highest → Lowest</Text>
          </View>
          <View style={styles.stageScoresList}>
            {publishedTeamTotals.map((t) => (
              <View key={t.organisation_name} style={styles.stageScoreChipPublished}>
                <Text style={styles.stageScoreRankPublished}>#{t.rank}</Text>
                <Text style={styles.stageScoreTeam} numberOfLines={1}>
                  {t.organisation_name}
                </Text>
                <Text style={[styles.stageScorePtsPublished, styles.tabularNum]}>
                  {t.points} pts
                </Text>
              </View>
            ))}
          </View>
        </View>
      )}

      {publishedProgramsAll.length === 0 ? (
        <View style={styles.emptyCard}>
          <Globe size={24} color="#00854D" />
          <Text style={styles.emptyTitle}>No programs published yet</Text>
          <Text style={styles.emptySub}>
            Stage programs from the Waiting List into Tally Staging above, verify team totals, and click &ldquo;Publish Scoreboard&rdquo; to display them here.
          </Text>
        </View>
      ) : filteredPublishedPrograms.length === 0 ? (
        <View style={styles.emptyCard}>
          <Globe size={22} color="#64748B" />
          <Text style={styles.emptyTitle}>No published programs match your filter</Text>
          <Text style={styles.emptySub}>
            Clear your search or choose All Categories to view all published programs.
          </Text>
        </View>
      ) : (
        <View style={styles.publishedGrid}>
          {filteredPublishedPrograms.map((program) => {
            const publishOrder = publishedProgramsAll.findIndex((p) => p.id === program.id) + 1;
            const isExpanded = expandedId === program.id;
            const isConfirmingUnpublish = pendingUnpublishId === program.id;
            const isBusy = busyId === program.id || publishing;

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
                      #{publishOrder} · {program.item_code ? `${program.item_code} · ` : ''}
                      {program.item_name}
                    </Text>
                    <Text style={styles.programMeta}>
                      {program.category_name} · {program.winner_count}{' '}
                      {program.winner_count === 1 ? 'winner' : 'winners'} ·{' '}
                      <Text style={styles.metaPtsStrong}>{program.total_points} pts</Text>
                    </Text>
                  </View>

                  <View style={styles.liveBadge}>
                    <View style={styles.liveDot} />
                    <Text style={styles.liveBadgeText}>Live</Text>
                  </View>
                </View>

                {(() => {
                  const teamScores = computeProgramTeamScoreSummary(program, orgsQuery.data ?? []);
                  if (teamScores.length === 0) return null;
                  return (
                    <View style={styles.cardTeamScoresRow} testID={`published-team-scores-${program.id}`}>
                      {teamScores.map((ts) => (
                        <View key={ts.organisation_name} style={styles.cardTeamScorePill}>
                          <Text style={styles.cardTeamScoreName} numberOfLines={1}>
                            {ts.organisation_name}
                          </Text>
                          <Text style={[styles.cardTeamScorePtsPublished, styles.tabularNum]}>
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

                {isConfirmingUnpublish && (
                  <View style={styles.inlineConfirm}>
                    <Text style={styles.inlineConfirmText}>
                      Hide &ldquo;{program.item_name}&rdquo; from the Public Leaderboard and move it back to private Tally?
                    </Text>
                    <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                      <TouchableOpacity
                        accessibilityRole="button"
                        onPress={() => setPendingUnpublishId(null)}
                        style={styles.subtleBtn}
                      >
                        <Text style={styles.subtleBtnText}>Cancel</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        accessibilityRole="button"
                        onPress={() => void handleUnpublishProgram(program)}
                        style={styles.warnBtn}
                      >
                        <Text style={styles.warnBtnText}>Move Back to Tally</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                )}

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

                  {!isConfirmingUnpublish && (
                    <TouchableOpacity
                      accessibilityRole="button"
                      accessibilityLabel={`Move ${program.item_name} back to Tally`}
                      disabled={isBusy}
                      onPress={() => setPendingUnpublishId(program.id)}
                      style={styles.subtleBtn}
                    >
                      <RotateCcw size={13} color="#475569" />
                      <Text style={styles.subtleBtnText}>Move Back to Tally</Text>
                    </TouchableOpacity>
                  )}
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

  return (
    <View style={styles.page}>
      {/* Clear 3-Step Coordinator Guide */}
      <View style={styles.stepsCard} testID="tally-steps-guide">
        <View style={styles.stepItem}>
          <View style={[styles.stepNum, activeStep === 1 && styles.stepNumActive]}>
            <Text style={[styles.stepNumText, activeStep === 1 && styles.stepNumTextActive]}>1</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.stepTitle}>Pick from Waiting List</Text>
            <Text style={styles.stepDesc}>
              {waitingProgramsAll.length} waiting from Programs
            </Text>
          </View>
        </View>

        {width >= 760 && <View style={styles.stepDivider} />}

        <View style={styles.stepItem}>
          <View style={[styles.stepNum, activePrograms.length > 0 && styles.stepNumDone]}>
            <Text style={[styles.stepNumText, activePrograms.length > 0 && styles.stepNumTextActive]}>
              2
            </Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.stepTitle}>Check Live Team Points</Text>
            <Text style={styles.stepDesc}>
              {activePrograms.length > 0
                ? `+${projectedScoreboard.total_added_points} pts across ${projectedScoreboard.teams_gaining_points} teams`
                : 'Updates live & supports rollback'}
            </Text>
          </View>
        </View>

        {width >= 760 && <View style={styles.stepDivider} />}

        <View style={styles.stepItem}>
          <View style={[styles.stepNum, activeStep === 3 && styles.stepNumGreen]}>
            <Text style={[styles.stepNumText, activeStep === 3 && styles.stepNumTextActive]}>3</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.stepTitle}>Publish to Published Area</Text>
            <Text style={styles.stepDesc}>
              {publishedProgramsAll.length} already live on leaderboard
            </Text>
          </View>
        </View>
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
              onPress={() => void handleUndoBanner()}
              style={styles.undoBtn}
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

      {/* AREA 1: Staging & Publishing Area (Waiting List + Active Tally & Publishing Controls) */}
      <View style={styles.sectionShellStaging} testID="staging-publishing-area">
        <View style={styles.sectionBanner}>
          <View style={{ flex: 1, minWidth: 220 }}>
            <View style={styles.sectionBadgeRow}>
              <View style={styles.sectionBadgeStaging}>
                <Trophy size={12} color="#3730A3" />
                <Text style={styles.sectionBadgeStagingText}>Staging &amp; Publishing Area</Text>
              </View>
              <Text style={styles.sectionCountText}>
                {waitingProgramsAll.length} waiting · {activePrograms.length} in active tally
              </Text>
            </View>
            <Text style={styles.sectionSubtitle}>
              Move programs between the Waiting List and Active Tally to verify live team totals before publishing.
            </Text>
          </View>
        </View>

        {/* Mobile / Narrow Pane Switcher inside Staging Area */}
        {!isSplitDesktop && (
          <View style={styles.mobileSwitchRow}>
            <TouchableOpacity
              accessibilityRole="tab"
              accessibilityState={{ selected: mobilePane === 'saved' }}
              onPress={() => setMobilePane('saved')}
              style={[styles.mobileSwitchBtn, mobilePane === 'saved' && styles.mobileSwitchBtnActive]}
            >
              <FolderOpen size={15} color={mobilePane === 'saved' ? '#FFFFFF' : '#475569'} />
              <Text
                style={[
                  styles.mobileSwitchText,
                  mobilePane === 'saved' && styles.mobileSwitchTextActive,
                ]}
              >
                Waiting List ({waitingProgramsAll.length})
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              accessibilityRole="tab"
              accessibilityState={{ selected: mobilePane === 'tally' }}
              onPress={() => setMobilePane('tally')}
              style={[
                styles.mobileSwitchBtn,
                mobilePane === 'tally' && styles.mobileSwitchBtnActiveGreen,
              ]}
            >
              <Trophy size={15} color={mobilePane === 'tally' ? '#FFFFFF' : '#475569'} />
              <Text
                style={[
                  styles.mobileSwitchText,
                  mobilePane === 'tally' && styles.mobileSwitchTextActive,
                ]}
              >
                Active Tally ({activePrograms.length})
              </Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Asymmetric Split Workspace (~42% Waiting List / ~58% Active Tally & Publishing) */}
        {isSplitDesktop ? (
          <View style={styles.splitWorkspace}>
            <View style={styles.leftPane}>{renderWaitingPane()}</View>
            <View style={styles.rightPane}>
              <ActiveTallyPanel
                activePrograms={activePrograms}
                allPrograms={allPrograms}
                festivalTeams={orgsQuery.data ?? []}
                tally={activeTally}
                projected={projectedScoreboard}
                baselineTeams={baselineTeams}
                publishedCount={publishedProgramsAll.length}
                busyId={busyId}
                publishing={publishing}
                onReturnToWaiting={(p) => void handleReturnToWaiting(p)}
                onPublishPrograms={(list) => void handlePublishPrograms(list)}
                onEditProgram={(p) => openModal('single', p)}
                onExportCsv={handleExportTallyCsv}
                onDownloadPublished={handleDownloadPublishedResults}
                onPrintMilestone={handlePrintMilestone}
                onDownloadMilestoneCsv={handleDownloadMilestoneCsv}
                onReturnAllToWaiting={() => void handleReturnAllToWaiting()}
              />
            </View>
          </View>
        ) : mobilePane === 'saved' ? (
          renderWaitingPane()
        ) : (
          <ActiveTallyPanel
            activePrograms={activePrograms}
            allPrograms={allPrograms}
            festivalTeams={orgsQuery.data ?? []}
            tally={activeTally}
            projected={projectedScoreboard}
            baselineTeams={baselineTeams}
            publishedCount={publishedProgramsAll.length}
            busyId={busyId}
            publishing={publishing}
            onReturnToWaiting={(p) => void handleReturnToWaiting(p)}
            onPublishPrograms={(list) => void handlePublishPrograms(list)}
            onEditProgram={(p) => openModal('single', p)}
            onExportCsv={handleExportTallyCsv}
            onDownloadPublished={handleDownloadPublishedResults}
            onPrintMilestone={handlePrintMilestone}
            onDownloadMilestoneCsv={handleDownloadMilestoneCsv}
            onReturnAllToWaiting={() => void handleReturnAllToWaiting()}
          />
        )}
      </View>

      {/* AREA 2: Published Area (All Published Programs / Tallies) */}
      {renderPublishedArea()}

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
});
