import { coreColor } from '@/constants/coreTheme';
import { Modal } from '@/components/ui/CoreModal';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, Text, TextInput, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Check, ChevronDown, Download, FileText, GitCompare, Plus, RefreshCw, Search, SlidersHorizontal, Trash2, UsersRound, X } from 'lucide-react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SsfCard } from '../../../components/ui/SsfCard';
import { getPortalCardAccent, getPortalCardColumns, getPortalCardWidth, PORTAL_CARD_GAP } from '../../../components/admin/portalCardLayout';
import { SsfButton } from '../../../components/ui/SsfButton';
import { SsfSelectMenu } from '@/components/ui/SsfSelectMenu';
import { GroupRosterEditor } from '../../../components/participants/GroupRosterEditor';
import { GroupEntryDeleteDialog } from '../../../components/participants/GroupEntryDeleteDialog';
import { TeamProgramProgressModal } from '../../../components/participants/TeamProgramProgressModal';
import { ProgramParticipantComparisonModal } from '../../../components/programs/ProgramParticipantComparisonModal';
import { PaperResultEntryModal } from '../../../components/programs/PaperResultEntryModal';
import { ProgramLimitsEditorModal } from '../../../components/programs/ProgramLimitsEditorModal';
import { WorkOsBoardHeader, WorkOsStatusCell } from '@/components/ui/WorkOsBoard';
import { useFestival } from '../../../core/hooks/useFestival';
import { countZeroLimitItems, formatItemLimitSummary, hasZeroTeamLimit } from '../../../core/utils/itemLimitUtils';
import { useFestivalCategories } from '../../../core/hooks/useFestivalCategories';
import { useParticipants } from '../../../core/hooks/useParticipants';
import { useCodeLetterUpdates } from '../../../core/hooks/useCodeLetterUpdates';
import { adminTeamProgramProgressQueryKey, useAdminTeamProgramProgress } from '../../../core/hooks/useAdminTeamProgramProgress';
import { useAuthStore } from '../../../core/store/authStore';
import { apiClient } from '../../../core/config/apiClient';
import { formatGeneralEntryError, GeneralTeamEntry, generalEntryService, getGeneralTeamSelectionError } from '../../../services/generalEntryService';
import { invalidateGeneralMembership } from '../../../core/utils/invalidateGeneralMembership';
import { invalidateCodeLetters } from '../../../core/utils/invalidateCodeLetters';
import { matchesCompetitionCategory } from '../../../core/utils/groupParticipation';
import { programReadService, programCacheOptions, programDetailCacheOptions, type ProgramItem, type ProgramCard } from '../../../services/programReadService';
import { isLegacyGeneralCategoryCode } from '../../../core/utils/generalCategory';
import { computeAdminTeamProgressSummary, gendersMatch, programCategoryMatchesFilter } from '../../../core/utils/dataVisibility';
import { invalidateFestivalCaches } from '../../../core/utils/invalidateFestivalCaches';
import { teamSubstitutionService } from '../../../services/teamSubstitutionService';
import { exportSubstitutionRequestsPdf } from '../../../services/teamSubstitutionPdfService';


function normalizedCategory(code: string) {
  const normalized = code.trim().toUpperCase();
  return isLegacyGeneralCategoryCode(normalized) ? 'GENERAL' : normalized;
}


const PROGRAM_TYPE_FILTER_OPTIONS = [
  { label: 'All types', value: 'all' },
  { label: 'Individual', value: 'individual' },
  { label: 'Group', value: 'group' },
];

const PROGRAM_STAGE_FILTER_OPTIONS = [
  { label: 'All stages', value: 'all' },
  { label: 'Stage', value: 'stage' },
  { label: 'Off-stage', value: 'offstage' },
];

const PROGRAM_STATUS_FILTER_OPTIONS = [
  { label: 'All statuses', value: 'all' },
  { label: 'Result Uploaded', value: 'result_uploaded' },
  { label: 'Result Pending', value: 'result_pending' },
  { label: 'Participants Assigned', value: 'participants_assigned' },
  { label: 'No Participants Assigned', value: 'no_participants_assigned' },
  { label: 'Registration Open', value: 'registration_open' },
  { label: 'Registration Closed', value: 'registration_closed' },
];

export default function ProgramsScreen() {
  const router = useRouter();
  const { edit } = useLocalSearchParams<{ edit?: string }>();
  const openedEditRef = useRef<string | null>(null);
  const { width, height } = useWindowDimensions();
  const queryClient = useQueryClient();
  const { role, is_superadmin, tenant_id, user } = useAuthStore();
  const { useActiveFestival, useApplyItemChanges, useItems, useBulkUpdateItemLimits } = useFestival();
  const { data: festival, isLoading: festivalLoading } = useActiveFestival();
  const { data: allFestivalItems = [] } = useItems(festival?.id);
  const { data: festivalCategories = [] } = useFestivalCategories(festival?.id);
  const visibilityTenantId = tenant_id ?? festival?.tenant_id ?? null;
  const applyItemChanges = useApplyItemChanges(festival?.id);
  const bulkUpdateItemLimits = useBulkUpdateItemLimits(festival?.id);
  const { registerParticipant, deleteRegistration } = useParticipants(undefined, { loadList: false, loadRegistrations: false });
  const [section, setSection] = useState<'all' | 'individual' | 'group'>(typeof edit === 'string' ? 'group' : 'all');
  const [cardsWidth, setCardsWidth] = useState(0);
  const [editingEntry, setEditingEntry] = useState<GeneralTeamEntry | null>(null);
  const [deletingEntry, setDeletingEntry] = useState<GeneralTeamEntry | null>(null);
  const [activeCard, setActiveCard] = useState<ProgramCard | null>(null);
  const [cardModalMode, setCardModalMode] = useState<'details' | 'assign'>('assign');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const [programSearch, setProgramSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);
  const [participantCategoryFilter, setParticipantCategoryFilter] = useState('All categories');
  const [showAllCategoriesInModal, setShowAllCategoriesInModal] = useState(false);
  const [typeFilter, setTypeFilter] = useState('all');
  const [stageFilter, setStageFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('All categories');
  const [itemToDeactivate, setItemToDeactivate] = useState<ProgramItem | null>(null);
  const [paperResultTarget, setPaperResultTarget] = useState<{ item: ProgramItem; category: string } | null>(null);
  const [limitsEditorItem, setLimitsEditorItem] = useState<ProgramItem | null>(null);
  const [bulkLimitMode, setBulkLimitMode] = useState<'limited' | 'unlimited'>('limited');
  const [bulkLimitValue, setBulkLimitValue] = useState('2');
  const [bulkLimitFeedback, setBulkLimitFeedback] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const [showTeamProgress, setShowTeamProgress] = useState(false);
  const [showParticipantComparison, setShowParticipantComparison] = useState(false);
  const [deactivating, setDeactivating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmDeselect, setConfirmDeselect] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [showSubstitutionQueue, setShowSubstitutionQueue] = useState(false);
  const [selectedSubstitutionItemId, setSelectedSubstitutionItemId] = useState<string | null>(null);
  const [rejectingSubstitutionId, setRejectingSubstitutionId] = useState<string | null>(null);
  const [substitutionAdminReason, setSubstitutionAdminReason] = useState('');
  const [substitutionReviewError, setSubstitutionReviewError] = useState('');
  const [reviewingSubstitutionId, setReviewingSubstitutionId] = useState<string | null>(null);
  const [exportingSubstitutions, setExportingSubstitutions] = useState(false);
  const zeroLimitCount = useMemo(() => countZeroLimitItems(allFestivalItems as any[]), [allFestivalItems]);
  useEffect(() => { if (typeof edit === 'string') setSection('group'); }, [edit]);
  useEffect(() => {
    setPage(1); setActiveCard(null); setEditingEntry(null); setDeletingEntry(null); setSelectedIds([]);
  }, [visibilityTenantId, festival?.id, user?.id]);

  useEffect(() => {
    const timer = setTimeout(() => { setDebouncedSearch(programSearch.trim()); setPage(1); }, 400);
    return () => clearTimeout(timer);
  }, [programSearch]);
  const hasAccess = !!user?.id && (role === 'admin' || is_superadmin);
  const substitutionSummaryQuery = useQuery({
    queryKey: ['admin-program-substitution-summary', festival?.id, visibilityTenantId, user?.id],
    enabled: hasAccess && !!festival?.id,
    queryFn: () => teamSubstitutionService.getAdminSummary(festival!.id),
    staleTime: 0,
  });
  const substitutionRequestsQuery = useQuery({
    queryKey: ['admin-program-substitution-requests', festival?.id, selectedSubstitutionItemId, visibilityTenantId, user?.id],
    enabled: hasAccess && showSubstitutionQueue && !!festival?.id && !!selectedSubstitutionItemId,
    queryFn: () => teamSubstitutionService.getAdminRequests(festival!.id, selectedSubstitutionItemId!),
    staleTime: 0,
  });
  const pageQuery = useQuery({
    queryKey: ['program-cards', visibilityTenantId, festival?.id, user?.id, section, debouncedSearch, typeFilter, stageFilter, statusFilter, categoryFilter, page],
    queryFn: ({ signal }) => programReadService.page({ tenantId: visibilityTenantId!, festivalId: festival!.id, section, search: debouncedSearch, type: typeFilter, stage: stageFilter, status: statusFilter, category: categoryFilter, page }, signal),
    enabled: hasAccess && !!visibilityTenantId && !!festival?.id && programSearch.trim() === debouncedSearch,
    ...programCacheOptions,
  });
  const teamProgressQuery = useAdminTeamProgramProgress(festival?.id, visibilityTenantId, user?.id, hasAccess);
  const teamProgressSummary = useMemo(
    () => computeAdminTeamProgressSummary(teamProgressQuery.data ?? []),
    [teamProgressQuery.data],
  );
  const programCards = pageQuery.data?.cards ?? [];
  const sectionCards = { length: pageQuery.data?.section_total ?? 0 };
  const itemsError = pageQuery.error;
  const retryItems = pageQuery.refetch;
  // Completion flags and filter options are part of the same backend snapshot.
  const statuses = pageQuery;
  const filterOptions = {
    type: PROGRAM_TYPE_FILTER_OPTIONS,
    stage: PROGRAM_STAGE_FILTER_OPTIONS,
    status: PROGRAM_STATUS_FILTER_OPTIONS,
    category: ['All categories', ...(pageQuery.data?.options.category ?? [])].map(option => {
      if (option === 'All categories') return { label: 'All categories', value: option };
      if (option === 'GENERAL') return { label: 'General', value: option };
      const matchedCat = festivalCategories.find(
        (c) => programCategoryMatchesFilter(c.code, option),
      );
      return { label: matchedCat ? matchedCat.name : option, value: option };
    }),
  };
  const entryItemId = activeCard?.kind === 'general_team' && cardModalMode === 'details' ? activeCard.item.id : undefined;
  const entries = useQuery({
    queryKey: ['general-team-entries', festival?.id, visibilityTenantId, user?.id, entryItemId ?? null, edit ?? null],
    enabled: hasAccess && !!festival?.id && (!!entryItemId || (typeof edit === 'string' && openedEditRef.current !== edit)),
    queryFn: ({ signal }) => generalEntryService.list(festival!.id, entryItemId ? { itemId: entryItemId } : { entryId: edit }, signal),
    ...programDetailCacheOptions,
  });
  useEffect(() => {
    if (typeof edit !== 'string' || openedEditRef.current === edit || !entries.data) return;
    const entry = entries.data.find(row => row.id === edit);
    if (entry) { openedEditRef.current = edit; setSection('group'); setEditingEntry(entry); }
  }, [edit, entries.data]);
  const detailItemId = activeCard?.item.id ?? editingEntry?.item?.id;
  const detailCategory = activeCard?.category ?? editingEntry?.item?.category_codes?.[0];
  const includeEligible = !!editingEntry || (cardModalMode === 'assign' && !!activeCard);
  const shouldLoadProgramDetail = activeCard?.kind !== 'general_team' || cardModalMode === 'assign';
  const detailQuery = useQuery({
    queryKey: ['program-detail', visibilityTenantId, festival?.id, user?.id, detailItemId, detailCategory, includeEligible],
    queryFn: ({ signal }) => programReadService.detail(visibilityTenantId!, festival!.id, detailItemId!, detailCategory!, includeEligible, signal),
    enabled: hasAccess && !!visibilityTenantId && !!festival?.id && !!detailItemId && !!detailCategory && shouldLoadProgramDetail,
    ...programDetailCacheOptions,
  });
  const participants = useMemo(() => detailQuery.data?.participants ?? [], [detailQuery.data]);
  const festivalRegistrations = useMemo(() => detailQuery.data?.registrations ?? [], [detailQuery.data]);
  const participantsError = detailQuery.error;
  const registrationsError = detailQuery.error;
  const registrationsUnavailable = !detailQuery.isSuccess || detailQuery.isFetching;
  const retryParticipants = detailQuery.refetch;
  const retryRegistrations = detailQuery.refetch;
  const visibleOrganisations = detailQuery;
  const visibleOrganisationIds = useMemo(() => new Set(detailQuery.data?.organisation_ids ?? []), [detailQuery.data]);
  const invalidateProgramReads = async () => {
    await invalidateFestivalCaches(queryClient, ['registrations', 'items']);
  };
  useCodeLetterUpdates(festival?.id ? `festival:${festival.id}` : null, () => Promise.all([
    invalidateCodeLetters(queryClient, { festivalId: festival?.id }),
    queryClient.invalidateQueries({ queryKey: ['program-detail', visibilityTenantId, festival?.id] }),
  ]), undefined, true, false);
  const refreshPrograms = async () => {
    await Promise.all([
      pageQuery.refetch(),
      teamProgressQuery.refetch(),
    ]);
    if (detailItemId && shouldLoadProgramDetail) await detailQuery.refetch();
    if (entryItemId) await entries.refetch();
  };
  const pendingSubstitutionCount = (substitutionSummaryQuery.data ?? [])
    .reduce((total, row) => total + Number(row.request_count || 0), 0);
  const reviewSubstitution = async (requestId: string, action: 'approve' | 'reject', reason?: string) => {
    if (reviewingSubstitutionId || !festival?.id) return;
    setReviewingSubstitutionId(requestId);
    setSubstitutionReviewError('');
    try {
      const result = await teamSubstitutionService.review(requestId, action, reason);
      const expectedStatus = action === 'approve' ? 'approved' : 'rejected';
      if (result.status !== expectedStatus) {
        setSubstitutionReviewError(result.message || (result.status === 'stale'
          ? 'The original assignment changed. Refresh the queue before approving.'
          : result.status === 'blocked'
            ? 'The substitution is blocked by check-in, competition history, or current eligibility.'
            : 'This request is no longer pending. Refresh the queue.'));
        await substitutionRequestsQuery.refetch();
        await substitutionSummaryQuery.refetch();
        return;
      }
      setRejectingSubstitutionId(null);
      setSubstitutionAdminReason('');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin-program-substitution-summary', festival.id] }),
        queryClient.invalidateQueries({ queryKey: ['admin-program-substitution-requests', festival.id] }),
        ...(action === 'approve'
          ? [queryClient.invalidateQueries({ queryKey: adminTeamProgramProgressQueryKey(festival.id) })]
          : []),
        invalidateProgramReads(),
      ]);
    } catch (reviewError: any) {
      setSubstitutionReviewError(reviewError?.code === '55P03'
        ? 'A stage or check-in update is in progress. No substitution was applied; refresh and retry.'
        : reviewError?.message || 'Could not update this request. Refresh and try again.');
    } finally {
      setReviewingSubstitutionId(null);
    }
  };
  const exportCurrentSubstitutions = async () => {
    if (exportingSubstitutions || !substitutionRequestsQuery.data?.length) return;
    setExportingSubstitutions(true);
    setSubstitutionReviewError('');
    try {
      await exportSubstitutionRequestsPdf(substitutionRequestsQuery.data);
    } catch (exportError: any) {
      setSubstitutionReviewError(exportError?.message || 'Could not export the pending requests.');
    } finally {
      setExportingSubstitutions(false);
    }
  };
  useEffect(() => {
    if (pageQuery.data && page > Math.max(1, Math.ceil(pageQuery.data.total / 20))) {
      setPage(Math.max(1, Math.ceil(pageQuery.data.total / 20)));
    }
  }, [pageQuery.data, page]);

  const allFestivalEligibleParticipants = useMemo(() => (participants as any[]).filter(person => {
    if (person.festival_id && festival?.id && person.festival_id !== festival.id) return false;
    if (person.status === 'rejected' || person.is_terminated) return false;
    if (visibleOrganisationIds.size > 0 && person.organisation_id && !visibleOrganisationIds.has(person.organisation_id)) {
      return false;
    }
    return gendersMatch(activeCard?.item.gender, person.gender);
  }), [participants, festival?.id, visibleOrganisationIds, activeCard?.item.gender]);

  const eligibleParticipants = useMemo(() => {
    if (showAllCategoriesInModal || activeCard?.kind === 'general_team') {
      return allFestivalEligibleParticipants;
    }
    const targetCat = activeCard?.category || '';
    if (!targetCat) return allFestivalEligibleParticipants;
    return allFestivalEligibleParticipants.filter(person =>
      matchesCompetitionCategory(String(person.category_code || ''), targetCat, person.is_post_hs_religious === true, festivalCategories)
    );
  }, [allFestivalEligibleParticipants, showAllCategoriesInModal, activeCard?.kind, activeCard?.category, festivalCategories]);
  const currentRegistrations = entries.data ?? [];
  const participantById = useMemo(() => new Map((participants as any[]).map(person => [person.id, person])), [participants]);
  const itemAssignmentsByTeam = useMemo(() => {
    const counts = new Map<string, Map<string, number>>();
    festivalRegistrations.forEach((row: any) => {
      if (!row.item_id || !row.participant_id || row.entry_kind !== 'participant' || row.status === 'rejected' || row.status === 'cancelled') return;
      const organisationId = row.organisation_id || participantById.get(row.participant_id)?.organisation_id;
      if (!organisationId) return;
      const byTeam = counts.get(row.item_id) ?? new Map<string, number>();
      byTeam.set(organisationId, (byTeam.get(organisationId) || 0) + 1);
      counts.set(row.item_id, byTeam);
    });
    return counts;
  }, [festivalRegistrations, participantById]);
  const activeAssignedRegistrations = useMemo(() => festivalRegistrations.filter((row: any) => {
    if (activeCard?.kind !== 'participant' || row.item_id !== activeCard.item.id || !row.participant_id || row.status === 'rejected' || row.status === 'cancelled') {
      return false;
    }
    const assignedPerson = participantById.get(row.participant_id);
    if (!assignedPerson?.category_code) return true;
    const itemCodes = Array.isArray(activeCard.item.category_codes) ? activeCard.item.category_codes : [];
    if (itemCodes.length <= 1) return true;
    return matchesCompetitionCategory(String(assignedPerson.category_code || ''), activeCard.category, false, festivalCategories);
  }), [festivalRegistrations, activeCard, participantById, festivalCategories]);
  const activeItemAssignmentsByTeam = activeCard?.kind === 'participant'
    ? itemAssignmentsByTeam.get(activeCard.item.id) ?? new Map<string, number>()
    : new Map<string, number>();
  const activeAssignedIds = useMemo(() => new Set(activeAssignedRegistrations.map((row: any) => row.participant_id)), [activeAssignedRegistrations]);
  const activeItemAssignedIds = useMemo(() => new Set(festivalRegistrations
    .filter((row: any) => activeCard?.kind === 'participant' && row.item_id === activeCard.item.id
      && row.participant_id && row.status !== 'rejected' && row.status !== 'cancelled')
    .map((row: any) => row.participant_id)), [festivalRegistrations, activeCard]);
  const activeAssignedParticipants = useMemo(() => Array.from(activeAssignedIds)
    .map(id => participantById.get(id)).filter(Boolean), [activeAssignedIds, participantById]);
  const chosenParticipants = eligibleParticipants.filter(person => selectedIds.includes(person.id));
  const selectedCountsByTeam = new Map<string, number>();
  chosenParticipants.forEach(person => {
    if (person.organisation_id) selectedCountsByTeam.set(person.organisation_id, (selectedCountsByTeam.get(person.organisation_id) || 0) + 1);
  });
  const activeParticipantLimit = activeCard?.kind === 'participant' ? activeCard.item.max_participants_per_team ?? null : null;
  const hasSelectionOverLimit = activeParticipantLimit != null && Array.from(selectedCountsByTeam.entries()).some(([organisationId, count]) =>
    (activeItemAssignmentsByTeam.get(organisationId) || 0) + count > activeParticipantLimit
  );
  const overLimitTeamCount = activeParticipantLimit == null ? 0 : Array.from(activeItemAssignmentsByTeam.values())
    .filter(count => count > activeParticipantLimit).length;
  const orgIds = new Set(chosenParticipants.map(person => person.organisation_id).filter(Boolean));
  const requiredMin = Number(activeCard?.item.group_min_members ?? 0);
  const requiredMax = Number(activeCard?.item.group_max_members ?? 0);
  const generalSelectionError = activeCard?.kind === 'general_team' ? getGeneralTeamSelectionError({
    selectedCount: chosenParticipants.length,
    organisationCount: orgIds.size,
    minMembers: requiredMin,
    maxMembers: requiredMax,
  }) : null;
  const generalSizeValid = activeCard?.kind === 'general_team' && !generalSelectionError;

  const selectAllEligibleWithoutLimit = () => {
    if (activeParticipantLimit != null) return;
    setSelectedIds(eligibleParticipants.filter(person => !activeItemAssignedIds.has(person.id)).map(person => person.id));
    setError('');
  };
  const toggleSelectedParticipant = (person: any) => {
    const selected = selectedIds.includes(person.id);
    if (selected) {
      setSelectedIds(selectedIds.filter(id => id !== person.id));
      setError('');
      return;
    }
    const organisationId = person.organisation_id;
    const currentCount = organisationId
      ? (activeItemAssignmentsByTeam.get(organisationId) || 0)
        + (selectedCountsByTeam.get(organisationId) || 0)
      : 0;
    if (activeParticipantLimit != null && currentCount >= activeParticipantLimit) {
      setError('This team has reached the participant limit for this item. Remove an existing assignment before adding another.');
      return;
    }
    setSelectedIds([...selectedIds, person.id]);
    setError('');
  };

  const cardComplete = (itemId: string, category: string, kind: string) => (programCards.find(card => card.item.id === itemId && card.category === category && card.kind === kind) ?? activeCard)?.is_complete ?? false;
  const setComplete = async (complete: boolean) => {
    if (!festival || !activeCard || saving || itemsError || statuses.error) return;
    setSaving(true); setError(''); setNotice('');
    try {
      const { error: rpcError } = await apiClient.rpc('set_program_intake_status', {
        p_festival_id: festival.id, p_item_id: activeCard.item.id, p_category_code: activeCard.category,
        p_entry_kind: activeCard.kind, p_is_complete: complete,
      });
      if (rpcError) throw new Error(rpcError.message);
      setActiveCard(card => card ? { ...card, is_complete: complete } : null);
      await invalidateProgramReads();
      await queryClient.invalidateQueries({ queryKey: ['program-intake-statuses', festival.id] });
      setNotice(complete ? 'Program marked complete.' : 'Program reopened.');
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not update program status.'); }
    finally { setSaving(false); }
  };

  const addSelected = async () => {
    if (!festival || !activeCard || saving || selectedIds.length === 0 || registrationsUnavailable) return;
    if (itemsError || participantsError) return;
    if (activeCard.kind === 'participant' && registrationsUnavailable) return;
    let attemptedWrite = false;
    setSaving(true); setError(''); setNotice('');
    try {
      if (activeCard.kind === 'general_team') {
        if (generalSelectionError) throw new Error(generalSelectionError);
        attemptedWrite = true;
        const created = await generalEntryService.create(festival.id, activeCard.item.id, selectedIds);
        setNotice(`Group entry created using leader chest ${created.entry_chest_number}.`);
        await invalidateGeneralMembership(queryClient, festival.id, selectedIds);
        await queryClient.invalidateQueries({ queryKey: ['scheduleRegistrations'] });
      } else {
        if (hasSelectionOverLimit) throw new Error('The selected students exceed the participant limit for one or more teams.');
        const failures: string[] = [];
        let added = 0;
        for (const person of eligibleParticipants.filter(candidate => selectedIds.includes(candidate.id))) {
          attemptedWrite = true;
          const result = await registerParticipant({
            participant: person,
            item: activeCard.item,
            festivalConfig: { ...festival, festival_categories: festivalCategories },
          });
          if (result.errors?.length) failures.push(`${person.name}: ${result.errors.map(entry => entry.message).join(', ')}`);
          else added += 1;
        }
        setNotice(`${added} participant(s) added.${failures.length ? ` ${failures.length} could not be added: ${failures.join('; ')}` : ''}`);
        await queryClient.invalidateQueries({ queryKey: ['festivalRegistrations', festival.id] });
        await queryClient.invalidateQueries({ queryKey: ['participantRegistrations'] });
      }
      setSelectedIds([]);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not add selected participants.'); }
    finally {
      if (attemptedWrite) {
        await Promise.allSettled([
          invalidateProgramReads(),
          queryClient.invalidateQueries({ queryKey: adminTeamProgramProgressQueryKey(festival.id) }),
          queryClient.invalidateQueries({ queryKey: ['program-intake-statuses', festival.id] }),
        ]);
      }
      setSaving(false);
    }
  };

  const deselectSelected = async () => {
    if (!festival || !activeCard || activeCard.kind !== 'participant' || saving || selectedIds.length === 0) return;
    if (registrationsUnavailable) return;
    setSaving(true); setError(''); setNotice('');
    try {
      const selectedRows = activeAssignedRegistrations.filter((row: any) => selectedIds.includes(row.participant_id));
      let removed = 0;
      const failures: string[] = [];
      for (const row of selectedRows as any[]) {
        try {
          const result = await deleteRegistration({
            registrationId: row.id,
            itemId: activeCard.item.id,
            reason: 'Deselected from Programs page',
          });
          if (result.status === 'removed') removed += 1;
          else failures.push(result.message || 'An assignment could not be deselected because it has dependent competition data.');
        } catch (cause) {
          failures.push(cause instanceof Error ? cause.message : 'An assignment could not be deselected.');
        }
      }
      setSelectedIds([]);
      setConfirmDeselect(false);
      await Promise.all([
        invalidateProgramReads(),
        ...(removed > 0
          ? [queryClient.invalidateQueries({ queryKey: adminTeamProgramProgressQueryKey(festival.id) })]
          : []),
      ]);
      const uniqueFailures = [...new Set(failures)];
      setNotice(`${removed} participant assignment(s) deselected.${uniqueFailures.length ? ` ${uniqueFailures.join(' ')}` : ''}`);
      await queryClient.invalidateQueries({ queryKey: ['festivalRegistrations', festival.id] });
      await queryClient.invalidateQueries({ queryKey: ['participantRegistrations'] });
      await queryClient.invalidateQueries({ queryKey: ['program-intake-statuses', festival.id] });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not deselect the selected participants.');
    } finally {
      setSaving(false);
    }
  };

  const openCard = (card: typeof programCards[number], mode: 'details' | 'assign') => {
    setActiveCard(card); setCardModalMode(mode); setSelectedIds([]); setConfirmDeselect(false); setSearch(''); setParticipantCategoryFilter('All categories'); setShowAllCategoriesInModal(false); setError(''); setNotice('');
  };
  const visibleParticipants = (cardModalMode === 'details'
    ? activeAssignedParticipants
    : [...activeAssignedParticipants, ...eligibleParticipants.filter(person => !activeAssignedIds.has(person.id))])
    .filter(person =>
    (participantCategoryFilter === 'All categories' || normalizedCategory(String(person.category_code || '')) === participantCategoryFilter)
      && `${person.name ?? ''} ${person.chest_number ?? ''} ${person.organisations?.name ?? person.org_name ?? ''}`.toLowerCase().includes(search.trim().toLowerCase()));
  const participantCategoryOptions = Array.from(new Set(eligibleParticipants
    .map(person => normalizedCategory(String(person.category_code || ''))).filter(Boolean))).sort();
  const deactivateItem = async () => {
    const target = itemToDeactivate;
    if (!festival || !target || deactivating) return;
    setDeactivating(true);
    try {
      await applyItemChanges.mutateAsync({
        activateCodes: [],
        deactivateCodes: [target.item_code],
        itemRecords: [],
      });
      await queryClient.invalidateQueries({ queryKey: ['items', festival.id] });
      await Promise.all([
        invalidateProgramReads(),
        queryClient.invalidateQueries({ queryKey: adminTeamProgramProgressQueryKey(festival.id) }),
      ]);
      setNotice('');
      setItemToDeactivate(null);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Could not deactivate this program.';
      setNotice(`Could not deactivate ${target.item_name_en || target.item_code}: ${message}`);
    } finally {
      setDeactivating(false);
    }
  };

  const handleBulkUpdateLimits = async (mode: 'fix_zero_only' | 'all_active') => {
    if (!festival || bulkUpdateItemLimits.isPending) return;
    setBulkLimitFeedback(null);
    let nextMax: number | null = null;
    if (bulkLimitMode === 'limited') {
      const trimmed = bulkLimitValue.trim();
      const parsed = Number(trimmed);
      if (!/^\d+$/.test(trimmed) || !Number.isSafeInteger(parsed) || parsed < 1 || parsed > 1000) {
        setBulkLimitFeedback({ tone: 'err', text: 'Enter a whole number between 1 and 1000 for max participants per team.' });
        return;
      }
      nextMax = parsed;
    }
    try {
      const res = await bulkUpdateItemLimits.mutateAsync({
        mode,
        maxParticipantsPerTeam: nextMax,
      });
      await Promise.all([
        invalidateProgramReads(),
        queryClient.invalidateQueries({ queryKey: ['items', festival.id] }),
        queryClient.invalidateQueries({ queryKey: adminTeamProgramProgressQueryKey(festival.id) }),
      ]);
      const limitLabel = nextMax === null ? 'Unlimited' : `${nextMax} per team`;
      setBulkLimitFeedback({
        tone: 'ok',
        text: `Updated ${res.updated_count} program(s) in D1 SQL to ${limitLabel}. Remaining blocked programs: ${res.remaining_zero_count}.`,
      });
    } catch (cause) {
      setBulkLimitFeedback({
        tone: 'err',
        text: cause instanceof Error ? cause.message : 'Failed to bulk update program limits.',
      });
    }
  };

  if (role !== 'admin' && !is_superadmin) return <View className="flex-1 p-5"><Text>Administrator access is required.</Text></View>;
  if (festivalLoading) return <View className="flex-1 items-center justify-center"><ActivityIndicator /></View>;
  if (!festival) return <View className="flex-1 p-5"><Text className="font-poppins text-ui-text">Select or activate a festival first.</Text></View>;

  const sectionLabel = section === 'all' ? 'All' : section === 'individual' ? 'Individual' : 'Group items';
  const isPhone = width < 600;
  const hasActiveFilters = typeFilter !== 'all' || stageFilter !== 'all' || statusFilter !== 'all' || categoryFilter !== 'All categories';
  const cardsAvailableWidth = cardsWidth || width - 32;
  const cardColumns = getPortalCardColumns(cardsAvailableWidth);
  const cardWidth = getPortalCardWidth(cardsAvailableWidth, cardColumns, Platform.OS === 'web');
  return <View className="flex-1 bg-ssf-bg">
    <ScrollView className="flex-1" contentContainerStyle={{ paddingBottom: 32 }}>
      <WorkOsBoardHeader
        boardId="programs-entries-board"
        title="Programs & Entries"
        description={`${festival.custom_name || festival.level} ${festival.festival_year} · ${itemsError ? 'Programs unavailable' : `${sectionCards.length} ${sectionLabel.toLowerCase()} programs`} · Team progress ${teamProgressQuery.isLoading ? 'loading' : teamProgressQuery.isError ? 'unavailable' : `${teamProgressSummary.completed}/${teamProgressSummary.total}`}`}
        searchQuery={programSearch}
        onSearchChange={setProgramSearch}
        searchPlaceholder="Search by program name or code..."
        searchInputId="programs-search-input"
        primaryActionLabel="Add Program"
        primaryActionId="programs-add-btn"
        onPrimaryAction={() => router.push('/(admin)/settings/items' as any)}
        secondaryActions={
          <View className="flex-row flex-wrap items-center gap-2">
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                backgroundColor: 'rgba(118, 118, 128, 0.12)',
                borderRadius: 11,
                padding: 3,
                gap: 2,
              }}
            >
              {(['all', 'individual', 'group'] as const).map(value => {
                const active = section === value;
                return (
                  <TouchableOpacity
                    key={value}
                    onPress={() => { setPage(1); setSection(value); setTypeFilter('all'); setCategoryFilter('All categories'); }}
                    style={{
                      height: 28,
                      paddingHorizontal: 11,
                      borderRadius: 8.5,
                      backgroundColor: active ? '#FFFFFF' : 'transparent',
                      justifyContent: 'center',
                      ...(active && Platform.OS === 'web' ? ({ boxShadow: '0 1px 4px rgba(0, 0, 0, 0.12)' } as any) : {}),
                    }}
                  >
                    <Text style={{ fontFamily: active ? 'Outfit_600SemiBold' : 'Outfit_500Medium', fontSize: 12, color: active ? '#1D1D1F' : '#6E6E73' }}>
                      {value === 'all' ? 'All' : value === 'individual' ? 'Individual' : 'Group'}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Compare participants across programs"
              onPress={() => setShowParticipantComparison(true)}
              style={{ height: 34, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: 'rgba(0,0,0,0.08)', backgroundColor: '#FFFFFF', flexDirection: 'row', alignItems: 'center', gap: 5 }}
            >
              <GitCompare size={14} color="#007AFF" />
              <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 12, color: '#1D1D1F' }}>Compare</Text>
            </TouchableOpacity>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={`Review ${pendingSubstitutionCount} pending substitutions`}
              onPress={() => { setShowSubstitutionQueue(true); setSelectedSubstitutionItemId(null); setSubstitutionReviewError(''); void substitutionSummaryQuery.refetch(); }}
              style={{ height: 34, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: 'rgba(0,0,0,0.08)', backgroundColor: '#FFFFFF', flexDirection: 'row', alignItems: 'center', gap: 6 }}
            >
              <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 12, color: '#1D1D1F' }}>Substitutions</Text>
              <View style={{ minWidth: 18, height: 18, borderRadius: 9, backgroundColor: '#FEF4DF', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 }}>
                <Text style={{ fontFamily: 'Outfit_700Bold', fontSize: 10, color: '#945B00' }}>{substitutionSummaryQuery.isError ? '!' : pendingSubstitutionCount}</Text>
              </View>
            </TouchableOpacity>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="View team program progress"
              onPress={() => setShowTeamProgress(true)}
              style={{ height: 34, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: 'rgba(0,0,0,0.08)', backgroundColor: '#FFFFFF', flexDirection: 'row', alignItems: 'center', gap: 5 }}
            >
              <UsersRound size={14} color="#007AFF" />
              <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 12, color: '#1D1D1F' }}>Progress</Text>
            </TouchableOpacity>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Refresh programs"
              accessibilityState={{ disabled: pageQuery.isFetching || saving, busy: pageQuery.isFetching }}
              onPress={() => { void refreshPrograms(); }}
              disabled={pageQuery.isFetching || saving}
              style={{ height: 34, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: 'rgba(0,0,0,0.08)', backgroundColor: '#FFFFFF', flexDirection: 'row', alignItems: 'center', gap: 5, opacity: pageQuery.isFetching || saving ? 0.6 : 1 }}
            >
              {pageQuery.isFetching ? <ActivityIndicator size="small" color="#007AFF" /> : <RefreshCw size={14} color="#007AFF" />}
              <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 12, color: '#1D1D1F' }}>Sync</Text>
            </TouchableOpacity>
          </View>
        }
        filterBar={
          <View className="flex-row flex-wrap items-center gap-2">
            {([['stage', stageFilter], ['status', statusFilter], ['type', typeFilter], ['category', categoryFilter]] as const).map(([key, value]) => {
              const disabled = key === 'status' && !!statuses.error;
              const updateValue = (nextValue: string) => {
                setPage(1);
                if (key === 'stage') setStageFilter(nextValue);
                if (key === 'status') setStatusFilter(nextValue);
                if (key === 'type') setTypeFilter(nextValue);
                if (key === 'category') setCategoryFilter(nextValue);
              };
              const options = filterOptions[key];
              const defaultOption = options[0];
              const controlStyle = {
                minWidth: isPhone ? 0 : 124,
                width: isPhone ? '48%' as const : undefined,
                flexGrow: isPhone ? 1 : 0,
                height: 36,
                opacity: disabled ? 0.5 : 1,
              };
              return disabled ? (
                <TouchableOpacity key={key} disabled className="h-9 flex-row items-center justify-between gap-2 rounded-xl border border-ui-border bg-core-surface-white px-3" style={controlStyle} accessibilityRole="button" accessibilityLabel="Status filter unavailable">
                  <Text className="min-w-0 flex-1 font-poppins text-xs text-ui-text" numberOfLines={1}>Status unavailable</Text>
                  <ChevronDown size={14} color={coreColor("#6E6E73", 'textMuted')}/>
                </TouchableOpacity>
              ) : (
                <SsfSelectMenu
                  key={key}
                  value={value}
                  onValueChange={updateValue}
                  options={options}
                  placeholder={defaultOption.label}
                  accessibilityLabel={`Filter by ${key}`}
                  compact
                  active={value !== defaultOption.value}
                  minMenuWidth={key === 'status' ? (isPhone ? 210 : 230) : (isPhone ? 160 : 190)}
                  maxMenuHeight={320}
                  autoFocusSearch={false}
                  keepInViewport
                  style={controlStyle}
                />
              );
            })}
            {hasActiveFilters ? (
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Clear program filters"
                onPress={() => { setPage(1); setTypeFilter('all'); setStageFilter('all'); setStatusFilter('all'); setCategoryFilter('All categories'); }}
                style={{ height: 34, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: 'rgba(0,0,0,0.08)', backgroundColor: '#FFFFFF', justifyContent: 'center' }}
              >
                <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 11.5, color: '#007AFF' }}>Reset</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        }
      />

      <View style={{ paddingHorizontal: isPhone ? 12 : 24, paddingTop: 20, maxWidth: 1580, width: '100%', alignSelf: 'center' }}>
      {!!notice && (
        <View className="mb-3 flex-row flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5">
          <Text className="flex-1 font-poppins-bold text-xs text-core-success-emerald-700">{notice}</Text>
          {notice.includes('Tally Area') && (
            <TouchableOpacity
              accessibilityRole="button"
              onPress={() => router.push('/(admin)/settings/leaderboard/result-tally' as any)}
              className="rounded-lg bg-button-primary px-3 py-1.5"
            >
              <Text className="font-poppins-bold text-xs text-button-foreground">Open Result Tally &amp; Publish</Text>
            </TouchableOpacity>
          )}
        </View>
      )}
      {(zeroLimitCount > 0 || bulkLimitFeedback) && (
        <View
          testID="zero-limit-bulk-fix-banner"
          className={`mb-3 rounded-2xl border p-4 ${
            zeroLimitCount > 0
              ? 'border-core-danger-soft-red-200 bg-core-danger-soft-red-50'
              : 'border-emerald-200 bg-emerald-50'
          }`}
        >
          {zeroLimitCount > 0 && (
            <>
              <View className="flex-row items-start gap-2">
                <AlertTriangle size={17} color={coreColor('#C83E14', 'danger')} />
                <View className="flex-1">
                  <Text className="font-poppins-bold text-sm text-core-danger-red-700">
                    {zeroLimitCount} program(s) have Max per team = 0 and cannot accept participants
                  </Text>
                  <Text className="mt-0.5 font-poppins text-xs text-core-danger-red-700">
                    Update all blocked programs in D1 SQL at once to a positive limit or Unlimited, or edit individual limits on any card below.
                  </Text>
                </View>
              </View>
              <View className="mt-3 flex-row flex-wrap items-center gap-2">
                <TouchableOpacity
                  onPress={() => setBulkLimitMode('limited')}
                  className={`rounded-lg border px-3 py-1.5 ${bulkLimitMode === 'limited' ? 'border-button-border bg-button-primary' : 'border-ui-border bg-core-surface-white'}`}
                >
                  <Text className={`font-poppins-bold text-xs ${bulkLimitMode === 'limited' ? 'text-button-foreground' : 'text-ui-text'}`}>Set Max</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => setBulkLimitMode('unlimited')}
                  className={`rounded-lg border px-3 py-1.5 ${bulkLimitMode === 'unlimited' ? 'border-button-border bg-button-primary' : 'border-ui-border bg-core-surface-white'}`}
                >
                  <Text className={`font-poppins-bold text-xs ${bulkLimitMode === 'unlimited' ? 'text-button-foreground' : 'text-ui-text'}`}>Unlimited</Text>
                </TouchableOpacity>
                {bulkLimitMode === 'limited' && (
                  <TextInput
                    value={bulkLimitValue}
                    onChangeText={setBulkLimitValue}
                    keyboardType="numeric"
                    placeholder="2"
                    accessibilityLabel="New max participants per team for zero-limit programs"
                    className="h-9 w-20 rounded-lg border border-ui-border bg-core-surface-white px-2.5 text-center font-poppins-bold text-xs text-ui-text outline-none"
                  />
                )}
                <TouchableOpacity
                  disabled={bulkUpdateItemLimits.isPending}
                  onPress={() => void handleBulkUpdateLimits('fix_zero_only')}
                  accessibilityRole="button"
                  accessibilityLabel="Fix all zero-limit programs"
                  className="h-9 flex-row items-center justify-center rounded-lg bg-core-danger-action-red-700 px-3.5"
                >
                  <Text className="font-poppins-bold text-xs text-core-on-primary-white">
                    {bulkUpdateItemLimits.isPending ? 'Updating…' : `Fix ${zeroLimitCount} Zero-Limit Programs`}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  disabled={bulkUpdateItemLimits.isPending}
                  onPress={() => void handleBulkUpdateLimits('all_active')}
                  accessibilityRole="button"
                  accessibilityLabel="Apply limit to all active programs"
                  className="h-9 flex-row items-center justify-center rounded-lg border border-ui-border bg-core-surface-white px-3"
                >
                  <Text className="font-poppins-bold text-xs text-ui-text">Apply to All Active</Text>
                </TouchableOpacity>
              </View>
            </>
          )}
          {bulkLimitFeedback && (
            <View className="mt-2 flex-row items-center justify-between gap-2">
              <Text className={`flex-1 font-poppins-bold text-xs ${bulkLimitFeedback.tone === 'ok' ? 'text-emerald-800' : 'text-core-danger-red-700'}`}>
                {bulkLimitFeedback.text}
              </Text>
              <TouchableOpacity onPress={() => setBulkLimitFeedback(null)} className="p-1">
                <X size={14} color={coreColor('#475569', 'textMuted')} />
              </TouchableOpacity>
            </View>
          )}
        </View>
      )}
      {itemsError && <SsfCard><Text className="font-poppins text-sm text-core-danger-red-700">Could not load programs.</Text><SsfButton label="Retry programs" variant="outline" size="sm" onPress={() => { void retryItems(); }} /></SsfCard>}
      {participantsError && <SsfCard><Text className="font-poppins text-sm text-core-danger-red-700">Could not load participants. Assignment is unavailable until they load.</Text><SsfButton label="Retry participants" variant="outline" size="sm" onPress={() => { void retryParticipants(); }} /></SsfCard>}
      {!itemsError && <SsfCard>
        {teamProgressQuery.isLoading ? <Text className="font-poppins text-xs text-ui-text-muted">Loading team progress…</Text>
          : teamProgressQuery.error ? <View className="flex-row flex-wrap items-center justify-between gap-2"><Text className="flex-1 font-poppins text-xs text-core-danger-red-700">Team progress could not be loaded.</Text><SsfButton label="Retry team progress" variant="outline" size="sm" onPress={() => { void teamProgressQuery.refetch(); }} /></View>
            : <>
              <View className="flex-row items-center justify-between"><Text className="flex-1 pr-2 font-poppins-bold text-sm text-ui-text">Team progress · {teamProgressSummary.completed} of {teamProgressSummary.total} individual program assignments complete</Text><Text style={{ color: '#0C8B69', fontFamily: 'Outfit_700Bold', fontSize: 12.5 }}>{teamProgressSummary.total ? Math.round(teamProgressSummary.completed / teamProgressSummary.total * 100) : 0}%</Text></View>
              <View className="mt-2.5 h-2 overflow-hidden rounded-full bg-[#EFEFF4]"><View className="h-full rounded-full bg-[#0C8B69]" style={{ width: `${teamProgressSummary.total ? teamProgressSummary.completed / teamProgressSummary.total * 100 : 0}%` }} /></View>
            </>}
      </SsfCard>}
      {statuses.error && <SsfCard><Text className="font-poppins text-sm text-core-danger-red-700">Completion status could not be loaded: {statuses.error.message}</Text><SsfButton label="Retry completion status" variant="outline" size="sm" onPress={() => { void statuses.refetch(); }} /></SsfCard>}
      {registrationsError && section !== 'group' && <SsfCard><Text className="font-poppins text-sm text-core-danger-red-700">Could not load all participant assignments.</Text><SsfButton label="Retry assignments" variant="outline" size="sm" onPress={() => { void retryRegistrations(); }} /></SsfCard>}
      {section === 'group' && entries.error && <SsfCard><Text className="font-poppins text-sm text-core-danger-red-700">{formatGeneralEntryError(entries.error, 'load')}</Text></SsfCard>}
      {visibleOrganisations.error && <SsfCard><Text className="font-poppins text-sm text-core-danger-red-700">Could not load the organisations available to this account: {visibleOrganisations.error.message}</Text></SsfCard>}
      {!visibilityTenantId && <SsfCard><Text className="font-poppins text-sm text-core-danger-red-700">Could not determine the organisation scope for participant assignment.</Text></SsfCard>}
      {section === 'group' && <Text className="mb-2 mt-4 font-poppins text-xs text-ui-text-muted">Create one entry per team. Use the selected leader chest number to identify the group.</Text>}
      {pageQuery.isLoading || programSearch.trim() !== debouncedSearch ? <View className="flex-row items-center gap-2 py-3"><ActivityIndicator size="small" color="#007AFF" /><Text className="font-poppins text-xs text-ui-text-muted">Loading programs…</Text></View> : itemsError ? null : programCards.length === 0 ? <SsfCard className="mt-3"><Text className="font-poppins text-sm text-ui-text-muted">No {programSearch || typeFilter !== 'all' || stageFilter !== 'all' || (!statuses.error && statusFilter !== 'all') || categoryFilter !== 'All categories' ? 'matching' : 'active'} {section === 'all' ? '' : section === 'individual' ? 'individual ' : 'group '}programs found.</Text></SsfCard> : <View onLayout={event => setCardsWidth(event.nativeEvent.layout.width)} style={{ gap: PORTAL_CARD_GAP, alignItems: 'flex-start' }} className="mt-3 flex-row flex-wrap">{programCards.map((card, index) => {
        const hasResult = Boolean(card.has_result);
        const overLimitTeams = card.over_limit_teams;
        const accent = getPortalCardAccent(index);
        const isZeroBlocked = hasZeroTeamLimit(card.item);
        const limitSummary = formatItemLimitSummary(card.item);
        return <View key={`${card.item.id}:${card.category}`} style={{ width: cardWidth, borderColor: isZeroBlocked ? '#FECACA' : 'rgba(0,0,0,0.06)' }} className="rounded-2xl border bg-core-surface-white p-4 shadow-sm">
          <View className="min-h-[44px] flex-row items-start justify-between gap-2">
            <View className="flex-row items-start gap-2 flex-1">
              <View style={{ width: 8, height: 8, borderRadius: 4, marginTop: 5, backgroundColor: hasResult && !statuses.error ? '#0C8B69' : accent.icon }} />
              <View className="flex-1">
                <Text className="font-poppins-bold text-[13.5px] leading-4 text-ui-text" numberOfLines={2}>{card.item.item_name_en || card.item.item_name_ml || card.item.item_code}</Text>
                <Text className="mt-0.5 font-poppins text-[10.5px] text-ui-text-muted">{card.category}</Text>
              </View>
            </View>
            <WorkOsStatusCell
              label={statuses.error ? 'Unavailable' : hasResult ? 'Result Uploaded' : 'Result Pending'}
              color={statuses.error ? 'slate' : hasResult ? 'green' : 'amber'}
              minWidth={104}
              style={{ height: 24, paddingHorizontal: 8 }}
            />
          </View>
          <View className="mb-2 mt-1.5 flex-row flex-wrap gap-1.5">
            <View className="rounded-full bg-[#EFEFF4] px-2.5 py-0.5"><Text className="font-poppins-bold text-[9.5px] text-[#6E6E73]">{card.item.participation_type === 'individual' ? 'Individual' : 'Group'}</Text></View>
            {!!card.item.item_type && <View className="rounded-full bg-[#EFEFF4] px-2.5 py-0.5"><Text className="font-poppins-bold text-[9.5px] text-[#6E6E73]">{card.item.item_type === 'stage' ? 'On Stage' : 'Off Stage'}</Text></View>}
            {!!limitSummary && (
              <View className={`rounded-full px-2.5 py-0.5 ${isZeroBlocked ? 'bg-core-danger-soft-red-100' : 'bg-[#EFEFF4]'}`}>
                <Text className={`font-poppins-bold text-[9.5px] ${isZeroBlocked ? 'text-core-danger-red-700' : 'text-[#6E6E73]'}`}>
                  {limitSummary}
                </Text>
              </View>
            )}
            {card.is_complete && !statuses.error && (
              <View className="rounded-full bg-[#EFEFF4] px-2.5 py-0.5">
                <Text className="font-poppins-bold text-[9.5px] text-[#6E6E73]">Reg. Closed</Text>
              </View>
            )}
          </View>
          {overLimitTeams > 0 && <View className="mb-1.5 flex-row items-start gap-1.5 rounded-xl border border-core-danger-soft-red-200 bg-core-danger-soft-red-50 p-2"><AlertTriangle size={12} color={coreColor('#C83E14', 'danger')}/><Text className="flex-1 font-poppins-bold text-[10px] text-core-danger-red-700">{overLimitTeams} team(s) exceed limit {card.item.max_participants_per_team}. Deselect existing assignments in View participants.</Text></View>}
          <Text className="mb-2.5 font-poppins text-[11px] text-ui-text-muted tabular-nums">{card.item.item_code} · {card.kind === 'general_team' ? `${card.assigned_count} team entries` : `${card.assigned_count} assigned`}</Text>
          <View className="flex-row gap-1.5">
            <TouchableOpacity
              disabled={saving}
              onPress={() => openCard(card, 'details')}
              accessibilityRole="button"
              accessibilityLabel={`View participants assigned to ${card.item.item_name_en || card.item.item_code}`}
              style={{ minHeight: 34 }}
              className="flex-1 flex-row items-center justify-center gap-1 rounded-full border border-ui-border px-1.5"
            >
              <UsersRound size={12} color="#1D1D1F" />
              <Text numberOfLines={1} className="font-poppins-bold text-[10.5px] text-ui-text">View</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setItemToDeactivate(card.item)}
              accessibilityRole="button"
              accessibilityLabel={`Deactivate ${card.item.item_name_en || card.item.item_code}`}
              style={{ minHeight: 34 }}
              className="flex-1 flex-row items-center justify-center gap-1 rounded-full border border-core-danger-soft-red-200 bg-core-danger-soft-red-50 px-1.5"
            >
              <Trash2 size={12} color="#C83E14" />
              <Text numberOfLines={1} className="font-poppins-bold text-[10.5px] text-core-danger-red-700">Delete</Text>
            </TouchableOpacity>
            <TouchableOpacity
              disabled={saving}
              onPress={() => openCard(card, 'assign')}
              accessibilityRole="button"
              accessibilityLabel={`Assign participants to ${card.item.item_name_en || card.item.item_code}`}
              style={{ minHeight: 34, backgroundColor: '#007AFF' }}
              className="flex-1 flex-row items-center justify-center gap-1 rounded-full px-1.5"
            >
              <Plus size={12} color="#FFFFFF" />
              <Text numberOfLines={1} className="font-poppins-bold text-[10.5px] text-white">Assign</Text>
            </TouchableOpacity>
          </View>
          <View className="mt-1.5 flex-row gap-1.5">
            <TouchableOpacity
              disabled={saving}
              onPress={() => setPaperResultTarget({ item: card.item, category: card.category })}
              accessibilityRole="button"
              accessibilityLabel={`Add paper result for ${card.item.item_name_en || card.item.item_code}`}
              style={{ minHeight: 32 }}
              className="flex-1 flex-row items-center justify-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-1.5"
            >
              <FileText size={11} color="#065F46" />
              <Text numberOfLines={1} className="font-poppins-bold text-[10.5px] text-emerald-800">Results</Text>
            </TouchableOpacity>
            <TouchableOpacity
              disabled={saving}
              onPress={() => setLimitsEditorItem(card.item)}
              accessibilityRole="button"
              accessibilityLabel={`Edit min and max limits for ${card.item.item_name_en || card.item.item_code}`}
              style={{ minHeight: 32 }}
              className={`flex-1 flex-row items-center justify-center gap-1 rounded-full border px-1.5 ${
                isZeroBlocked
                  ? 'border-core-danger-soft-red-200 bg-core-danger-soft-red-50'
                  : 'border-ui-border bg-core-surface-white'
              }`}
            >
              <SlidersHorizontal size={11} color={isZeroBlocked ? '#C83E14' : '#334155'} />
              <Text numberOfLines={1} className={`font-poppins-bold text-[10.5px] ${isZeroBlocked ? 'text-core-danger-red-700' : 'text-ui-text'}`}>
                {isZeroBlocked ? 'Fix 0' : 'Limits'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>;
      })}</View>}
      <View className="mt-4 flex-row flex-wrap items-center justify-between gap-2">
        <SsfButton label="Previous" size="sm" variant="outline" disabled={page <= 1 || pageQuery.isFetching || programSearch.trim() !== debouncedSearch} onPress={() => setPage(value => value - 1)} />
        <Text className="font-poppins text-xs text-ui-text-muted">Page {page} / {Math.max(1, Math.ceil((pageQuery.data?.total ?? 0) / 20))} · {pageQuery.data?.total ?? 0} programs</Text>
        <SsfButton label="Next" size="sm" variant="outline" disabled={page * 20 >= (pageQuery.data?.total ?? 0) || pageQuery.isFetching || programSearch.trim() !== debouncedSearch} onPress={() => setPage(value => value + 1)} />
      </View>
      </View>
    </ScrollView>

    <Modal visible={!!itemToDeactivate} transparent animationType="fade" onRequestClose={() => !deactivating && setItemToDeactivate(null)}>
      <View className="flex-1 items-center justify-center bg-core-surface-strong-black/40 p-4"><View style={{ width: Math.min(width - 32, 520), maxHeight: height - 40 }} className="rounded-xl bg-core-surface-white p-5">
        <Text className="font-poppins-bold text-base text-ui-text">Deactivate program?</Text>
        <Text className="mt-2 font-poppins text-sm text-ui-text-muted">“{itemToDeactivate?.item_name_en || itemToDeactivate?.item_code}” will be removed from the active program list. Its item record and existing history will not be deleted.</Text>
        {!!notice && <Text className="mt-2 font-poppins text-xs text-core-danger-red-700">{notice}</Text>}
        <View className="mt-4 flex-row justify-end gap-2"><TouchableOpacity disabled={deactivating} onPress={() => { setItemToDeactivate(null); setNotice(''); }} className="rounded-lg border border-ui-border px-3 py-2"><Text className="font-poppins-bold text-xs text-ui-text">Cancel</Text></TouchableOpacity><TouchableOpacity disabled={deactivating} onPress={deactivateItem} className={`flex-row items-center gap-1 rounded-lg px-3 py-2 ${deactivating ? 'bg-core-danger-soft-red-300' : 'bg-core-danger-action-red-700'}`}><Trash2 size={13} color={coreColor("white", 'onPrimary')}/><Text className="font-poppins-bold text-xs text-core-on-primary-white">{deactivating ? 'Deactivating…' : 'Deactivate'}</Text></TouchableOpacity></View>
      </View></View>
    </Modal>

    <Modal visible={!!activeCard} transparent animationType="fade" onRequestClose={() => !saving && setActiveCard(null)}>
      <View className="flex-1 items-center justify-center bg-core-surface-strong-black/40 p-3">
        <Pressable className="absolute inset-0" onPress={() => !saving && setActiveCard(null)} accessibilityRole="button" accessibilityLabel="Close participant picker" />
        <View style={{ width: Math.max(0, Math.min(width - 24, 760)), height: Math.max(0, Math.min(height - 24, 680)) }} className="rounded-2xl bg-core-surface-white p-3">
          <View className="mb-2 flex-row items-start"><View className="flex-1"><Text className="font-poppins-black text-base text-ui-text">{activeCard?.item.item_name_en || activeCard?.item.item_code}</Text><Text className="font-poppins text-xs text-ui-text-muted">{activeCard?.category} · {activeCard?.kind === 'general_team' ? 'Group entry' : 'Individual participant'} · {cardModalMode === 'details' ? 'Assigned participants' : 'Assign participants'}</Text></View><TouchableOpacity onPress={() => !saving && setActiveCard(null)} accessibilityLabel="Close"><X size={20} color={coreColor("#475569", 'text')} /></TouchableOpacity></View>
          {detailQuery.isFetching || (activeCard?.kind === 'general_team' && cardModalMode === 'details' && entries.isFetching) ? <ActivityIndicator size="small" /> : (shouldLoadProgramDetail && detailQuery.error) || (activeCard?.kind === 'general_team' && cardModalMode === 'details' && entries.error) ? <SsfButton label="Retry program details" variant="outline" size="sm" onPress={() => { if (shouldLoadProgramDetail) void detailQuery.refetch(); if (entryItemId) void entries.refetch(); }} /> : cardModalMode === 'details' && activeCard?.kind === 'general_team' ? <>
            <Text className="mb-2 font-poppins text-xs text-ui-text-muted">Showing existing team entries and their assigned members only.</Text>
            <ScrollView className="min-h-0 flex-1" style={{ flex: 1, minHeight: 80 }} keyboardShouldPersistTaps="handled">
              {currentRegistrations.filter(entry => entry.item?.id === activeCard.item.id).length ? currentRegistrations.filter(entry => entry.item?.id === activeCard.item.id).map(entry => <View key={entry.id} className="mb-2 rounded-lg border border-ui-border bg-core-surface-white p-3">
                <Text className="font-poppins-bold text-sm text-ui-text">{entry.leader?.name || 'Group'} · Leader chest {entry.entry_chest_number || '—'} · {entry.organisation?.name || 'Organisation unavailable'}</Text>
                {entry.members.map(member => <Text key={member.participant_id} className="mt-1 font-poppins text-xs text-ui-text-muted">{member.participant?.name || 'Participant'}{member.participant?.chest_number ? ` · ${member.participant.chest_number}` : ''}</Text>)}
                <View className="mt-3 flex-row flex-wrap gap-2">
                  <TouchableOpacity onPress={() => { setActiveCard(null); setEditingEntry(entry); }} accessibilityRole="button" accessibilityLabel={`Edit members of group ${entry.entry_chest_number}`} className="min-h-11 justify-center rounded-lg border border-ui-border px-3"><Text className="font-poppins-bold text-xs text-ui-text">Edit members</Text></TouchableOpacity>
                  <TouchableOpacity onPress={() => { setActiveCard(null); setDeletingEntry(entry); }} accessibilityRole="button" accessibilityLabel={`Delete group entry ${entry.entry_chest_number}`} className="min-h-11 flex-row items-center gap-1 rounded-lg border border-core-danger-soft-red-200 px-3"><Trash2 size={13} color={coreColor("#B91C1C", 'danger')}/><Text className="font-poppins-bold text-xs text-core-danger-red-700">Delete entry</Text></TouchableOpacity>
                </View>
              </View>) : <Text className="py-4 font-poppins text-sm text-ui-text-muted">No team entries have been assigned to this program.</Text>}
            </ScrollView>
          </> : <>
          {activeCard?.kind === 'general_team' && <Text className="mb-2 font-poppins text-xs text-ui-text-muted">Choose {requiredMin}{requiredMax > requiredMin ? `–${requiredMax}` : ''} eligible members from one team. The first selected member becomes the leader.</Text>}
          {activeCard?.kind === 'general_team' && selectedIds.length > 0 && <Text className="mb-2 font-poppins-bold text-xs text-core-success-emerald-800">Leader: {participantById.get(selectedIds[0])?.name || 'Participant'} · {participantById.get(selectedIds[0])?.chest_number || 'No chest number'}</Text>}
          {activeCard?.kind === 'participant' && (
            <View className="mb-2 flex-row flex-wrap items-center justify-between gap-2">
              <Text className="flex-1 font-poppins text-xs text-ui-text-muted">
                {cardModalMode === 'details'
                  ? `Showing participants assigned to this ${activeCard.category} program.`
                  : showAllCategoriesInModal
                    ? `Showing all festival participants (${allFestivalEligibleParticipants.length}). Existing assignments appear first.`
                    : `Showing ${activeCard.category} participants. Existing assignments appear first.`}
              </Text>
              {cardModalMode === 'assign' && allFestivalEligibleParticipants.length > 0 && (
                <TouchableOpacity
                  accessibilityRole="button"
                  onPress={() => {
                    setShowAllCategoriesInModal((prev) => !prev);
                    setParticipantCategoryFilter('All categories');
                  }}
                  className={`rounded-full border px-2.5 py-1 ${showAllCategoriesInModal ? 'border-button-border bg-button-primary' : 'border-ui-border bg-core-surface-white'}`}
                >
                  <Text className={`font-poppins-bold text-[11px] ${showAllCategoriesInModal ? 'text-button-foreground' : 'text-ui-text'}`}>
                    {showAllCategoriesInModal ? `Filter to ${activeCard.category}` : `Show all categories (${allFestivalEligibleParticipants.length})`}
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          )}
          {activeCard?.kind === 'participant' && activeParticipantLimit != null && (
            <View className={`mb-2 flex-row flex-wrap items-center justify-between gap-2 rounded-lg border p-2 ${overLimitTeamCount || activeParticipantLimit <= 0 ? 'border-core-danger-soft-red-200 bg-core-danger-soft-red-50' : 'border-ui-border bg-core-surface-muted-slate-100'}`}>
              <Text className={`flex-1 font-poppins-bold text-xs ${overLimitTeamCount || activeParticipantLimit <= 0 ? 'text-core-danger-red-700' : 'text-ui-text'}`}>
                {activeParticipantLimit <= 0
                  ? 'Max per team is 0 — participant additions are blocked until you increase or clear this limit.'
                  : overLimitTeamCount
                    ? `${overLimitTeamCount} team(s) exceed the limit of ${activeParticipantLimit}. Existing assignments can be deselected here.`
                    : `Maximum ${activeParticipantLimit} participant(s) per team.`}
              </Text>
              <TouchableOpacity
                onPress={() => setLimitsEditorItem(activeCard.item)}
                className="rounded-md border border-ui-border bg-core-surface-white px-2.5 py-1"
              >
                <Text className="font-poppins-bold text-[11px] text-ui-text">
                  {activeParticipantLimit <= 0 ? 'Fix Limit Now' : 'Edit Limit'}
                </Text>
              </TouchableOpacity>
            </View>
          )}
          <View className="mb-2 h-10 flex-row items-center rounded-lg border border-ui-border px-3"><Search size={15} color={coreColor("#64748B", 'textMuted')}/><TextInput value={search} onChangeText={setSearch} placeholder="Search name, chest number or organisation" className="ml-2 flex-1 font-poppins text-sm outline-none" /></View>
          {(activeCard?.kind === 'general_team' || showAllCategoriesInModal) && <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mb-2 max-h-10 flex-none"><View className="flex-row items-center gap-2"><TouchableOpacity onPress={() => setParticipantCategoryFilter('All categories')} className={`rounded-full border px-3 py-2 ${participantCategoryFilter === 'All categories' ? 'border-button-border bg-button-primary' : 'border-ui-border bg-core-surface-white'}`}><Text className={`font-poppins-bold text-xs ${participantCategoryFilter === 'All categories' ? 'text-button-foreground' : 'text-ui-text'}`}>All categories</Text></TouchableOpacity>{participantCategoryOptions.map(category => <TouchableOpacity key={category} onPress={() => setParticipantCategoryFilter(category)} className={`rounded-full border px-3 py-2 ${participantCategoryFilter === category ? 'border-button-border bg-button-primary' : 'border-ui-border bg-core-surface-white'}`}><Text className={`font-poppins-bold text-xs ${participantCategoryFilter === category ? 'text-button-foreground' : 'text-ui-text'}`}>{category}</Text></TouchableOpacity>)}</View></ScrollView>}
          <Text className="mb-2 font-poppins text-xs text-ui-text-muted">{visibleParticipants.length} participants{cardModalMode === 'assign' ? ` · ${selectedIds.length} selected` : ''}</Text>
          {cardModalMode === 'assign' && activeCard?.kind === 'participant' && <View className="mb-1 flex-row gap-3"><TouchableOpacity accessibilityRole="button" accessibilityState={{ disabled: activeParticipantLimit != null || saving }} disabled={activeParticipantLimit != null || saving} onPress={selectAllEligibleWithoutLimit} className={`min-h-10 justify-center ${activeParticipantLimit != null ? 'opacity-40' : ''}`}><Text className="font-poppins-bold text-xs text-core-success-emerald-800">Select all eligible</Text></TouchableOpacity><TouchableOpacity accessibilityRole="button" disabled={saving} onPress={() => setSelectedIds([])} className="min-h-10 justify-center"><Text className="font-poppins-bold text-xs text-ui-text-muted">Clear selection</Text></TouchableOpacity></View>}
          <ScrollView className="min-h-0 flex-1" style={{ flex: 1, minHeight: 80 }} keyboardShouldPersistTaps="handled">
            {visibleParticipants.length ? visibleParticipants.map(person => {
              const chosen = selectedIds.includes(person.id);
              const alreadyAssigned = activeCard?.kind === 'participant' && activeAssignedIds.has(person.id);
              const selectable = cardModalMode === 'details' ? alreadyAssigned : !alreadyAssigned;
              const removing = cardModalMode === 'details' && chosen;
              const toggleSelection = () => activeCard?.kind === 'participant' && cardModalMode === 'assign'
                ? toggleSelectedParticipant(person)
                : setSelectedIds(ids => chosen ? ids.filter(id => id !== person.id) : [...ids, person.id]);
              return <TouchableOpacity key={person.id} accessibilityRole="checkbox" accessibilityState={{ checked: chosen || alreadyAssigned, disabled: !selectable || saving }} accessibilityLabel={`${chosen ? 'Deselect' : 'Select'} ${person.name}`} disabled={!selectable || saving} onPress={toggleSelection} className="mb-1 min-h-11 flex-row items-center rounded-md border border-ui-border bg-[#F8FAF8] px-2 py-1">
                <View className="mr-2 min-h-10 w-8 items-center justify-center">
                  <View className={`h-[18px] w-[18px] items-center justify-center rounded-[4px] border ${removing ? 'border-core-danger-red-700 bg-core-danger-red-700' : chosen ? 'border-core-success-emerald-600 bg-core-success-action-emerald-600' : alreadyAssigned ? 'border-core-success-emerald-600 bg-core-surface-white' : 'border-core-border-slate-300 bg-core-surface-white'}`}>
                    {(removing || chosen) && <Check size={12} color={coreColor('white', 'onPrimary')}/>}
                    {alreadyAssigned && !chosen && <Check size={12} color={coreColor('#047857', 'success')}/>}
                  </View>
                </View>
                <View className="min-w-0 flex-1 py-1"><Text className="font-poppins-bold text-[12px] leading-4 text-ui-text" numberOfLines={1}>{person.name}</Text><Text className="font-poppins text-[10px] leading-3.5 text-ui-text-muted" numberOfLines={1}>{person.chest_number || 'No chest number'} · {person.organisations?.name || person.org_name || 'No organisation'}{(activeCard?.kind === 'general_team' || showAllCategoriesInModal) ? ` · ${person.category_code || 'No category'}` : ''}</Text></View>
                {alreadyAssigned && cardModalMode === 'assign' && <Text className="ml-1 font-poppins-bold text-[9px] text-core-success-emerald-800">Assigned</Text>}
              </TouchableOpacity>;
            }) : (
              <View className="py-4">
                <Text className="font-poppins text-sm text-ui-text-muted">No eligible participants in this category.</Text>
                {cardModalMode === 'assign' && activeCard?.kind === 'participant' && !showAllCategoriesInModal && allFestivalEligibleParticipants.length > 0 && (
                  <TouchableOpacity
                    accessibilityRole="button"
                    onPress={() => setShowAllCategoriesInModal(true)}
                    className="mt-2 self-start rounded-lg border border-ui-border bg-core-surface-white px-3 py-2"
                  >
                    <Text className="font-poppins-bold text-xs text-ui-text">Show all {allFestivalEligibleParticipants.length} festival participants</Text>
                  </TouchableOpacity>
                )}
              </View>
            )}
          </ScrollView>
          </>}
          {!!error && <Text className="my-2 font-poppins text-xs text-core-danger-red-700">{error}</Text>}{!!notice && <Text className="my-2 font-poppins text-xs text-core-success-emerald-700">{notice}</Text>}
          {cardModalMode === 'details' && activeCard?.kind === 'participant' && <View className="mt-3 rounded-lg border border-core-warning-soft-amber-200 bg-core-warning-soft-amber-50 p-3">
            {confirmDeselect ? <>
              <Text className="font-poppins text-xs text-core-warning-amber-900">Remove the selected assignment(s) from this program? Participant records are kept. If check-in, code letters, marks, or results exist, the server will block removal and preserve the history.</Text>
              <View className="mt-2 flex-row gap-2"><SsfButton label="Keep assignments" variant="outline" size="sm" onPress={() => setConfirmDeselect(false)} disabled={saving}/><SsfButton label={saving ? 'Deselecting…' : 'Confirm deselect'} size="sm" onPress={deselectSelected} disabled={saving || !selectedIds.length} className="bg-core-danger-action-red-700"/></View>
            </> : <SsfButton label={`Deselect selected (${selectedIds.length})`} variant="outline" size="sm" onPress={() => setConfirmDeselect(true)} disabled={saving || !selectedIds.length} className="border-core-warning-soft-amber-300 bg-core-surface-white"/>}
          </View>}
          {cardModalMode === 'assign' && <>
            {activeCard?.kind === 'general_team' && selectedIds.length > 0 && generalSelectionError && <Text className="mt-2 font-poppins text-xs text-core-warning-amber-700">{generalSelectionError}</Text>}
          <View className="mt-3 flex-row flex-wrap gap-2"><SsfButton label={saving ? 'Adding…' : activeCard?.kind === 'general_team' ? 'Create team entry' : `Add selected (${selectedIds.length})`} onPress={addSelected} disabled={saving || registrationsUnavailable || !!participantsError || !!itemsError || !selectedIds.length || hasSelectionOverLimit || (activeCard?.kind === 'general_team' && (orgIds.size !== 1 || !generalSizeValid))}/><SsfButton label={saving ? 'Saving…' : cardComplete(activeCard?.item.id || '', activeCard?.category || '', activeCard?.kind || '') ? 'Reopen program' : 'Mark fully complete'} onPress={() => setComplete(!cardComplete(activeCard?.item.id || '', activeCard?.category || '', activeCard?.kind || ''))} disabled={saving || !!itemsError || !!statuses.error}/></View>
          </>}
        </View>
      </View>
    </Modal>
    {deletingEntry && festival && <GroupEntryDeleteDialog key={deletingEntry.id} entry={deletingEntry} festivalId={festival.id}
      onClose={() => setDeletingEntry(null)} onDeleted={() => { setDeletingEntry(null); setNotice('Group entry deleted. Students and team were kept.'); void invalidateProgramReads(); }} />}
    {editingEntry && (!detailQuery.isSuccess || detailQuery.isFetching) && <Modal visible transparent animationType="fade" onRequestClose={() => setEditingEntry(null)}><View className="flex-1 items-center justify-center bg-core-surface-strong-black/40 p-4"><View className="rounded-xl bg-core-surface-white p-4"><Text className="font-poppins text-sm text-ui-text">{detailQuery.error ? 'Could not load group participants.' : 'Loading group participants…'}</Text>{detailQuery.error ? <SsfButton label="Retry" onPress={() => { void detailQuery.refetch(); }} /> : <ActivityIndicator size="small" />}<SsfButton label="Close" variant="outline" onPress={() => setEditingEntry(null)} /></View></View></Modal>}
    {editingEntry && festival && detailQuery.isSuccess && !detailQuery.isFetching && <GroupRosterEditor key={editingEntry.id} entry={editingEntry} festivalId={festival.id}
      participants={participants as any[]} visibleOrganisationIds={visibleOrganisationIds} festivalCategories={festivalCategories}
      onClose={() => setEditingEntry(null)} onSaved={message => { setEditingEntry(null); setNotice(message); void invalidateProgramReads(); }} />}
    {showTeamProgress && festival && visibilityTenantId && user?.id && <TeamProgramProgressModal festivalId={festival.id} tenantId={visibilityTenantId} actorId={user.id} onClose={() => setShowTeamProgress(false)} />}
    <ProgramParticipantComparisonModal visible={showParticipantComparison} tenantId={visibilityTenantId} festivalId={festival?.id ?? null} onClose={() => setShowParticipantComparison(false)} />
    {festival && (
      <PaperResultEntryModal
        visible={!!paperResultTarget}
        festivalId={festival.id}
        item={paperResultTarget?.item ?? null}
        category={paperResultTarget?.category}
        onClose={() => setPaperResultTarget(null)}
        onSaved={(message) => {
          setPaperResultTarget(null);
          setNotice(message);
          void Promise.all([
            invalidateProgramReads(),
            queryClient.invalidateQueries({ queryKey: ['results'] }),
            queryClient.invalidateQueries({ queryKey: ['staged-program-results'] }),
            queryClient.invalidateQueries({ queryKey: ['schedules'] }),
            queryClient.invalidateQueries({ queryKey: ['leaderboard'] }),
            queryClient.invalidateQueries({ queryKey: ['admin-leaderboard'] }),
            queryClient.invalidateQueries({ queryKey: ['public-leaderboard'] }),
          ]);
        }}
      />
    )}
    {festival && (
      <ProgramLimitsEditorModal
        visible={!!limitsEditorItem}
        festivalId={festival.id}
        item={limitsEditorItem}
        onClose={() => setLimitsEditorItem(null)}
        onSaved={(updated) => {
          setLimitsEditorItem(null);
          setActiveCard((prev) =>
            prev && prev.item.id === updated.itemId
              ? {
                  ...prev,
                  item: {
                    ...prev.item,
                    max_participants_per_team: updated.maxParticipantsPerTeam,
                    ...(updated.groupMinMembers !== null ? { group_min_members: updated.groupMinMembers } : {}),
                    ...(updated.groupMaxMembers !== null ? { group_max_members: updated.groupMaxMembers } : {}),
                  },
                }
              : prev,
          );
          setNotice('Program limits saved to D1 SQL.');
          void Promise.all([
            invalidateProgramReads(),
            queryClient.invalidateQueries({ queryKey: ['items', festival.id] }),
            queryClient.invalidateQueries({ queryKey: adminTeamProgramProgressQueryKey(festival.id) }),
          ]);
        }}
      />
    )}
    <Modal visible={showSubstitutionQueue} transparent animationType="fade" onRequestClose={() => !reviewingSubstitutionId && setShowSubstitutionQueue(false)}>
      <View className="flex-1 items-center justify-center bg-core-surface-strong-black/40" style={{ justifyContent: isPhone ? 'flex-end' : 'center', padding: isPhone ? 8 : 24 }}>
        <View style={{ width: Math.max(0, Math.min(width - (isPhone ? 16 : 48), 760)), height: selectedSubstitutionItemId || substitutionSummaryQuery.data?.length ? Math.min(height * 0.82, 720) : undefined, maxHeight: Math.max(0, height - (isPhone ? 16 : 48)) }} className="min-h-0 rounded-2xl bg-core-surface-white p-4">
          <View className="mb-3 flex-row items-start gap-2">
            <View className="flex-1"><Text className="font-poppins-black text-lg text-ui-text">Substitution approvals</Text><Text className="mt-1 font-poppins text-xs text-ui-text-muted">Pending program requests · {pendingSubstitutionCount}</Text></View>
            {!isPhone && selectedSubstitutionItemId && substitutionRequestsQuery.data?.length ? <TouchableOpacity disabled={exportingSubstitutions} onPress={() => void exportCurrentSubstitutions()} className="min-h-10 flex-row items-center justify-center gap-1.5 rounded-lg border border-ui-border px-3"><Download size={15} color={coreColor('#334155', 'text')}/><Text className="font-poppins-bold text-xs text-ui-text">{exportingSubstitutions ? 'Preparing…' : 'Export PDF'}</Text></TouchableOpacity> : null}
            <TouchableOpacity onPress={() => !reviewingSubstitutionId && setShowSubstitutionQueue(false)} accessibilityRole="button" accessibilityLabel="Close substitution approvals" className="min-h-10 min-w-10 items-center justify-center"><X size={19} color={coreColor('#475569', 'text')}/></TouchableOpacity>
          </View>
          {isPhone && selectedSubstitutionItemId && substitutionRequestsQuery.data?.length ? <TouchableOpacity disabled={exportingSubstitutions} onPress={() => void exportCurrentSubstitutions()} className="mb-2 min-h-10 flex-row items-center justify-center gap-1.5 rounded-lg border border-ui-border px-3"><Download size={15} color={coreColor('#334155', 'text')}/><Text className="font-poppins-bold text-xs text-ui-text">{exportingSubstitutions ? 'Preparing…' : 'Export PDF'}</Text></TouchableOpacity> : null}
          {selectedSubstitutionItemId ? <>
            <TouchableOpacity accessibilityRole="button" onPress={() => { setSelectedSubstitutionItemId(null); setSubstitutionReviewError(''); }} className="mb-2 min-h-10 self-start justify-center rounded-lg border border-ui-border px-3"><Text className="font-poppins-bold text-xs text-ui-text">Back to programs</Text></TouchableOpacity>
            <Text className="mb-2 font-poppins-bold text-sm text-ui-text">{substitutionSummaryQuery.data?.find((row) => row.item_id === selectedSubstitutionItemId)?.item_name || 'Program requests'}</Text>
            {substitutionRequestsQuery.isLoading || substitutionRequestsQuery.isFetching ? <View className="items-center py-8"><ActivityIndicator/><Text className="mt-2 font-poppins text-xs text-ui-text-muted">Loading requests…</Text></View>
              : substitutionRequestsQuery.error ? <View className="gap-2 py-4"><Text className="font-poppins text-sm text-core-danger-red-700">Could not load requests: {substitutionRequestsQuery.error.message}</Text><SsfButton label="Retry requests" variant="outline" size="sm" onPress={() => { void substitutionRequestsQuery.refetch(); }}/></View>
                : substitutionRequestsQuery.data?.length ? <ScrollView className="min-h-0 flex-1" contentContainerStyle={{ gap: 8, paddingBottom: 8 }} keyboardShouldPersistTaps="handled">
                  {substitutionRequestsQuery.data.map((request) => <View key={request.request_id} className="rounded-xl border border-ui-border bg-core-surface-white p-3">
                    <View className="flex-row items-start justify-between gap-2"><View className="flex-1"><Text className="font-poppins-bold text-sm text-ui-text">{request.team_name}</Text><Text className="mt-1 font-poppins text-[11px] text-ui-text-muted">{request.item_code || request.item_name} · Requested {new Date(request.requested_at).toLocaleString()}</Text></View><View className="rounded-full bg-core-warning-soft-amber-100 px-2 py-1"><Text className="font-poppins-bold text-[10px] text-core-warning-amber-800">Pending</Text></View></View>
                    <View className={`mt-3 gap-2 ${isPhone ? 'flex-col items-stretch' : 'flex-row flex-wrap items-center'}`}><View className={`min-w-0 rounded-lg bg-core-surface-muted-slate-100 p-2 ${isPhone ? '' : 'flex-1'}`}><Text className="font-poppins text-[10px] text-ui-text-muted">Replace</Text><Text className="font-poppins-bold text-xs text-ui-text">{request.old_participant_name} · Chest {request.old_chest_number || '—'}</Text></View>{!isPhone ? <Text className="font-poppins-bold text-sm text-ui-text-muted">→</Text> : null}<View className={`min-w-0 rounded-lg bg-core-surface-muted-slate-100 p-2 ${isPhone ? '' : 'flex-1'}`}><Text className="font-poppins text-[10px] text-ui-text-muted">With</Text><Text className="font-poppins-bold text-xs text-ui-text">{request.new_participant_name} · Chest {request.new_chest_number || '—'}</Text></View></View>
                    <View className="mt-2 rounded-lg border border-ui-border p-2"><Text className="font-poppins-bold text-[10px] text-ui-text-muted">TEAM LEADER REASON</Text><Text className="mt-1 font-poppins text-xs leading-5 text-ui-text">{request.reason}</Text></View>
                    <View className={`mt-3 gap-2 ${isPhone ? 'flex-col' : 'flex-row flex-wrap justify-end'}`}><TouchableOpacity disabled={!!reviewingSubstitutionId} onPress={() => { setRejectingSubstitutionId(request.request_id); setSubstitutionAdminReason(''); setSubstitutionReviewError(''); }} className="min-h-10 items-center justify-center rounded-lg border border-core-danger-soft-red-200 px-3"><Text className="font-poppins-bold text-xs text-core-danger-red-700">Reject</Text></TouchableOpacity><TouchableOpacity disabled={!!reviewingSubstitutionId} onPress={() => void reviewSubstitution(request.request_id, 'approve')} className="min-h-10 items-center justify-center rounded-lg bg-button-primary px-3"><Text className="font-poppins-bold text-xs text-button-foreground">{reviewingSubstitutionId === request.request_id ? 'Approving…' : 'Approve substitution'}</Text></TouchableOpacity></View>
                  </View>)}
                </ScrollView> : <Text className="py-8 text-center font-poppins text-sm text-ui-text-muted">No pending requests for this program.</Text>}
          </> : substitutionSummaryQuery.isLoading || substitutionSummaryQuery.isFetching ? <View className="items-center py-8"><ActivityIndicator/><Text className="mt-2 font-poppins text-xs text-ui-text-muted">Loading programs…</Text></View>
            : substitutionSummaryQuery.error ? <View className="gap-2 py-4"><Text className="font-poppins text-sm text-core-danger-red-700">Could not load pending programs: {substitutionSummaryQuery.error.message}</Text><SsfButton label="Retry queue" variant="outline" size="sm" onPress={() => { void substitutionSummaryQuery.refetch(); }}/></View>
              : substitutionSummaryQuery.data?.length ? <ScrollView className="min-h-0 flex-1" contentContainerStyle={{ gap: 7, paddingBottom: 8 }}>
                {substitutionSummaryQuery.data.map((row) => <TouchableOpacity key={row.item_id} accessibilityRole="button" onPress={() => { setSelectedSubstitutionItemId(row.item_id); setSubstitutionReviewError(''); }} className="min-h-14 flex-row items-center justify-between gap-3 rounded-xl border border-ui-border bg-core-surface-white px-3 py-2"><View className="flex-1"><Text className="font-poppins-bold text-sm text-ui-text">{row.item_name}</Text><Text className="mt-1 font-poppins text-[11px] text-ui-text-muted">{row.item_code || 'Program'}</Text></View><View className="min-w-8 items-center rounded-full bg-core-warning-soft-amber-100 px-2 py-1"><Text className="font-poppins-bold text-xs text-core-warning-amber-800">{row.request_count}</Text></View></TouchableOpacity>)}
              </ScrollView> : <Text className="py-8 text-center font-poppins text-sm text-ui-text-muted">There are no pending substitution requests.</Text>}
          {!!substitutionReviewError ? <Text className="mt-2 font-poppins text-xs text-core-danger-red-700">{substitutionReviewError}</Text> : null}
          {rejectingSubstitutionId ? <View className="absolute inset-0 items-center justify-center rounded-2xl bg-core-surface-strong-black/40 p-4">
            <View className="w-full max-w-md rounded-xl bg-core-surface-white p-4">
              <Text className="font-poppins-bold text-base text-ui-text">Reject substitution?</Text><Text className="mt-1 font-poppins text-xs leading-5 text-ui-text-muted">Enter the reason. The Admin reason will be kept with the request history.</Text>
              <TextInput value={substitutionAdminReason} onChangeText={setSubstitutionAdminReason} placeholder="Rejection reason (required)" multiline maxLength={1000} textAlignVertical="top" className="mt-3 min-h-24 rounded-lg border border-ui-border p-3 font-poppins text-sm text-ui-text" />
              <View className="mt-3 flex-row justify-end gap-2"><SsfButton label="Cancel" variant="outline" size="sm" onPress={() => { setRejectingSubstitutionId(null); setSubstitutionReviewError(''); }} disabled={!!reviewingSubstitutionId}/><SsfButton label={reviewingSubstitutionId ? 'Rejecting…' : 'Confirm rejection'} size="sm" onPress={() => void reviewSubstitution(rejectingSubstitutionId, 'reject', substitutionAdminReason)} disabled={!!reviewingSubstitutionId || !substitutionAdminReason.trim()} className="bg-core-danger-action-red-700"/></View>
            </View>
          </View> : null}
        </View>
      </View>
    </Modal>
  </View>;
}
