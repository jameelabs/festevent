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
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Archive,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Edit3,
  FileSpreadsheet,
  Layers,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Trophy,
  X,
} from 'lucide-react-native';
import { ui } from '@/constants/designSystem';
import { apiClient } from '@/core/config/apiClient';
import { useFestival } from '@/core/hooks/useFestival';
import { useResultVisibility } from '@/core/hooks/useResultVisibility';
import { useAuthStore } from '@/core/store/authStore';
import {
  buildReconciliationCsv,
  computeActiveTally,
  filterStagedPrograms,
  type ReconciliationStatus,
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

type MobilePane = 'vault' | 'active';

export default function ResultVaultAndTallyScreen() {
  const { width } = useWindowDimensions();
  const isSplitDesktop = width >= 1080;
  const queryClient = useQueryClient();
  const { tenant_id, user } = useAuthStore();
  const { useActiveFestival } = useFestival();
  const { data: activeFestival } = useActiveFestival();
  const festivalId = activeFestival?.id ?? '';

  // UI state
  const [mobilePane, setMobilePane] = useState<MobilePane>('vault');
  const [vaultSearch, setVaultSearch] = useState('');
  const [vaultCategory, setVaultCategory] = useState('ALL');
  const [expandedVaultId, setExpandedVaultId] = useState<string | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [activeStatusFilter, setActiveStatusFilter] = useState<ReconciliationStatus | 'all'>('all');

  const [modalVisible, setModalVisible] = useState(false);
  const [modalTab, setModalTab] = useState<PreSaveModalTab>('single');
  const [editingProgram, setEditingProgram] = useState<StagedProgramResult | null>(null);
  const [savingModal, setSavingModal] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedbackBanner, setFeedbackBanner] = useState<{
    tone: 'success' | 'error';
    message: string;
    undoProgramId?: string;
    undoAction?: 'return_to_vault' | 'move_to_tally';
  } | null>(null);

  const queryKey = ['staged-program-results', tenant_id, festivalId];

  const stagedQuery = useQuery({
    queryKey,
    enabled: Boolean(tenant_id && festivalId),
    queryFn: () => resultTallyService.listStagedResults(tenant_id!, festivalId),
  });

  // Load festival items for optional linking inside Single Pre-Save modal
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

  // Load festival teams/organisations for quick-pick unit chips
  const orgsQuery = useQuery({
    queryKey: ['result-tally-orgs', tenant_id, festivalId],
    enabled: Boolean(tenant_id && festivalId),
    queryFn: async (): Promise<OrganisationOption[]> => {
      const { data } = await apiClient
        .from('organisations')
        .select('id, name')
        .eq('tenant_id', tenant_id!)
        .order('name', { ascending: true });
      const rows = Array.isArray(data) ? data : [];
      return rows.map((o: any) => ({ id: String(o.id), name: String(o.name || '') })).filter((o) => o.name);
    },
  });

  // Load existing festival results for "Pull Festival Results" tab
  const { results: festivalResults = [] } = useResultVisibility(
    festivalId ? tenant_id : null,
    festivalId || undefined,
  );

  const allPrograms = stagedQuery.data ?? [];

  const vaultProgramsAll = useMemo(
    () => allPrograms.filter((p) => p.workflow_stage === 'vault'),
    [allPrograms],
  );

  const activePrograms = useMemo(
    () =>
      filterStagedPrograms(allPrograms, {
        stage: 'active_tally',
      }),
    [allPrograms],
  );

  const vaultCategories = useMemo(() => {
    const set = new Set<string>();
    for (const p of vaultProgramsAll) {
      if (p.category_name) set.add(p.category_name);
    }
    return ['ALL', ...Array.from(set).sort((a, b) => a.localeCompare(b))];
  }, [vaultProgramsAll]);

  const filteredVaultPrograms = useMemo(
    () =>
      filterStagedPrograms(allPrograms, {
        stage: 'vault',
        search: vaultSearch,
        category: vaultCategory,
      }),
    [allPrograms, vaultSearch, vaultCategory],
  );

  const activeTally = useMemo(() => computeActiveTally(allPrograms), [allPrograms]);

  const existingItemNames = useMemo(() => {
    return new Set(allPrograms.map((p) => p.item_name.trim().toLowerCase()));
  }, [allPrograms]);

  const leadingUnit = activeTally.unitStandings[0] ?? null;

  const openModal = (tab: PreSaveModalTab, editTarget: StagedProgramResult | null = null) => {
    setEditingProgram(editTarget);
    setModalTab(tab);
    setModalVisible(true);
  };

  const refreshList = async () => {
    await queryClient.invalidateQueries({ queryKey });
  };

  const handleSaveBatch = async (drafts: StagedProgramDraft[]) => {
    if (!tenant_id || !festivalId) {
      throw new Error('Select an active festival before pre-saving results.');
    }
    setSavingModal(true);
    try {
      const inserted = await resultTallyService.preSaveBatch(
        tenant_id,
        festivalId,
        drafts,
        user?.id ?? null,
      );
      await refreshList();
      setFeedbackBanner({
        tone: 'success',
        message: `Pre-saved ${inserted.length} ${inserted.length === 1 ? 'program result' : 'program results'} to the Vault.`,
      });
    } finally {
      setSavingModal(false);
    }
  };

  const handleUpdateProgram = async (id: string, draft: StagedProgramDraft) => {
    setSavingModal(true);
    try {
      await resultTallyService.updateProgramResult(id, draft);
      await refreshList();
      setFeedbackBanner({
        tone: 'success',
        message: `Updated "${draft.item_name}" and recalculated totals.`,
      });
    } finally {
      setSavingModal(false);
    }
  };

  const handleMoveToActiveTally = async (program: StagedProgramResult) => {
    setBusyId(program.id);
    try {
      const maxOrder = activePrograms.reduce((max, p) => Math.max(max, p.tally_order || 0), 0);
      await resultTallyService.moveToActiveTally(program.id, maxOrder + 1);
      await refreshList();
      setFeedbackBanner({
        tone: 'success',
        message: `Added "${program.item_name}" to Active Tally & Reconciliation.`,
        undoProgramId: program.id,
        undoAction: 'return_to_vault',
      });
    } catch (err: any) {
      setFeedbackBanner({
        tone: 'error',
        message: err?.message || 'Could not move program to Active Tally.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleReturnToVault = async (program: StagedProgramResult) => {
    setBusyId(program.id);
    try {
      await resultTallyService.returnToVault(program.id);
      await refreshList();
      setFeedbackBanner({
        tone: 'success',
        message: `Returned "${program.item_name}" back to the Pre-Saved Vault.`,
        undoProgramId: program.id,
        undoAction: 'move_to_tally',
      });
    } catch (err: any) {
      setFeedbackBanner({
        tone: 'error',
        message: err?.message || 'Could not return program to Vault.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleReturnAllToVault = async () => {
    if (activePrograms.length === 0) return;
    setBusyId('__all__');
    try {
      for (const prog of activePrograms) {
        await resultTallyService.returnToVault(prog.id);
      }
      await refreshList();
      setFeedbackBanner({
        tone: 'success',
        message: `Returned all ${activePrograms.length} programs to the Pre-Saved Vault.`,
      });
    } catch (err: any) {
      setFeedbackBanner({
        tone: 'error',
        message: err?.message || 'Could not return all programs.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleUpdateReconciliation = async (
    program: StagedProgramResult,
    payload: { reconciliation_status?: ReconciliationStatus; reconciliation_notes?: string },
  ) => {
    setBusyId(program.id);
    try {
      await resultTallyService.updateReconciliation(program.id, payload);
      await refreshList();
      if (payload.reconciliation_status) {
        setFeedbackBanner({
          tone: 'success',
          message: `Marked "${program.item_name}" as ${payload.reconciliation_status}.`,
        });
      } else {
        setFeedbackBanner({
          tone: 'success',
          message: `Saved reconciliation note for "${program.item_name}".`,
        });
      }
    } catch (err: any) {
      setFeedbackBanner({
        tone: 'error',
        message: err?.message || 'Could not update reconciliation status.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteProgram = async (program: StagedProgramResult) => {
    setBusyId(program.id);
    try {
      await resultTallyService.deleteStagedResult(program.id);
      setPendingDeleteId(null);
      await refreshList();
      setFeedbackBanner({
        tone: 'success',
        message: `Removed "${program.item_name}" from the Pre-Saved Vault.`,
      });
    } catch (err: any) {
      setFeedbackBanner({
        tone: 'error',
        message: err?.message || 'Could not delete staged program result.',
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
    if (feedbackBanner.undoAction === 'return_to_vault') {
      await handleReturnToVault(target);
    } else {
      await handleMoveToActiveTally(target);
    }
  };

  const handleExportTallyCsv = () => {
    if (activePrograms.length === 0) return;
    const csv = buildReconciliationCsv(activePrograms, activeTally.unitStandings);
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `active-tally-reconciliation-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      setFeedbackBanner({
        tone: 'success',
        message: `Exported Reconciliation CSV for ${activePrograms.length} active programs.`,
      });
    }
  };

  const renderVaultPane = () => (
    <View style={styles.vaultContainer} testID="presaved-vault-section">
      {/* Vault Header */}
      <View style={styles.panelHeader}>
        <View style={{ flex: 1 }}>
          <View style={styles.titleRow}>
            <Archive size={18} color={ui.colors.primary} />
            <Text style={styles.panelTitle}>Pre-Saved Results Vault</Text>
            <View style={styles.vaultBadge}>
              <Text style={styles.vaultBadgeText}>{vaultProgramsAll.length}</Text>
            </View>
          </View>
          <Text style={styles.panelSubtitle}>
            Stored in advance. Pick individual program results one by one to move them into Active Tally.
          </Text>
        </View>
      </View>

      {/* Search & Category Filter */}
      <View style={styles.searchRow}>
        <View style={styles.searchBox}>
          <Search size={15} color="#64748B" />
          <TextInput
            accessibilityLabel="Search Pre-Saved Vault"
            value={vaultSearch}
            onChangeText={setVaultSearch}
            placeholder="Search program, code, winner, unit, or batch..."
            placeholderTextColor="#94A3B8"
            style={styles.searchInput}
          />
          {!!vaultSearch && (
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Clear vault search"
              onPress={() => setVaultSearch('')}
            >
              <X size={14} color="#64748B" />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {vaultCategories.length > 1 && (
        <View style={styles.categoryChips}>
          {vaultCategories.map((cat) => {
            const active = vaultCategory === cat;
            return (
              <TouchableOpacity
                key={cat}
                accessibilityRole="button"
                onPress={() => setVaultCategory(cat)}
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

      {/* Vault List */}
      {stagedQuery.isLoading ? (
        <View style={styles.loadingState}>
          <ActivityIndicator size="small" color={ui.colors.primary} />
          <Text style={styles.loadingText}>Loading pre-saved program results...</Text>
        </View>
      ) : stagedQuery.isError ? (
        <View style={styles.errorState}>
          <AlertTriangle size={20} color="#B91C1C" />
          <Text style={styles.errorTitle}>Unable to load Pre-Saved Vault</Text>
          <Text style={styles.errorSub}>
            {(stagedQuery.error as Error)?.message || 'Check your connection and retry.'}
          </Text>
          <TouchableOpacity
            accessibilityRole="button"
            onPress={() => void stagedQuery.refetch()}
            style={styles.retryBtn}
          >
            <RefreshCw size={14} color="#FFFFFF" />
            <Text style={styles.retryBtnText}>Retry</Text>
          </TouchableOpacity>
        </View>
      ) : filteredVaultPrograms.length === 0 ? (
        <View style={styles.emptyVaultCard}>
          <Archive size={26} color={ui.colors.primary} />
          <Text style={styles.emptyTitle}>
            {vaultProgramsAll.length === 0
              ? 'Your Pre-Saved Vault is empty'
              : 'No pre-saved programs match this filter'}
          </Text>
          <Text style={styles.emptySub}>
            {vaultProgramsAll.length === 0
              ? 'Pre-save program results individually, paste a full spreadsheet/CSV batch, or import existing festival results to stage them here.'
              : 'Clear your search or category filter to view all saved programs.'}
          </Text>
          {vaultProgramsAll.length === 0 && (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 }}>
              <TouchableOpacity
                accessibilityRole="button"
                onPress={() => openModal('bulk')}
                style={styles.primaryCtaBtn}
              >
                <FileSpreadsheet size={15} color="#FFFFFF" />
                <Text style={styles.primaryCtaText}>Bulk Pre-Save (CSV / Paste)</Text>
              </TouchableOpacity>
              <TouchableOpacity
                accessibilityRole="button"
                onPress={() => openModal('single')}
                style={styles.secondaryCtaBtn}
              >
                <Plus size={15} color={ui.colors.primary} />
                <Text style={styles.secondaryCtaText}>Add Single Program</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      ) : (
        <View style={{ gap: 10 }}>
          {filteredVaultPrograms.map((program) => {
            const isExpanded = expandedVaultId === program.id;
            const isConfirmingDelete = pendingDeleteId === program.id;
            const isBusy = busyId === program.id;

            return (
              <View key={program.id} style={styles.vaultCard} testID={`vault-program-${program.id}`}>
                <View style={styles.vaultCardTop}>
                  <View style={{ flex: 1 }}>
                    <View style={styles.vaultTitleRow}>
                      {!!program.item_code && (
                        <View style={styles.codeBadge}>
                          <Text style={styles.codeBadgeText}>{program.item_code}</Text>
                        </View>
                      )}
                      <Text style={styles.vaultItemTitle} numberOfLines={2}>
                        {program.item_name}
                      </Text>
                    </View>
                    <Text style={styles.vaultMeta}>
                      {program.category_name} · {program.winner_count}{' '}
                      {program.winner_count === 1 ? 'winner' : 'winners'} · {program.total_points} pts
                      {program.batch_label ? ` · ${program.batch_label}` : ''}
                    </Text>
                  </View>

                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel={`Add ${program.item_name} to Active Tally`}
                    disabled={isBusy}
                    onPress={() => void handleMoveToActiveTally(program)}
                    style={styles.pickForTallyBtn}
                  >
                    {isBusy ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <>
                        <Text style={styles.pickForTallyText}>Add to Tally</Text>
                        <ArrowRight size={14} color="#FFFFFF" />
                      </>
                    )}
                  </TouchableOpacity>
                </View>

                {/* Preview Winner Chips */}
                <View style={styles.winnerRow}>
                  {program.entries_json.slice(0, 3).map((e) => (
                    <View key={e.id} style={styles.winnerChip}>
                      <Text style={styles.winnerChipText} numberOfLines={1}>
                        {e.rank > 0 ? `#${e.rank} ` : ''}{e.participant_name || e.organisation_name}
                        {e.organisation_name ? ` (${e.organisation_name})` : ''} · {e.points}p
                      </Text>
                    </View>
                  ))}
                  {program.entries_json.length > 3 && (
                    <Text style={styles.moreChipText}>+{program.entries_json.length - 3} more</Text>
                  )}
                </View>

                {/* Secondary Row */}
                <View style={styles.vaultFooterRow}>
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel={`View winners for ${program.item_name}`}
                    onPress={() => setExpandedVaultId(isExpanded ? null : program.id)}
                    style={styles.subtleBtn}
                  >
                    <Text style={styles.subtleBtnText}>
                      {isExpanded ? 'Hide Winners' : `Inspect (${program.winner_count})`}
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
                          <Text style={styles.confirmDeleteText}>Confirm Delete</Text>
                        </TouchableOpacity>
                      </View>
                    )}
                  </View>
                </View>

                {isExpanded && (
                  <View style={styles.vaultExpandedTable}>
                    {program.entries_json.map((e) => (
                      <View key={e.id} style={styles.vaultDetailRow}>
                        <Text style={[styles.vtd, { width: 38, fontFamily: 'Outfit_700Bold' }]}>
                          {e.rank > 0 ? `#${e.rank}` : '—'}
                        </Text>
                        <Text style={[styles.vtd, { flex: 1.3 }]}>
                          {e.participant_name || '—'}
                          {e.chest_number ? ` (#${e.chest_number})` : ''}
                        </Text>
                        <Text style={[styles.vtd, { flex: 1 }]}>{e.organisation_name || 'Unassigned'}</Text>
                        <Text style={[styles.vtd, { width: 42, textAlign: 'center' }]}>{e.grade || '—'}</Text>
                        <Text style={[styles.vtd, { width: 52, textAlign: 'right', fontFamily: 'Outfit_700Bold' }]}>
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
      {/* Action Header Bar */}
      <View style={styles.topActionCard}>
        <View style={{ flex: 1, minWidth: 260 }}>
          <Text style={styles.heroTitle}>Pre-Saved Result Vault & Tally Reconciliation</Text>
          <Text style={styles.heroSubtitle}>
            Store program results in bulk ahead of time, retrieve individual programs one by one, and reconcile live unit totals in a dedicated workspace.
          </Text>
        </View>
        <View style={styles.topActions}>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Pre-Save Single Program"
            onPress={() => openModal('single')}
            style={styles.primaryCtaBtn}
          >
            <Plus size={15} color="#FFFFFF" />
            <Text style={styles.primaryCtaText}>Pre-Save Program</Text>
          </TouchableOpacity>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Bulk Pre-Save CSV or Paste"
            onPress={() => openModal('bulk')}
            style={styles.secondaryCtaBtn}
          >
            <FileSpreadsheet size={15} color={ui.colors.primary} />
            <Text style={styles.secondaryCtaText}>Bulk Pre-Save / CSV</Text>
          </TouchableOpacity>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Pull Existing Festival Results"
            onPress={() => openModal('festival')}
            style={styles.tertiaryCtaBtn}
          >
            <Layers size={15} color="#334155" />
            <Text style={styles.tertiaryCtaText}>Pull Festival Results</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* KPI Summary Strip */}
      <View style={styles.kpiGrid}>
        <View style={styles.kpiCard}>
          <View style={styles.kpiLabelRow}>
            <Archive size={15} color={ui.colors.primary} />
            <Text style={styles.kpiLabel}>Pre-Saved Vault</Text>
          </View>
          <Text style={styles.kpiValue} testID="kpi-vault-count">
            {vaultProgramsAll.length}
          </Text>
          <Text style={styles.kpiSub}>Programs awaiting selection</Text>
        </View>

        <View style={styles.kpiCard}>
          <View style={styles.kpiLabelRow}>
            <ClipboardCheck size={15} color="#0F766E" />
            <Text style={styles.kpiLabel}>Active Tally Queue</Text>
          </View>
          <Text style={[styles.kpiValue, { color: '#0F766E' }]} testID="kpi-active-count">
            {activeTally.summary.active_programs}
          </Text>
          <Text style={styles.kpiSub}>
            {activeTally.summary.total_points} pts · {activeTally.summary.total_winners}{' '}
            {activeTally.summary.total_winners === 1 ? 'winner' : 'winners'}
          </Text>
        </View>

        <View style={styles.kpiCard}>
          <View style={styles.kpiLabelRow}>
            <CheckCircle2 size={15} color="#15803D" />
            <Text style={styles.kpiLabel}>Reconciliation Progress</Text>
          </View>
          <Text style={[styles.kpiValue, { color: '#15803D' }]} testID="kpi-verified-count">
            {activeTally.summary.verified_programs} / {activeTally.summary.active_programs}
          </Text>
          <Text style={styles.kpiSub}>
            {activeTally.summary.flagged_programs > 0
              ? `${activeTally.summary.flagged_programs} flagged for review`
              : `${activeTally.summary.pending_programs} pending audit`}
          </Text>
        </View>

        <View style={styles.kpiCard}>
          <View style={styles.kpiLabelRow}>
            <Trophy size={15} color="#B45309" />
            <Text style={styles.kpiLabel}>Active Tally Leader</Text>
          </View>
          <Text style={styles.kpiValue} numberOfLines={1} testID="kpi-leader-unit">
            {leadingUnit ? leadingUnit.organisation_name : '—'}
          </Text>
          <Text style={styles.kpiSub}>
            {leadingUnit ? `${leadingUnit.total_points} pts (${leadingUnit.program_count} items)` : 'Pick a program to start'}
          </Text>
        </View>
      </View>

      {/* Inline Feedback Toast Banner */}
      {feedbackBanner && (
        <View
          style={[
            styles.banner,
            feedbackBanner.tone === 'error' ? styles.bannerError : styles.bannerSuccess,
          ]}
        >
          {feedbackBanner.tone === 'error' ? (
            <AlertTriangle size={16} color="#B91C1C" />
          ) : (
            <CheckCircle2 size={16} color="#15803D" />
          )}
          <Text
            style={[
              styles.bannerText,
              { color: feedbackBanner.tone === 'error' ? '#B91C1C' : '#15803D' },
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

      {/* Mobile / Narrow Pane Switcher */}
      {!isSplitDesktop && (
        <View style={styles.mobileSwitchRow}>
          <TouchableOpacity
            accessibilityRole="tab"
            accessibilityState={{ selected: mobilePane === 'vault' }}
            onPress={() => setMobilePane('vault')}
            style={[styles.mobileSwitchBtn, mobilePane === 'vault' && styles.mobileSwitchBtnActive]}
          >
            <Archive size={15} color={mobilePane === 'vault' ? '#FFFFFF' : '#475569'} />
            <Text style={[styles.mobileSwitchText, mobilePane === 'vault' && styles.mobileSwitchTextActive]}>
              Pre-Saved Vault ({vaultProgramsAll.length})
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            accessibilityRole="tab"
            accessibilityState={{ selected: mobilePane === 'active' }}
            onPress={() => setMobilePane('active')}
            style={[styles.mobileSwitchBtn, mobilePane === 'active' && styles.mobileSwitchBtnActiveTeal]}
          >
            <ClipboardCheck size={15} color={mobilePane === 'active' ? '#FFFFFF' : '#475569'} />
            <Text style={[styles.mobileSwitchText, mobilePane === 'active' && styles.mobileSwitchTextActive]}>
              Active Tally ({activePrograms.length})
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Main Split Workspace */}
      {isSplitDesktop ? (
        <View style={styles.splitWorkspace}>
          <View style={styles.leftPane}>{renderVaultPane()}</View>
          <View style={styles.rightPane}>
            <ActiveTallyPanel
              activePrograms={activePrograms}
              tally={activeTally}
              statusFilter={activeStatusFilter}
              busyId={busyId}
              onStatusFilterChange={setActiveStatusFilter}
              onReturnToVault={(p) => void handleReturnToVault(p)}
              onUpdateReconciliation={(p, payload) => void handleUpdateReconciliation(p, payload)}
              onEditProgram={(p) => openModal('single', p)}
              onExportCsv={handleExportTallyCsv}
              onReturnAllToVault={() => void handleReturnAllToVault()}
            />
          </View>
        </View>
      ) : mobilePane === 'vault' ? (
        renderVaultPane()
      ) : (
        <ActiveTallyPanel
          activePrograms={activePrograms}
          tally={activeTally}
          statusFilter={activeStatusFilter}
          busyId={busyId}
          onStatusFilterChange={setActiveStatusFilter}
          onReturnToVault={(p) => void handleReturnToVault(p)}
          onUpdateReconciliation={(p, payload) => void handleUpdateReconciliation(p, payload)}
          onEditProgram={(p) => openModal('single', p)}
          onExportCsv={handleExportTallyCsv}
          onReturnAllToVault={() => void handleReturnAllToVault()}
        />
      )}

      {/* Pre-Save / Bulk Import / Edit Modal */}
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
  topActionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E6E9EF',
    padding: 18,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 14,
  },
  heroTitle: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 18,
    color: '#181B34',
  },
  heroSubtitle: {
    fontFamily: 'Outfit_400Regular',
    fontSize: 13,
    color: '#64748B',
    marginTop: 3,
    lineHeight: 19,
  },
  topActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    maxWidth: '100%',
    flexShrink: 1,
  },
  primaryCtaBtn: {
    height: 40,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: ui.colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  primaryCtaText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 13,
    color: '#FFFFFF',
  },
  secondaryCtaBtn: {
    height: 40,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    backgroundColor: '#EFF6FF',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  secondaryCtaText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 13,
    color: ui.colors.primary,
  },
  tertiaryCtaBtn: {
    height: 40,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  tertiaryCtaText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 13,
    color: '#334155',
  },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  kpiCard: {
    flex: 1,
    minWidth: 180,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E6E9EF',
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 3,
  },
  kpiLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  kpiLabel: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 11,
    color: '#64748B',
    textTransform: 'uppercase',
  },
  kpiValue: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 22,
    color: '#181B34',
  },
  kpiSub: {
    fontFamily: 'Outfit_400Regular',
    fontSize: 12,
    color: '#64748B',
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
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
    paddingVertical: 4,
    borderRadius: 7,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#86EFAC',
  },
  undoBtnText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 12,
    color: '#15803D',
  },
  mobileSwitchRow: {
    flexDirection: 'row',
    gap: 8,
  },
  mobileSwitchBtn: {
    flex: 1,
    height: 42,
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
    backgroundColor: ui.colors.primary,
    borderColor: ui.colors.primary,
  },
  mobileSwitchBtnActiveTeal: {
    backgroundColor: '#0F766E',
    borderColor: '#0F766E',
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
    flex: 0.95,
    minWidth: 0,
  },
  rightPane: {
    flex: 1.05,
    minWidth: 0,
  },
  vaultContainer: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E6E9EF',
    padding: 16,
    gap: 12,
  },
  panelHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#E6E9EF',
    paddingBottom: 12,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  panelTitle: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 16,
    color: '#181B34',
  },
  vaultBadge: {
    backgroundColor: '#EFF6FF',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  vaultBadgeText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 12,
    color: ui.colors.primary,
  },
  panelSubtitle: {
    fontFamily: 'Outfit_400Regular',
    fontSize: 12,
    color: '#64748B',
    marginTop: 3,
  },
  searchRow: {
    flexDirection: 'row',
    gap: 8,
  },
  searchBox: {
    flex: 1,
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
    color: '#181B34',
  },
  categoryChips: {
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
    backgroundColor: ui.colors.primary,
    borderColor: ui.colors.primary,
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
    paddingVertical: 34,
    alignItems: 'center',
    gap: 8,
  },
  loadingText: {
    fontFamily: 'Outfit_400Regular',
    fontSize: 13,
    color: '#64748B',
  },
  errorState: {
    padding: 24,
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
  emptyVaultCard: {
    alignItems: 'center',
    paddingVertical: 34,
    paddingHorizontal: 20,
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
    color: '#181B34',
    textAlign: 'center',
  },
  emptySub: {
    fontFamily: 'Outfit_400Regular',
    fontSize: 13,
    color: '#64748B',
    textAlign: 'center',
    maxWidth: 420,
    lineHeight: 19,
  },
  vaultCard: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    padding: 12,
    gap: 10,
  },
  vaultCardTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  vaultTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  codeBadge: {
    backgroundColor: '#F1F5F9',
    borderRadius: 5,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  codeBadgeText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 11,
    color: '#334155',
  },
  vaultItemTitle: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 14,
    color: '#181B34',
    flex: 1,
  },
  vaultMeta: {
    fontFamily: 'Outfit_400Regular',
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  pickForTallyBtn: {
    height: 34,
    paddingHorizontal: 12,
    borderRadius: 9,
    backgroundColor: '#0F766E',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  pickForTallyText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 12,
    color: '#FFFFFF',
  },
  winnerRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  winnerChip: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 7,
    paddingHorizontal: 8,
    paddingVertical: 4,
    maxWidth: '100%',
  },
  winnerChipText: {
    fontFamily: 'Outfit_400Regular',
    fontSize: 12,
    color: '#334155',
  },
  moreChipText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 11,
    color: '#64748B',
  },
  vaultFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 6,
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
  vaultExpandedTable: {
    backgroundColor: '#F8FAFC',
    borderRadius: 9,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 8,
    gap: 4,
  },
  vaultDetailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 3,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  vtd: {
    fontFamily: 'Outfit_400Regular',
    fontSize: 12,
    color: '#1E293B',
  },
});
