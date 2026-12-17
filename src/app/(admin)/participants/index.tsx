import { coreColor } from '@/constants/coreTheme';
import { ui } from '@/constants/designSystem';
import React, { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCodeLetterUpdates } from '../../../core/hooks/useCodeLetterUpdates';
import { AdminParticipantFilters, loadAdminParticipantCategories, loadAdminParticipantPage, loadAllAdminParticipants, loadAdminExportTeams, loadAdminExportRegistrations, loadAdminTeamExportRegistrations, loadAdminExportGroupMembers, loadAdminExportPeople } from '../../../services/adminParticipantListService';
import { View, Text, ScrollView, TouchableOpacity, Pressable, ActivityIndicator, Alert, Platform, TextInput, useWindowDimensions } from 'react-native';
import { Modal } from '@/components/ui/CoreModal';
import { participantService } from '@/services/participantService';
import { apiClient } from '@/core/config/apiClient';
import { useRouter } from 'expo-router';
import { SsfCard } from '../../../components/ui/SsfCard';
import { getPortalCardAccent, getPortalCardColumns, getPortalCardWidth, PORTAL_CARD_GAP } from '../../../components/admin/portalCardLayout';
import { useParticipants } from '../../../core/hooks/useParticipants';
import { useAuthStore } from '../../../core/store/authStore';
import { useFestival } from '../../../core/hooks/useFestival';
import { useFestivalCategories } from '../../../core/hooks/useFestivalCategories';
import { UserPlus, ChevronRight, Upload, CheckSquare, Square, X, Search, FileDown, CheckCircle, Trash2, RotateCcw } from 'lucide-react-native';
import Animated, { FadeInUp } from 'react-native-reanimated';
import { SsfSelectMenu } from '../../../components/ui/SsfSelectMenu';
import { SsfTableSkeleton } from '../../../components/ui/SsfSkeleton';
import { ParticipantExportModal, ParticipantExportKind, ExportChoice } from '@/components/participants/ParticipantExportModal';
import { AdminBulkAddParticipantsModal } from '@/components/participants/AdminBulkAddParticipantsModal';
import type { ExportAssignment, ExportItem, ExportParticipant, ExportSort } from '@/services/participantExportService';
import { formatParticipantTeamName } from '../../../core/utils/resolveAssignableOrganisations';
import {
  WorkOsBoardHeader,
  WorkOsGroup,
  WorkOsSlideOverDrawer,
  WorkOsStatusCell,
  WorkOsSummaryBar,
} from '@/components/ui/WorkOsBoard';

type CompactFilterProps = {
  label: string;
  items: (string | { id: string; label: string })[];
  selectedValue: string;
  onSelect: (value: string) => void;
  width: number;
  searchable?: boolean;
  autoFocusSearch?: boolean;
  keepInViewport?: boolean;
};

function CompactFilter({ label, items, selectedValue, onSelect, width, searchable, autoFocusSearch, keepInViewport }: CompactFilterProps) {
  return (
    <SsfSelectMenu
      value={selectedValue}
      onValueChange={onSelect}
      accessibilityLabel={`Filter by ${label}`}
      width={width}
      compact
      active={selectedValue !== 'All'}
      searchable={searchable}
      autoFocusSearch={autoFocusSearch}
      keepInViewport={keepInViewport}
      options={items.map((item) => ({
        label: typeof item === 'string'
          ? (item === 'All' ? `${label}: All` : `${label}: ${item}`)
          : (item.id === 'All' ? `${label}: All` : item.label),
        value: typeof item === 'string' ? item : item.id,
      }))}
    />
  );
}

export default function ParticipantsList() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const tenantId = useAuthStore(state => state.tenant_id);
  const userId = useAuthStore(state => state.user?.id);
  const currentSelectionScope = `${tenantId ?? 'no-tenant'}:${userId ?? 'no-user'}`;
  const [selectionScope, setSelectionScope] = useState(currentSelectionScope);
  const { width } = useWindowDimensions();
  const [cardsWidth, setCardsWidth] = useState(0);
  const [isBulkAddOpen, setIsBulkAddOpen] = useState(false);
  const [viewMode, setViewMode] = useState<'table' | 'kanban' | 'cards'>('table');
  const isCompactParticipantLayout = width < 1200;
  const isCardLayout = width >= 768;
  const cardsAvailableWidth = cardsWidth || width - 32;
  const cardColumns = getPortalCardColumns(cardsAvailableWidth);
  const cardWidth = getPortalCardWidth(cardsAvailableWidth, cardColumns, Platform.OS === 'web');
  const phoneFilterWidth = width < 640
    ? Math.max(120, Math.floor((width - 32) / 2))
    : width < 1200
      ? Math.floor((width - 52) / 3)
      : undefined;
  const { useActiveFestival } = useFestival();
  const { data: activeFestival, isLoading: festivalLoading, isError: festivalError } = useActiveFestival();
  useCodeLetterUpdates(activeFestival?.id ? `festival:${activeFestival.id}` : null, () => queryClient.invalidateQueries({ queryKey: ['participants', 'admin-page'] }), undefined, true, false);
  const isCollegeFest = activeFestival?.festival_template === 'college_fest';
  const { data: festivalCategories = [] } = useFestivalCategories(isCollegeFest ? activeFestival?.id : undefined, true);
  const { useItems } = useFestival();
  const { data: activeItems = [], isLoading: isLoadingItems } = useItems(activeFestival?.id);
  const [isExporting, setIsExporting] = useState(false);
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [exportKind, setExportKind] = useState<ParticipantExportKind>('item_verification');
  const [exportTeamId, setExportTeamId] = useState('');
  const [exportItemId, setExportItemId] = useState('');
  const [exportSort, setExportSort] = useState<ExportSort>('team');
  
  const {
    updateStatus,
    deleteMultiple,
    deleteParticipant,
    approveMultiple,
    isDeleting,
    isApprovingMultiple
  } = useParticipants(undefined, { loadList: false });

  // Filter State
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  useEffect(() => { const timer = setTimeout(() => setDebouncedSearch(searchQuery), 300); return () => clearTimeout(timer); }, [searchQuery]);
  const searchPending = searchQuery !== debouncedSearch;
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [selectedStatus, setSelectedStatus] = useState<string>('All');
  const [selectedGender, setSelectedGender] = useState<string>('All');
  const [page, setPage] = useState(0);
  const [isSelectingAll, setIsSelectingAll] = useState(false);
  const operationScope = useRef('');
  const categoryQuery = useQuery({
    queryKey: ['participants', 'admin-categories', tenantId, userId],
    queryFn: loadAdminParticipantCategories,
    enabled: !!userId && !festivalLoading && !festivalError && !isCollegeFest,
    retry: false,
  });

  const categories = isCollegeFest
    ? [
        'All',
        ...festivalCategories
          .filter((category) => category.code.toLowerCase() !== 'gn')
          .map((category) => ({ id: category.code, label: category.name })),
      ]
    : [
        'All',
        ...(categoryQuery.data ?? []),
      ];
  const statuses = ['All', 'Pending', 'Approved', 'Rejected'];
  const genders = ['All', 'Boys', 'Girls'];
  const filters: AdminParticipantFilters = {
    search: debouncedSearch, category: selectedCategory === 'All' ? null : selectedCategory,
    status: selectedStatus === 'All' ? null : selectedStatus,
    gender: selectedGender === 'All' ? null : selectedGender,
    festivalId: activeFestival?.id ?? null,
    itemId: null,
    competitionCategory: null,
  };
  const scopeKey = JSON.stringify([currentSelectionScope, filters, searchQuery]);
  operationScope.current = scopeKey;
  const pageQuery = useQuery({
    queryKey: ['participants', 'admin-page', tenantId, userId, filters, page],
    queryFn: ({ signal }) => loadAdminParticipantPage(filters, page, 50, signal),
    enabled: !!userId && !searchPending,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const filteredParticipants = pageQuery.data?.participants ?? [];
  const resultCount = pageQuery.data?.count ?? 0;
  const isLoadingList = searchPending || pageQuery.isLoading;
  const listError = pageQuery.error;
  const retryList = () => pageQuery.refetch();
  const retryCategories = () => categoryQuery.refetch();
  useEffect(() => { if (page > 0 && pageQuery.data && page * 50 >= pageQuery.data.count) setPage(Math.max(0, Math.ceil(pageQuery.data.count / 50) - 1)); }, [page, pageQuery.data]);


  // Bulk action state
  const [selectMode, setSelectMode] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; name: string } | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [programsTarget, setProgramsTarget] = useState<{ id: string; name: string } | null>(null);
  const programsQuery = useQuery({
    queryKey: ['participants', 'card-programs', tenantId, userId, activeFestival?.id, programsTarget?.id],
    enabled: !!programsTarget && !!userId,
    queryFn: () => participantService.getParticipantRegistrations<any>(programsTarget!.id),
  });
  const registrationIds = (programsQuery.data ?? []).map((registration: any) => registration.id as string);
  const publishedResultsQuery = useQuery({
    queryKey: ['participants', 'card-program-results', tenantId, userId, activeFestival?.id, programsTarget?.id, registrationIds],
    enabled: !!programsTarget && programsQuery.isSuccess && !!activeFestival?.id,
    queryFn: async () => {
      if (registrationIds.length === 0) return [];
      let query = apiClient.from('results')
        .select('registration_id,rank,grade,points_awarded,result_status')
        .eq('festival_id', activeFestival!.id)
        .eq('published', true)
        .in('registration_id', registrationIds);
      if (tenantId) query = query.eq('tenant_id', tenantId);
      const { data, error } = await query;
      if (error) throw error;
      return (data ?? []).filter((result: any) => result.result_status == null || result.result_status === 'published');
    },
  });
  const [selectedStatusById, setSelectedStatusById] = useState<Map<string, string>>(new Map());
  const selected = new Set(selectedStatusById.keys());
  const approvableSelectedIds = Array.from(selected).filter((id) => {
    const s = (selectedStatusById.get(id) || 'pending').toLowerCase();
    return s !== 'approved' && s !== 'active';
  });
  const selectionScopeIsCurrent = selectionScope === currentSelectionScope;
  const selectionScopeMatchesSession = () => {
    const currentAuth = useAuthStore.getState();
    return selectionScope === `${currentAuth.tenant_id ?? 'no-tenant'}:${currentAuth.user?.id ?? 'no-user'}`;
  };

  useEffect(() => {
    if (selectionScope === currentSelectionScope) return;
    setSelectedStatusById(new Map());
    setSelectMode(false);
    setIsExportOpen(false);
    setDeleteTarget(null);
    setProgramsTarget(null);
    setIsBulkAddOpen(false);
    setSelectionScope(currentSelectionScope);
  }, [currentSelectionScope, selectionScope]);
  useEffect(() => {
    setDeleteTarget(null);
    setProgramsTarget(null);
  }, [activeFestival?.id]);

  const processingBulk = isDeleting || isApprovingMultiple || isSelectingAll;

  const needsExportTeam = exportKind === 'slips' || exportKind === 'team_items';
  const exportTeamsQuery = useQuery({
    queryKey: ['participants', 'admin-export-teams', tenantId, userId, activeFestival?.id],
    queryFn: () => loadAdminExportTeams(activeFestival!.id, tenantId),
    enabled: isExportOpen && needsExportTeam && !!activeFestival?.id && !!userId,
  });
  const exportTeams: ExportChoice[] = exportTeamsQuery.data ?? [];
  useEffect(() => {
    if (isExportOpen && needsExportTeam && exportTeamsQuery.data && exportTeamId && !exportTeamsQuery.data.some(team => team.id === exportTeamId)) {
      setExportTeamId('');
    }
  }, [isExportOpen, needsExportTeam, exportTeamsQuery.data, exportTeamId]);
  const exportItems: ExportChoice[] = (activeItems as any[])
    .filter((item: any) => item?.id)
    .map((item: any) => ({ id: item.id, label: item.item_code ? `${item.item_code} · ${item.item_name_en || item.item_name_ml || 'Unnamed item'}${item.category_codes?.length ? ` · ${item.category_codes.join(', ')}` : ''}` : item.item_name_en || item.item_name_ml || 'Unnamed item' }))
    .sort((a, b) => a.label.localeCompare(b.label));

  const teamReportItemsQuery = useQuery({
    queryKey: ['participants', 'team-report-items', tenantId, userId, activeFestival?.id, exportTeamId],
    enabled: isExportOpen && exportKind === 'team_items' && !!activeFestival?.id && !!exportTeamId && !!userId,
    queryFn: async () => {
      const people = await loadAdminExportPeople(activeFestival!.id, exportTeamId, null);
      const ids = people.map((person: any) => person.id);
      const registrations = await loadAdminTeamExportRegistrations(activeFestival!.id, exportTeamId, ids);
      const active = registrations.filter((row: any) => !['rejected', 'cancelled', 'canceled'].includes(String(row.status ?? '').toLowerCase()));
      const members = await loadAdminExportGroupMembers(active, ids);
      const groupIds = new Set(members.map((member: any) => member.registration_id));
      const personIds = new Set(ids);
      return new Set(active.filter((row: any) => row.participant_id ? personIds.has(row.participant_id) : groupIds.has(row.id)).map((row: any) => row.item_id));
    },
  });

  const openExport = () => {
    if (isExporting || !selectionScopeMatchesSession()) return;
    if (!exportItemId && exportItems[0]) setExportItemId(exportItems[0].id);
    setExportTeamId('');
    setIsExportOpen(true);
  };

  const runExport = async (selectedTeamItemIds: string[]) => {
    try {
      if (searchPending || pageQuery.isFetching) throw new Error('Wait for the current search to finish before exporting.');
      if (!selectionScopeMatchesSession()) throw new Error('Session changed. Please retry the export.');
      const exportScope = scopeKey;
      setIsExporting(true);
      const { downloadItemVerificationPdf, downloadParticipantsCsv, downloadTeamItemParticipantsPdf, downloadTeamParticipantSlipsPdf } = await import('@/services/participantExportService');
      if (exportKind === 'csv') {
        const csvParticipants = await loadAllAdminParticipants(filters);
        if (exportScope !== operationScope.current || !selectionScopeMatchesSession()) throw new Error('Filters or session changed. Please retry the export.');
        await downloadParticipantsCsv(csvParticipants.map((participant: any): ExportParticipant => ({
          id: participant.id, name: participant.name, chest_number: participant.chest_number,
          organisation_id: participant.organisation_id, organisation_name: participant.organisations?.name || participant.org_name || undefined,
          category_code: participant.category_code, gender: participant.gender, age: participant.age,
          status: participant.status, created_at: participant.created_at, registered_by: participant.registered_by,
        })));
        setIsExportOpen(false);
        return;
      }
      if (!activeFestival?.id) throw new Error('Select an active festival before exporting.');
      const selectedTeam = needsExportTeam ? exportTeams.find((candidate) => candidate.id === exportTeamId) : null;
      if (needsExportTeam && !selectedTeam) throw new Error('Select a team to export.');
      const selectedItem = exportKind === 'item_verification' ? (activeItems as any[]).find((candidate) => candidate.id === exportItemId) : null;
      if (exportKind === 'item_verification' && !selectedItem) throw new Error('Select an item to export.');
      const itemRecords: ExportItem[] = (activeItems as any[]).map((item: any) => ({
        id: item.id, item_code: item.item_code, item_name_en: item.item_name_en,
        item_name_ml: item.item_name_ml, category_codes: item.category_codes,
        participation_type: item.participation_type,
      }));
      const teamPeople = selectedTeam ? await loadAdminExportPeople(activeFestival.id, selectedTeam.id, null) : null;
      const festivalRegistrations = selectedTeam
        ? await loadAdminTeamExportRegistrations(activeFestival.id, selectedTeam.id, teamPeople!.map((person: any) => person.id))
        : await loadAdminExportRegistrations(activeFestival.id, selectedItem?.id ?? null);
      const groupMembers = await loadAdminExportGroupMembers(festivalRegistrations, teamPeople?.map((person: any) => person.id));
      const participantIds = selectedItem ? Array.from(new Set([
        ...festivalRegistrations.map((registration: any) => registration.participant_id).filter(Boolean),
        ...groupMembers.map((member) => member.participant_id).filter(Boolean),
      ])) as string[] : null;
      const exportPeople = teamPeople ?? await loadAdminExportPeople(activeFestival.id, null, participantIds);
      if (exportScope !== operationScope.current || !selectionScopeMatchesSession()) throw new Error('Filters or session changed. Please retry the export.');
      const people: ExportParticipant[] = exportPeople.map((participant: any) => ({
        id: participant.id, name: participant.name, chest_number: participant.chest_number,
        organisation_id: participant.organisation_id, organisation_name: participant.organisations?.name || participant.org_name || undefined,
        category_code: participant.category_code, gender: participant.gender, age: participant.age,
        status: participant.status, created_at: participant.created_at, registered_by: participant.registered_by,
      }));
      const membersByRegistration = new Map<string, string[]>();
      groupMembers.forEach(({ registration_id, participant_id }) => membersByRegistration.set(registration_id, [
        ...(membersByRegistration.get(registration_id) ?? []), participant_id,
      ]));
      const personById = new Map(people.map((person) => [person.id, person]));
      const assignments: ExportAssignment[] = (festivalRegistrations as any[]).flatMap((registration) => {
        if (!registration.item_id) return [];
        const personIds: string[] = registration.participant_id
          ? [registration.participant_id]
          : membersByRegistration.get(registration.id) ?? [];
        return personIds.map((participantId) => ({
          registration_id: registration.id, participant_id: participantId, item_id: registration.item_id,
          registration_status: registration.status, is_verified: registration.is_verified,
          organisation_id: registration.organisation_id || personById.get(participantId)?.organisation_id,
          organisation_name: personById.get(participantId)?.organisation_name,
        }));
      });

      if (exportKind === 'item_verification') {
        const item = itemRecords.find((candidate) => candidate.id === exportItemId);
        if (!item) throw new Error('Select an item to export.');
        downloadItemVerificationPdf({ festivalName: activeFestival.custom_name || `Festival ${activeFestival.festival_year}`, item, participants: people, assignments, sortBy: exportSort });
      } else {
        const team = selectedTeam;
        if (!team) throw new Error('Select a team to export.');
        const teamPeople = people.filter((person) => person.organisation_id === team.id);
        const teamAssignments = assignments.filter((assignment) => assignment.organisation_id === team.id);
        if (exportKind === 'slips') downloadTeamParticipantSlipsPdf({ teamName: team.label, participants: teamPeople, items: itemRecords, assignments: teamAssignments });
        else downloadTeamItemParticipantsPdf({ selectedItemIds: selectedTeamItemIds, teamName: team.label, teamId: team.id, participants: teamPeople, items: itemRecords, assignments: teamAssignments });
      }
      setIsExportOpen(false);
    } catch (error: any) {
      if (Platform.OS === 'web') window.alert(error?.message || 'Unable to create the export.');
      else Alert.alert('Export unavailable', error?.message || 'Unable to create the export.');
    } finally {
      setIsExporting(false);
    }
  };

  const updateSingleStatus = async (id: string, newStatus: string) => {
    try {
      await updateStatus({ id, status: newStatus as any, reason: null });
      setSelectedStatusById((prev) => {
        if (!prev.has(id)) return prev;
        const next = new Map(prev);
        next.set(id, newStatus);
        return next;
      });
    } catch (error: any) {
      if (Platform.OS === 'web') window.alert('Status update failed: ' + error.message);
      else Alert.alert('Error', error.message);
    }
  };

  const promptStatusChange = (p: any) => {
    if (Platform.OS === 'web') {
      const newStatus = window.prompt(`Update status for ${p.name} (pending/approved/rejected):`, p.status || 'pending');
      if (newStatus && ['pending', 'approved', 'rejected'].includes(newStatus.toLowerCase())) {
        updateSingleStatus(p.id, newStatus.toLowerCase());
      }
    } else {
      Alert.alert('Update Status', `Select new status for ${p.name}`, [
        { text: 'Pending', onPress: () => updateSingleStatus(p.id, 'pending') },
        { text: 'Approve', onPress: () => updateSingleStatus(p.id, 'approved') },
        { text: 'Reject', onPress: () => updateSingleStatus(p.id, 'rejected'), style: 'destructive' },
        { text: 'Cancel', style: 'cancel' }
      ]);
    }
  };

  const getStatusColor = (status: string) => {
    switch ((status || 'pending').toLowerCase()) {
      case 'approved':
      case 'active':
        return { bg: 'bg-core-success-soft-green-100', text: 'text-core-success-green-700', border: 'border-core-success-soft-green-200' };
      case 'rejected': return { bg: 'bg-core-danger-soft-red-100', text: 'text-core-danger-red-700', border: 'border-core-danger-soft-red-200' };
      default: return { bg: 'bg-core-warning-soft-yellow-100', text: 'text-core-warning-yellow-700', border: 'border-core-warning-soft-yellow-200' };
    }
  };

  const toggleSelectMode = () => {
    if (isSelectingAll) return;
    setSelectMode(prev => !prev);
    setSelectedStatusById(new Map());
  };

  const toggleSelect = (id: string, status: string | null | undefined) => {
    if (isSelectingAll) return;
    setSelectedStatusById((prev) => {
      const next = new Map(prev);
      if (prev.has(id)) next.delete(id);
      else next.set(id, status || 'pending');
      return next;
    });
  };

  const selectAll = async () => {
    const scope = scopeKey;
    setIsSelectingAll(true);
    try {
      const rows = await loadAllAdminParticipants(filters, false, 'id,status');
      if (scope === operationScope.current && selectionScopeMatchesSession()) {
        setSelectedStatusById(new Map(rows.map((p: any) => [p.id, p.status || 'pending'])));
      }
    } catch (error: any) {
      if (Platform.OS === 'web') window.alert(error?.message || 'Unable to select all participants.');
      else Alert.alert('Selection unavailable', error?.message || 'Unable to select all participants.');
    } finally { setIsSelectingAll(false); }
  };

  const bulkUpdateAction = async (action: 'delete' | 'approve') => {
    if (listError || isLoadingList || pageQuery.isFetching || processingBulk || !selectionScopeMatchesSession()) return;
    const ids = action === 'approve' ? approvableSelectedIds : Array.from(selected);
    if (ids.length === 0) return;
    try {
      if (action === 'delete') {
        await deleteMultiple(ids);
      } else {
        await approveMultiple(ids);
      }
      setSelectedStatusById(new Map());
      setSelectMode(false);
    } catch (error: any) {
      if (Platform.OS === 'web') window.alert('Action failed: ' + error.message);
      else Alert.alert('Error', error.message);
    }
  };

  const confirmBulkAction = (action: 'delete' | 'approve') => {
    if (listError || isLoadingList || pageQuery.isFetching || processingBulk || !selectionScopeMatchesSession() || (action === 'approve' ? approvableSelectedIds.length === 0 : selected.size === 0)) return;
    const msg = action === 'delete'
      ? `Delete ${selected.size} selected participant(s)? This cannot be undone.`
      : `Approve ${approvableSelectedIds.length} selected participant(s)?`;

    if (Platform.OS === 'web') {
      if (window.confirm(msg)) bulkUpdateAction(action);
    } else {
      Alert.alert('Confirm', msg, [
        { text: 'Cancel', style: 'cancel' },
        { text: action === 'delete' ? 'Delete' : 'Approve', style: action === 'delete' ? 'destructive' : 'default', onPress: () => bulkUpdateAction(action) },
      ]);
    }
  };

  const hasActiveFilters = selectedCategory !== 'All' || selectedStatus !== 'All' || selectedGender !== 'All';

  const clearFilters = () => {
    setPage(0);
    setSelectedCategory('All');
    setSelectedStatus('All');
    setSelectedGender('All');
  };

  const approvedParticipants = filteredParticipants.filter((p: any) => {
    const s = (p.status || 'pending').toLowerCase();
    return s === 'approved' || s === 'active';
  });
  const pendingParticipants = filteredParticipants.filter((p: any) => {
    const s = (p.status || 'pending').toLowerCase();
    return s !== 'approved' && s !== 'active' && s !== 'rejected';
  });
  const rejectedParticipants = filteredParticipants.filter((p: any) => (p.status || 'pending').toLowerCase() === 'rejected');

  const summarySegments = [
    { label: 'Approved', count: approvedParticipants.length, color: '#0C8B69' },
    { label: 'Pending', count: pendingParticipants.length, color: '#F2A723' },
    { label: 'Rejected', count: rejectedParticipants.length, color: '#E85A28' },
  ];

  const renderTableGroup = (title: string, accentColor: string, groupItems: any[], groupId: string) => (
    <WorkOsGroup
      key={groupId}
      groupId={groupId}
      title={title}
      accentColor={accentColor}
      count={groupItems.length}
      columns={width >= 768 ? [
        { label: 'Participant', flex: 2.1 },
        { label: 'Chest No', width: 100 },
        { label: 'Category', width: 92 },
        { label: 'Team', flex: 1.3 },
        { label: 'Status', width: 122, align: 'center' },
        { label: 'Actions', width: 170, align: 'right' },
      ] : undefined}
      summarySegments={[
        { label: title, count: groupItems.length, color: accentColor },
      ]}
    >
      {groupItems.map((p: any, idx: number) => {
        const isSelected = selected.has(p.id);
        const statusRaw = (p.status || 'Pending').toString();
        const statusNorm = statusRaw.toLowerCase();
        const statusColor = (statusNorm === 'approved' || statusNorm === 'active') ? 'green' : statusNorm === 'rejected' ? 'red' : 'amber';
        return (
          <TouchableOpacity
            key={p.id}
            testID={`participant-row-${p.id}`}
            accessibilityRole="button"
            accessibilityLabel={`${selectMode ? 'Select' : 'Open'} ${p.name}`}
            onPress={() => selectMode ? toggleSelect(p.id, p.status) : router.push(`/(admin)/participants/${p.id}`)}
            onLongPress={() => { if (!selectMode) setSelectMode(true); toggleSelect(p.id, p.status); }}
            {...(Platform.OS === 'web' ? ({ className: 'workos-row' } as any) : {})}
            style={{
              flexDirection: width >= 768 ? 'row' : 'column',
              alignItems: width >= 768 ? 'center' : 'flex-start',
              paddingHorizontal: 16,
              paddingVertical: 12,
              minHeight: 56,
              borderTopWidth: idx === 0 ? 0 : 1,
              borderTopColor: 'rgba(0, 0, 0, 0.06)',
              backgroundColor: isSelected ? '#E8F2FF' : '#FFFFFF',
              gap: width >= 768 ? 0 : 8,
            }}
          >
            <View style={{ flex: 2.1, flexDirection: 'row', alignItems: 'center', gap: 11, paddingHorizontal: width >= 768 ? 6 : 0, minWidth: 0 }}>
              {selectMode && (
                <View>
                  {isSelected ? <CheckSquare size={18} color="#007AFF" /> : <Square size={18} color="#86868B" />}
                </View>
              )}
              <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: '#E8F2FF', alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 11.5, color: '#007AFF' }}>
                  {(p.name || 'P').slice(0, 2).toUpperCase()}
                </Text>
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text numberOfLines={1} style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 14, color: '#1D1D1F' }}>
                  {p.name || 'Participant'}
                </Text>
                <Text numberOfLines={1} style={{ fontFamily: 'Outfit_400Regular', fontSize: 11.5, color: '#6E6E73' }}>
                  {p.gender ? (p.gender === 'boys' ? 'Boys' : p.gender === 'girls' ? 'Girls' : p.gender) : '—'}
                </Text>
              </View>
            </View>

            <View style={{ width: width >= 768 ? 100 : undefined, paddingHorizontal: width >= 768 ? 6 : 0 }}>
              <View style={{ alignSelf: 'flex-start', paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999, backgroundColor: '#EFEFF4' }}>
                <Text
                  style={{
                    fontFamily: 'Outfit_600SemiBold',
                    fontSize: 12,
                    color: '#1D1D1F',
                    ...(Platform.OS === 'web' ? ({ fontVariantNumeric: 'tabular-nums' } as any) : {}),
                  }}
                >
                  {p.chest_number ? `#${p.chest_number}` : '—'}
                </Text>
              </View>
            </View>

            <View style={{ width: width >= 768 ? 92 : undefined, paddingHorizontal: width >= 768 ? 6 : 0 }}>
              <Text numberOfLines={1} style={{ fontFamily: 'Outfit_500Medium', fontSize: 12.5, color: '#1D1D1F' }}>
                {p.category_code || '—'}
              </Text>
            </View>

            <View style={{ flex: 1.3, paddingHorizontal: width >= 768 ? 6 : 0, minWidth: 0 }}>
              <Text numberOfLines={1} style={{ fontFamily: 'Outfit_400Regular', fontSize: 12.5, color: '#6E6E73' }}>
                {formatParticipantTeamName(p)}
              </Text>
            </View>

            <View style={{ width: width >= 768 ? 122 : undefined, paddingHorizontal: width >= 768 ? 6 : 0, alignItems: width >= 768 ? 'center' : 'flex-start' }}>
              <WorkOsStatusCell
                label={statusRaw.charAt(0).toUpperCase() + statusRaw.slice(1)}
                color={statusColor}
                onPress={selectMode ? undefined : () => promptStatusChange(p)}
              />
            </View>

            {!selectMode && (
              <View style={{ width: width >= 768 ? 170 : undefined, paddingHorizontal: width >= 768 ? 6 : 0, flexDirection: 'row', justifyContent: 'flex-end', gap: 6 }}>
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel={`Programs for ${p.name}`}
                  onPress={(e) => { e.stopPropagation(); setProgramsTarget({ id: p.id, name: p.name }); }}
                  style={{ paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: '#007AFF' }}
                >
                  <Text style={{ color: '#FFFFFF', fontFamily: 'Outfit_600SemiBold', fontSize: 11.5 }}>Programs</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel={`Delete ${p.name}`}
                  onPress={(e) => { e.stopPropagation(); setDeleteError(null); setDeleteTarget({ id: p.id, name: p.name }); }}
                  style={{ width: 30, height: 28, borderRadius: 999, backgroundColor: '#FDECE6', alignItems: 'center', justifyContent: 'center' }}
                >
                  <Trash2 size={13} color="#C83E14" />
                </TouchableOpacity>
              </View>
            )}
          </TouchableOpacity>
        );
      })}
    </WorkOsGroup>
  );

  return (
    <ScrollView className="flex-1 bg-ssf-bg" contentContainerStyle={{ paddingBottom: 32 }}>
      <WorkOsBoardHeader
        boardId="participants-board"
        title="Participants"
        description={listError ? 'Participants unavailable' : `${resultCount.toLocaleString()} participants across teams and categories`}
        views={[
          { id: 'table', label: 'Table', icon: 'table' },
          { id: 'kanban', label: 'Status Board', icon: 'kanban' },
          { id: 'cards', label: 'Cards', icon: 'cards' },
        ]}
        activeView={viewMode}
        onViewChange={(v) => setViewMode(v as any)}
        searchQuery={searchQuery}
        onSearchChange={(value) => { setPage(0); setSearchQuery(value); }}
        searchPlaceholder="Search by name or chest number..."
        searchInputId="participants-search-input"
        primaryActionLabel="Add Participant"
        primaryActionId="participants-add-btn"
        onPrimaryAction={() => router.push('/(admin)/participants/add')}
        secondaryActions={
          <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
            {!selectMode && (
              <TouchableOpacity
                testID="participants-select-multiple-btn"
                onPress={toggleSelectMode}
                disabled={!!listError || !selectionScopeIsCurrent}
                style={{ height: 34, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: 'rgba(0,0,0,0.08)', backgroundColor: '#FFFFFF', flexDirection: 'row', alignItems: 'center', gap: 5 }}
              >
                <CheckSquare size={14} color="#007AFF" />
                <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 12, color: '#1D1D1F' }}>Select</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              testID="participants-numbers-btn"
              accessibilityRole="button"
              accessibilityLabel="Manage chest numbers"
              onPress={() => router.push('/(admin)/participants/chest-numbers')}
              style={{ height: 34, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: 'rgba(0,0,0,0.08)', backgroundColor: '#FFFFFF', justifyContent: 'center' }}
            >
              <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 12, color: '#1D1D1F' }}>Chest Numbers</Text>
            </TouchableOpacity>
            <TouchableOpacity
              testID="participants-cards-btn"
              accessibilityRole="button"
              accessibilityLabel="Print participant cards"
              onPress={() => router.push('/(admin)/participants/chest-cards' as any)}
              style={{ height: 34, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: 'rgba(0,0,0,0.08)', backgroundColor: '#FFFFFF', justifyContent: 'center' }}
            >
              <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 12, color: '#1D1D1F' }}>ID Cards</Text>
            </TouchableOpacity>
            <TouchableOpacity
              testID="participants-bulk-add-btn"
              accessibilityRole="button"
              accessibilityLabel="Add multiple participants"
              onPress={() => setIsBulkAddOpen(true)}
              style={{ height: 34, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: 'rgba(0,0,0,0.08)', backgroundColor: '#FFFFFF', flexDirection: 'row', alignItems: 'center', gap: 5 }}
            >
              <UserPlus size={14} color="#007AFF" />
              <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 12, color: '#1D1D1F' }}>Bulk Add</Text>
            </TouchableOpacity>
            <TouchableOpacity
              testID="participants-import-btn"
              accessibilityRole="button"
              accessibilityLabel="Import participants"
              onPress={() => router.push('/(admin)/participants/import')}
              style={{ height: 34, width: 34, borderRadius: 999, borderWidth: 1, borderColor: 'rgba(0,0,0,0.08)', backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' }}
            >
              <Upload size={14.5} color="#007AFF" />
            </TouchableOpacity>
            <TouchableOpacity
              testID="participants-export-btn"
              onPress={openExport}
              disabled={isExporting || isLoadingList || isLoadingItems || !!listError}
              accessibilityRole="button"
              accessibilityLabel="Export participants"
              style={{ height: 34, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: 'rgba(0,0,0,0.08)', backgroundColor: '#FFFFFF', flexDirection: 'row', alignItems: 'center', gap: 5, opacity: isLoadingList || isLoadingItems || listError ? 0.6 : 1 }}
            >
              <FileDown size={14} color="#007AFF" />
              <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 12, color: '#1D1D1F' }}>Export</Text>
            </TouchableOpacity>
          </View>
        }
        filterBar={
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
            <CompactFilter
              label="Category"
              items={categories}
              selectedValue={selectedCategory}
              onSelect={(value) => { setPage(0); setSelectedCategory(value); }}
              width={phoneFilterWidth ?? 148}
              searchable={false}
            />
            {!isCollegeFest && categoryQuery.isLoading && (
              <View accessibilityLabel="Loading categories" className="h-9 px-2 rounded-xl border border-ui-border bg-core-surface-white items-center justify-center">
                <ActivityIndicator size="small" color={ui.colors.primary} />
              </View>
            )}
            {!isCollegeFest && categoryQuery.isError && (
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Retry loading categories"
                disabled={categoryQuery.isFetching}
                onPress={() => { void retryCategories(); }}
                className="h-9 px-2 rounded-xl border border-ui-border bg-core-surface-white items-center justify-center"
              >
                <Text className="font-poppins-bold text-[10px] text-ui-text-muted">Retry categories</Text>
              </TouchableOpacity>
            )}
            <CompactFilter
              label="Status"
              items={statuses}
              selectedValue={selectedStatus}
              onSelect={(value) => { setPage(0); setSelectedStatus(value); }}
              width={phoneFilterWidth ?? 142}
            />
            <CompactFilter
              label="Gender"
              items={genders}
              selectedValue={selectedGender}
              onSelect={(value) => { setPage(0); setSelectedGender(value); }}
              width={phoneFilterWidth ?? 132}
            />
            {hasActiveFilters && (
              <TouchableOpacity
                onPress={clearFilters}
                style={{ height: 34, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: 'rgba(0,0,0,0.08)', backgroundColor: '#FFFFFF', flexDirection: 'row', alignItems: 'center', gap: 5 }}
              >
                <RotateCcw size={13} color="#6E6E73" />
                <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 11.5, color: '#6E6E73' }}>Reset</Text>
              </TouchableOpacity>
            )}
          </View>
        }
      />

      <View style={{ paddingHorizontal: width < 640 ? 12 : 24, paddingTop: 20, maxWidth: 1580, width: '100%', alignSelf: 'center' }}>
        {/* Bulk action bar */}
        {selectMode && (
          <View style={{ marginBottom: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#FFFFFF', paddingHorizontal: 16, paddingVertical: 11, borderWidth: 1, borderColor: '#007AFF', borderRadius: 16 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <TouchableOpacity onPress={toggleSelectMode} style={{ padding: 4 }}>
                <X size={18} color="#6E6E73" />
              </TouchableOpacity>
              <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 13.5, color: '#1D1D1F' }}>{selected.size} selected</Text>
              <TouchableOpacity onPress={selectAll} disabled={processingBulk || isLoadingList || pageQuery.isFetching || !!listError || !selectionScopeIsCurrent}>
                <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 12.5, color: '#007AFF' }}>Select All</Text>
              </TouchableOpacity>
            </View>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TouchableOpacity onPress={() => confirmBulkAction('delete')} disabled={processingBulk || selected.size === 0 || !!listError || !selectionScopeIsCurrent} style={{ padding: 8, borderRadius: 999, backgroundColor: selected.size > 0 ? '#FDECE6' : '#EFEFF4' }}>
                <Trash2 size={16} color={selected.size > 0 ? '#C83E14' : '#86868B'} />
              </TouchableOpacity>
              {approvableSelectedIds.length > 0 && (
                <TouchableOpacity onPress={() => confirmBulkAction('approve')} disabled={processingBulk || !!listError || !selectionScopeIsCurrent} style={{ flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 999, backgroundColor: '#0C8B69', paddingHorizontal: 14, paddingVertical: 7 }}>
                  {processingBulk ? <ActivityIndicator color="#FFFFFF" size="small" /> : <CheckCircle size={15} color="#FFFFFF" />}
                  <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 12, color: '#FFFFFF' }}>
                    Approve{approvableSelectedIds.length < selected.size ? ` (${approvableSelectedIds.length})` : ''}
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        )}

        {/* Board Content */}
        {isLoadingList || isLoadingItems ? (
          <View className="p-4 bg-white rounded-2xl border border-ui-border">
            <SsfTableSkeleton rows={7} columns={6} compact={width < 1200} />
          </View>
        ) : listError ? (
          <View className="items-center justify-center py-12 px-4 bg-white rounded-2xl border border-ui-border">
            <Text className="text-core-danger-red-700 font-poppins mb-3">Could not load participants. The list may be incomplete.</Text>
            <TouchableOpacity accessibilityRole="button" onPress={() => { void retryList(); }} className="rounded-full border border-ui-border px-4 py-2">
              <Text className="font-poppins-bold text-xs text-ui-text">Retry participants</Text>
            </TouchableOpacity>
          </View>
        ) : filteredParticipants.length === 0 ? (
          <View className="items-center justify-center py-12 bg-white rounded-2xl border border-ui-border">
            <Text className="text-ssf-text-muted font-poppins mb-2">No participants match the current filters.</Text>
          </View>
        ) : viewMode === 'table' ? (
          <>
            {approvedParticipants.length > 0 && renderTableGroup('Approved Participants', '#0C8B69', approvedParticipants, 'group-participants-approved')}
            {pendingParticipants.length > 0 && renderTableGroup('Pending Review', '#F2A723', pendingParticipants, 'group-participants-pending')}
            {rejectedParticipants.length > 0 && renderTableGroup('Rejected / Needs Attention', '#E85A28', rejectedParticipants, 'group-participants-rejected')}
            <View style={{ backgroundColor: '#FFFFFF', borderRadius: 16, borderWidth: 1, borderColor: 'rgba(0, 0, 0, 0.06)', overflow: 'hidden', marginBottom: 16 }}>
              <WorkOsSummaryBar segments={summarySegments} total={filteredParticipants.length} />
            </View>
          </>
        ) : viewMode === 'kanban' ? (
          <View style={{ flexDirection: width >= 900 ? 'row' : 'column', gap: 14, alignItems: 'flex-start' }}>
            {[
              { key: 'pending', title: 'Pending Review', color: '#F2A723', items: pendingParticipants },
              { key: 'approved', title: 'Approved', color: '#0C8B69', items: approvedParticipants },
              { key: 'rejected', title: 'Rejected', color: '#E85A28', items: rejectedParticipants },
            ].map((col) => (
              <View
                key={col.key}
                style={{
                  flex: 1,
                  width: width >= 900 ? undefined : '100%',
                  backgroundColor: 'rgba(118, 118, 128, 0.09)',
                  borderRadius: 16,
                  padding: 12,
                }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10, paddingHorizontal: 4 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
                    <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: col.color }} />
                    <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 14, color: '#1D1D1F' }}>{col.title}</Text>
                  </View>
                  <View style={{ paddingHorizontal: 9, paddingVertical: 2, borderRadius: 999, backgroundColor: '#FFFFFF' }}>
                    <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 11.5, color: '#6E6E73' }}>{col.items.length}</Text>
                  </View>
                </View>
                <View style={{ gap: 8 }}>
                  {col.items.map((p: any) => (
                    <TouchableOpacity
                      key={p.id}
                      accessibilityRole="button"
                      onPress={() => router.push(`/(admin)/participants/${p.id}`)}
                      style={{ backgroundColor: '#FFFFFF', borderRadius: 12, borderWidth: 1, borderColor: 'rgba(0,0,0,0.06)', padding: 13 }}
                    >
                      <Text numberOfLines={1} style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 13.5, color: '#1D1D1F' }}>{p.name || 'Participant'}</Text>
                      <Text numberOfLines={1} style={{ fontFamily: 'Outfit_400Regular', fontSize: 12, color: '#6E6E73', marginTop: 2 }}>
                        {p.chest_number ? `#${p.chest_number}` : 'No chest no'} · {p.category_code || '—'} · {formatParticipantTeamName(p)}
                      </Text>
                      <View style={{ flexDirection: 'row', gap: 6, marginTop: 10 }}>
                        {col.key !== 'approved' && (
                          <TouchableOpacity
                            accessibilityRole="button"
                            onPress={(e) => { e.stopPropagation(); void updateSingleStatus(p.id, 'approved'); }}
                            style={{ flex: 1, height: 28, borderRadius: 999, backgroundColor: '#E4F6F0', alignItems: 'center', justifyContent: 'center' }}
                          >
                            <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 11, color: '#086B50' }}>Approve</Text>
                          </TouchableOpacity>
                        )}
                        <TouchableOpacity
                          accessibilityRole="button"
                          onPress={(e) => { e.stopPropagation(); setProgramsTarget({ id: p.id, name: p.name }); }}
                          style={{ flex: 1, height: 28, borderRadius: 999, backgroundColor: '#E8F2FF', alignItems: 'center', justifyContent: 'center' }}
                        >
                          <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 11, color: '#007AFF' }}>Programs</Text>
                        </TouchableOpacity>
                      </View>
                    </TouchableOpacity>
                  ))}
                  {col.items.length === 0 && (
                    <Text style={{ textAlign: 'center', paddingVertical: 16, fontFamily: 'Outfit_400Regular', fontSize: 12, color: '#6E6E73' }}>
                      No items
                    </Text>
                  )}
                </View>
              </View>
            ))}
          </View>
        ) : (
          <View onLayout={event => setCardsWidth(event.nativeEvent.layout.width)} style={{ width: '100%', flexDirection: 'row', flexWrap: 'wrap', gap: PORTAL_CARD_GAP }}>
            {filteredParticipants.map((p: any, index: number) => {
              const accent = getPortalCardAccent(index);
              const isSelected = selected.has(p.id);
              const statColor = getStatusColor(p.status);
              return (
                <View key={p.id} style={{ width: isCardLayout ? cardWidth : '100%' }}>
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel={`${selectMode ? 'Select' : 'Open'} ${p.name}`}
                    activeOpacity={0.86}
                    onPress={() => selectMode ? toggleSelect(p.id, p.status) : router.push(`/(admin)/participants/${p.id}`)}
                    onLongPress={() => { if (!selectMode) setSelectMode(true); toggleSelect(p.id, p.status); }}
                    style={isSelected ? { borderColor: '#007AFF', backgroundColor: '#E8F2FF' } : { borderColor: 'rgba(0,0,0,0.06)' }}
                    className="rounded-2xl border bg-core-surface-white p-4"
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
                      {selectMode && <View style={{ paddingTop: 2 }}>{isSelected ? <CheckSquare size={18} color="#007AFF" /> : <Square size={18} color="#86868B" />}</View>}
                      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: accent.icon, marginTop: 6 }} />
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text numberOfLines={2} style={{ color: '#1D1D1F', fontSize: 14, fontWeight: '600' }}>{p.name || 'Participant'}</Text>
                        <Text numberOfLines={1} style={{ color: '#6E6E73', fontSize: 12, marginTop: 2 }}>{p.chest_number ? `#${p.chest_number}` : 'No chest number'}</Text>
                      </View>
                      {!selectMode && <ChevronRight size={17} color="#86868B" />}
                    </View>
                    <View style={{ marginTop: 8, gap: 2 }}>
                      <Text numberOfLines={1} style={{ color: '#6E6E73', fontSize: 12 }}>Category <Text style={{ color: '#1D1D1F', fontWeight: '600' }}>{p.category_code || '—'}</Text> · Gender <Text style={{ color: '#1D1D1F', fontWeight: '600' }}>{p.gender || '—'}</Text></Text>
                      <Text numberOfLines={1} style={{ color: '#6E6E73', fontSize: 12 }}>Team <Text style={{ color: '#1D1D1F', fontWeight: '600' }}>{formatParticipantTeamName(p)}</Text></Text>
                    </View>
                    <View style={{ marginTop: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                      <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Change status for ${p.name}`} disabled={selectMode} onPress={(event) => { event.stopPropagation(); promptStatusChange(p); }} style={{ maxWidth: '60%' }} className={`px-3 py-1 rounded-full border ${statColor.bg} ${statColor.border}`}>
                        <Text numberOfLines={1} className={`font-poppins-bold text-[10px] uppercase ${statColor.text}`}>{p.status || 'Pending'}</Text>
                      </TouchableOpacity>
                      {!selectMode && p.profile_slug && <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Open public profile for ${p.name}`} onPress={(event) => { event.stopPropagation(); router.push(`/candidate/${p.profile_slug}` as any); }} className="rounded-full border border-core-success-soft-emerald-200 bg-core-success-soft-emerald-50 px-3 py-1">
                        <Text className="font-poppins-bold text-[10px] text-core-success-emerald-700">Public profile</Text>
                      </TouchableOpacity>}
                    </View>
                    {!selectMode && <View style={{ marginTop: 10, flexDirection: 'row', gap: 6 }}>
                      <TouchableOpacity
                        accessibilityRole="button"
                        accessibilityLabel={`Edit ${p.name}`}
                        disabled={!!p.is_locked}
                        onPress={(event) => { event.stopPropagation(); router.push({ pathname: '/(admin)/participants/[id]', params: { id: p.id, open: 'edit' } } as any); }}
                        style={{ flex: 1, minHeight: 32, opacity: p.is_locked ? 0.45 : 1 }}
                        className="items-center justify-center rounded-full border border-ui-border bg-core-surface-white px-2"
                      >
                        <Text numberOfLines={1} style={{ color: '#1D1D1F', fontSize: 11, fontWeight: '600' }}>{p.is_locked ? 'Locked' : 'Edit'}</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        accessibilityRole="button"
                        accessibilityLabel={`Delete ${p.name}`}
                        onPress={(event) => { event.stopPropagation(); setDeleteError(null); setDeleteTarget({ id: p.id, name: p.name }); }}
                        style={{ flex: 1, minHeight: 32 }}
                        className="items-center justify-center rounded-full border border-core-danger-soft-red-200 bg-core-danger-soft-red-50 px-2"
                      >
                        <Text numberOfLines={1} className="font-poppins-bold text-[11px] text-core-danger-red-700">Delete</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        accessibilityRole="button"
                        accessibilityLabel={`Programs for ${p.name}`}
                        onPress={(event) => { event.stopPropagation(); setProgramsTarget({ id: p.id, name: p.name }); }}
                        style={{ flex: 1, minHeight: 32 }}
                        className="items-center justify-center rounded-full border border-button-border bg-button-primary px-2"
                      >
                        <Text numberOfLines={1} className="font-poppins-bold text-[11px] text-button-foreground">Programs</Text>
                      </TouchableOpacity>
                    </View>}
                  </TouchableOpacity>
                </View>
              );
            })}
          </View>
        )}

        {!isLoadingList && !listError && resultCount > 0 && (
          <View className="flex-row items-center justify-center gap-x-4 mt-5 mb-6">
            <TouchableOpacity accessibilityRole="button" disabled={page === 0 || pageQuery.isFetching} onPress={() => setPage(page - 1)} className="px-4 py-2 border border-ui-border bg-white rounded-full"><Text className="font-poppins-bold text-xs text-ui-text">Previous</Text></TouchableOpacity>
            <Text className="font-poppins text-xs text-ui-text tabular-nums">Page {page + 1} of {Math.max(1, Math.ceil(resultCount / 50))}</Text>
            <TouchableOpacity accessibilityRole="button" disabled={(page + 1) * 50 >= resultCount || pageQuery.isFetching} onPress={() => setPage(page + 1)} className="px-4 py-2 border border-ui-border bg-white rounded-full"><Text className="font-poppins-bold text-xs text-ui-text">Next</Text></TouchableOpacity>
          </View>
        )}
      </View>

      <Modal visible={!!deleteTarget} transparent animationType="fade" onRequestClose={() => { if (!isDeleting) setDeleteTarget(null); }}>
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', padding: 16, backgroundColor: 'rgba(0,0,0,0.32)' }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Close delete confirmation" disabled={isDeleting} onPress={() => setDeleteTarget(null)} style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }} />
          <View style={{ width: '100%', maxWidth: 360, borderRadius: 20, padding: 22, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: 'rgba(0,0,0,0.06)', shadowColor: '#000', shadowOpacity: 0.14, shadowRadius: 24, elevation: 18 }}>
            <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: '#FDECE6', alignItems: 'center', justifyContent: 'center' }}><Trash2 size={19} color="#C83E14" /></View>
            <Text style={{ color: '#1D1D1F', fontSize: 18, fontWeight: '700', marginTop: 12 }}>Delete participant?</Text>
            <Text style={{ color: '#6E6E73', fontSize: 13, lineHeight: 19, marginTop: 6 }}>{deleteTarget?.name} will be permanently deleted. Participants with competition registrations cannot be deleted.</Text>
            {!!deleteError && <Text accessibilityRole="alert" style={{ color: '#C83E14', fontSize: 12, marginTop: 10 }}>{deleteError}</Text>}
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 18 }}>
              <TouchableOpacity accessibilityRole="button" disabled={isDeleting} onPress={() => setDeleteTarget(null)} style={{ flex: 1, minHeight: 40, borderRadius: 999, backgroundColor: '#EFEFF4', alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: '#1D1D1F', fontWeight: '600' }}>Cancel</Text></TouchableOpacity>
              <TouchableOpacity accessibilityRole="button" disabled={isDeleting} onPress={async () => { if (!deleteTarget) return; try { setDeleteError(null); await deleteParticipant(deleteTarget.id); setDeleteTarget(null); } catch (error: any) { setDeleteError(error?.message || 'Could not delete this participant.'); } }} style={{ flex: 1, minHeight: 40, borderRadius: 999, backgroundColor: '#C83E14', alignItems: 'center', justifyContent: 'center', opacity: isDeleting ? 0.65 : 1 }}><Text style={{ color: '#FFFFFF', fontWeight: '600' }}>{isDeleting ? 'Deleting…' : 'Delete'}</Text></TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <WorkOsSlideOverDrawer
        visible={!!programsTarget}
        title="Participant Programs"
        subtitle={programsTarget?.name}
        onClose={() => setProgramsTarget(null)}
      >
        <View style={{ gap: 10 }}>
          {programsQuery.isLoading ? (
            <ActivityIndicator color="#007AFF" />
          ) : programsQuery.isError ? (
            <View>
              <Text accessibilityRole="alert" style={{ color: '#C83E14', fontSize: 13 }}>Could not load programs.</Text>
              <TouchableOpacity accessibilityRole="button" onPress={() => void programsQuery.refetch()} style={{ minHeight: 40, justifyContent: 'center' }}>
                <Text style={{ color: '#007AFF', fontWeight: '600' }}>Retry</Text>
              </TouchableOpacity>
            </View>
          ) : programsQuery.data?.length ? (
            programsQuery.data.map((registration: any) => {
              const result = (publishedResultsQuery.data ?? []).find((row: any) => row.registration_id === registration.id);
              return (
                <View key={registration.id} style={{ padding: 14, borderRadius: 14, borderWidth: 1, borderColor: 'rgba(0,0,0,0.06)', backgroundColor: '#F5F5F7' }}>
                  <Text style={{ color: '#1D1D1F', fontSize: 14, fontWeight: '600' }}>
                    {registration.items?.item_name_en || registration.items?.item_name_ml || 'Program'}
                  </Text>
                  <Text style={{ color: '#6E6E73', fontSize: 12, marginTop: 3 }}>
                    {[registration.items?.item_code, registration.status].filter(Boolean).join(' · ')}
                  </Text>
                  {publishedResultsQuery.isLoading ? (
                    <Text style={{ color: '#6E6E73', fontSize: 11.5, marginTop: 5 }}>Loading result…</Text>
                  ) : publishedResultsQuery.isError ? (
                    <Text style={{ color: '#C83E14', fontSize: 11.5, marginTop: 5 }}>Result unavailable. Retry below.</Text>
                  ) : result ? (
                    <Text style={{ color: '#0C8B69', fontSize: 12.5, fontWeight: '600', marginTop: 5 }}>
                      {[result.rank != null ? `Rank ${result.rank}` : null, result.grade ? `Grade ${result.grade}` : null, result.points_awarded != null ? `${result.points_awarded} points` : null].filter(Boolean).join(' · ') || 'Result published'}
                    </Text>
                  ) : (
                    <Text style={{ color: '#6E6E73', fontSize: 11.5, marginTop: 5 }}>No published result yet</Text>
                  )}
                </View>
              );
            })
          ) : (
            <Text style={{ color: '#6E6E73', fontSize: 13, textAlign: 'center', paddingVertical: 24 }}>No programs assigned yet</Text>
          )}
          {publishedResultsQuery.isError && (
            <TouchableOpacity accessibilityRole="button" onPress={() => void publishedResultsQuery.refetch()} style={{ minHeight: 40, justifyContent: 'center', alignItems: 'center' }}>
              <Text style={{ color: '#007AFF', fontWeight: '600' }}>Retry results</Text>
            </TouchableOpacity>
          )}
        </View>
      </WorkOsSlideOverDrawer>
      <ParticipantExportModal
        visible={isExportOpen}
        isTeamPortal={false}
        colors={{ overlay: 'rgba(12, 20, 32, 0.48)', surface: '#FFFFFF', text: ui.colors.text, muted: ui.colors.textMuted, border: ui.colors.border, primary: ui.colors.primary, onPrimary: ui.colors.onPrimary, selected: ui.colors.surfaceMuted }}
        teams={exportTeams}
        items={exportKind === 'team_items' ? exportItems.filter(item => teamReportItemsQuery.data?.has(item.id)) : exportItems}
        selectedKind={exportKind}
        selectedTeamId={exportTeamId}
        selectedItemId={exportItemId}
        sortBy={exportSort}
        busy={isExporting}
        loadingOptions={(needsExportTeam && exportTeamsQuery.isLoading) || (exportKind === 'team_items' && !!exportTeamId && teamReportItemsQuery.isFetching)}
        errorMessage={needsExportTeam && exportTeamsQuery.error ? 'Could not load teams.' : exportKind === 'team_items' && teamReportItemsQuery.error ? 'Could not load competitions for this team.' : null}
        onKindChange={(kind) => { if (!isExporting) setExportKind(kind); }}
        onTeamChange={setExportTeamId}
        onItemChange={setExportItemId}
        onSortChange={setExportSort}
        onClose={() => setIsExportOpen(false)}
        onDownload={runExport}
      />
      <AdminBulkAddParticipantsModal
        visible={isBulkAddOpen}
        tenantId={tenantId}
        festivalId={activeFestival?.id}
        festivalTemplate={activeFestival?.festival_template}
        festivalLevel={activeFestival?.level}
        chestNumberTemplate={activeFestival?.chest_number_template}
        genderMode={activeFestival?.gender_mode}
        onClose={() => setIsBulkAddOpen(false)}
        onCreated={(count) => {
          void queryClient.invalidateQueries({ queryKey: ['participants', 'admin-page'] });
          void queryClient.invalidateQueries({ queryKey: ['participants', 'admin-categories'] });
          void queryClient.invalidateQueries({ queryKey: ['chest-number-order'] });
          if (Platform.OS === 'web') window.alert(`${count} participant${count === 1 ? '' : 's'} added.`);
          else Alert.alert('Participants added', `${count} participant${count === 1 ? '' : 's'} added.`);
        }}
      />
    </ScrollView>
  );
}
