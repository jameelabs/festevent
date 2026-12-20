import React, { useState } from 'react';
import {
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Download,
  Edit3,
  Flag,
  RotateCcw,
  Save,
  Trophy,
} from 'lucide-react-native';
import { ui } from '@/constants/designSystem';
import type {
  ActiveTallyComputation,
  ReconciliationStatus,
  StagedProgramResult,
} from '@/core/utils/resultTallyEngine';

interface ActiveTallyPanelProps {
  activePrograms: StagedProgramResult[];
  tally: ActiveTallyComputation;
  statusFilter: ReconciliationStatus | 'all';
  busyId: string | null;
  onStatusFilterChange: (next: ReconciliationStatus | 'all') => void;
  onReturnToVault: (program: StagedProgramResult) => void;
  onUpdateReconciliation: (
    program: StagedProgramResult,
    payload: { reconciliation_status?: ReconciliationStatus; reconciliation_notes?: string },
  ) => void;
  onEditProgram: (program: StagedProgramResult) => void;
  onExportCsv: () => void;
  onReturnAllToVault: () => void;
}

const STATUS_BADGE: Record<ReconciliationStatus, { label: string; bg: string; fg: string; border: string }> = {
  pending: { label: 'Pending Audit', bg: '#F1F5F9', fg: '#475569', border: '#CBD5E1' },
  verified: { label: 'Verified', bg: '#ECFDF5', fg: '#15803D', border: '#86EFAC' },
  flagged: { label: 'Flagged', bg: '#FEF2F2', fg: '#B91C1C', border: '#FECACA' },
};

export function ActiveTallyPanel({
  activePrograms,
  tally,
  statusFilter,
  busyId,
  onStatusFilterChange,
  onReturnToVault,
  onUpdateReconciliation,
  onEditProgram,
  onExportCsv,
  onReturnAllToVault,
}: ActiveTallyPanelProps) {
  const [expandedUnit, setExpandedUnit] = useState<string | null>(null);
  const [expandedProgramId, setExpandedProgramId] = useState<string | null>(null);
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  const visiblePrograms = activePrograms.filter((p) =>
    statusFilter === 'all' ? true : p.reconciliation_status === statusFilter,
  );

  return (
    <View style={styles.container} testID="active-tally-section">
      {/* Panel Header */}
      <View style={styles.panelHeader}>
        <View style={{ flex: 1 }}>
          <View style={styles.titleRow}>
            <ClipboardCheck size={18} color="#0F766E" />
            <Text style={styles.panelTitle}>Active Tally & Reconciliation</Text>
            <View style={styles.countBadge}>
              <Text style={styles.countBadgeText}>{tally.summary.active_programs}</Text>
            </View>
          </View>
          <Text style={styles.panelSubtitle}>
            Live standings and audit checks computed strictly from programs selected into this section.
          </Text>
        </View>
        <View style={styles.headerActions}>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Export Active Tally CSV"
            disabled={activePrograms.length === 0}
            onPress={onExportCsv}
            style={[styles.exportBtn, activePrograms.length === 0 && styles.disabledBtn]}
          >
            <Download size={14} color={ui.colors.primary} />
            <Text style={styles.exportBtnText}>Export Tally CSV</Text>
          </TouchableOpacity>
          {activePrograms.length > 0 && !confirmClearAll && (
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Return All Programs to Vault"
              onPress={() => setConfirmClearAll(true)}
              style={styles.clearBtn}
            >
              <RotateCcw size={13} color="#64748B" />
              <Text style={styles.clearBtnText}>Return All</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Inline Return-All Confirmation */}
      {confirmClearAll && (
        <View style={styles.confirmStrip}>
          <Text style={styles.confirmText}>
            Return all {activePrograms.length} active programs back to the Pre-Saved Vault? (No results will be deleted.)
          </Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TouchableOpacity
              accessibilityRole="button"
              onPress={() => setConfirmClearAll(false)}
              style={styles.confirmCancelBtn}
            >
              <Text style={styles.confirmCancelText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              accessibilityRole="button"
              onPress={() => {
                setConfirmClearAll(false);
                onReturnAllToVault();
              }}
              style={styles.confirmProceedBtn}
            >
              <Text style={styles.confirmProceedText}>Confirm Return All</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* Empty Active Tally State */}
      {activePrograms.length === 0 ? (
        <View style={styles.emptyCard}>
          <View style={styles.emptyIconBox}>
            <Trophy size={24} color="#0F766E" />
          </View>
          <Text style={styles.emptyTitle}>No programs selected for tallying yet</Text>
          <Text style={styles.emptySub}>
            Pick individual program results one by one from the Pre-Saved Vault using &ldquo;Add to Tally&rdquo;. Unit totals and reconciliation checks will calculate live here.
          </Text>
        </View>
      ) : (
        <View style={{ gap: 14 }}>
          {/* Live Unit Standings Tally Table */}
          <View style={styles.standingsCard} testID="active-tally-unit-standings">
            <View style={styles.standingsHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Trophy size={16} color="#B45309" />
                <Text style={styles.cardHeading}>Live Unit Standings (Selected Programs Only)</Text>
              </View>
              <Text style={styles.standingsMeta}>
                {tally.summary.total_points} pts across {tally.summary.active_programs}{' '}
                {tally.summary.active_programs === 1 ? 'program' : 'programs'}
              </Text>
            </View>

            <View style={styles.tableHead}>
              <Text style={[styles.th, { width: 42 }]}>Rank</Text>
              <Text style={[styles.th, { flex: 1 }]}>Unit / Team</Text>
              <Text style={[styles.th, { width: 76, textAlign: 'center' }]}>1 / 2 / 3</Text>
              <Text style={[styles.th, { width: 58, textAlign: 'center' }]}>Items</Text>
              <Text style={[styles.th, { width: 72, textAlign: 'right' }]}>Points</Text>
            </View>

            {tally.unitStandings.map((unit) => {
              const isOpen = expandedUnit === unit.organisation_name;
              return (
                <View key={unit.organisation_name} style={styles.unitRowWrap}>
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel={`Toggle point breakdown for ${unit.organisation_name}`}
                    onPress={() => setExpandedUnit(isOpen ? null : unit.organisation_name)}
                    style={styles.unitRow}
                  >
                    <View style={[styles.rankCell, unit.rank === 1 && styles.rankCellGold]}>
                      <Text style={[styles.rankText, unit.rank === 1 && styles.rankTextGold]}>
                        #{unit.rank}
                      </Text>
                    </View>
                    <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Text style={styles.unitName} numberOfLines={1}>
                        {unit.organisation_name}
                      </Text>
                      {isOpen ? (
                        <ChevronUp size={14} color="#64748B" />
                      ) : (
                        <ChevronDown size={14} color="#64748B" />
                      )}
                    </View>
                    <Text style={styles.podiumCell}>
                      {unit.first_count}/{unit.second_count}/{unit.third_count}
                    </Text>
                    <Text style={styles.itemsCell}>{unit.program_count}</Text>
                    <Text style={styles.pointsCell}>{unit.total_points}</Text>
                  </TouchableOpacity>

                  {isOpen && (
                    <View style={styles.unitAuditTrail}>
                      {unit.contributions.map((c, idx) => (
                        <View key={`${c.staged_id}-${idx}`} style={styles.auditRow}>
                          <Text style={styles.auditProgram} numberOfLines={1}>
                            {c.item_code ? `${c.item_code} · ` : ''}{c.item_name} ({c.category_name})
                          </Text>
                          <Text style={styles.auditDetail}>
                            {c.rank > 0 ? `#${c.rank}` : 'Grade'} · {c.participant_name} · {c.grade}
                          </Text>
                          <Text style={styles.auditPts}>+{c.points} pts</Text>
                        </View>
                      ))}
                    </View>
                  )}
                </View>
              );
            })}
          </View>

          {/* Status Filter Row for Selected Programs */}
          <View style={styles.filterStrip}>
            {(
              [
                { key: 'all', label: `All (${tally.summary.active_programs})` },
                { key: 'pending', label: `Pending (${tally.summary.pending_programs})` },
                { key: 'verified', label: `Verified (${tally.summary.verified_programs})` },
                { key: 'flagged', label: `Flagged (${tally.summary.flagged_programs})` },
              ] as const
            ).map((tab) => {
              const selected = statusFilter === tab.key;
              return (
                <TouchableOpacity
                  key={tab.key}
                  accessibilityRole="button"
                  onPress={() => onStatusFilterChange(tab.key)}
                  style={[styles.filterChip, selected && styles.filterChipActive]}
                >
                  <Text style={[styles.filterChipText, selected && styles.filterChipTextActive]}>
                    {tab.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Active Tally Programs Reconciliation Queue */}
          <View style={{ gap: 10 }}>
            {visiblePrograms.map((program, idx) => {
              const isExpanded = expandedProgramId === program.id;
              const issues = tally.issuesByProgramId[program.id] ?? [];
              const badge = STATUS_BADGE[program.reconciliation_status] ?? STATUS_BADGE.pending;
              const isBusy = busyId === program.id;
              const draftNote =
                noteDrafts[program.id] !== undefined
                  ? noteDrafts[program.id]
                  : program.reconciliation_notes;
              const noteDirty = draftNote !== program.reconciliation_notes;

              return (
                <View key={program.id} style={styles.programCard} testID={`active-program-${program.id}`}>
                  <View style={styles.programTop}>
                    <View style={styles.orderPill}>
                      <Text style={styles.orderPillText}>#{idx + 1}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <View style={styles.programTitleRow}>
                        {!!program.item_code && (
                          <View style={styles.codeTag}>
                            <Text style={styles.codeTagText}>{program.item_code}</Text>
                          </View>
                        )}
                        <Text style={styles.programName} numberOfLines={1}>
                          {program.item_name}
                        </Text>
                      </View>
                      <Text style={styles.programMeta}>
                        {program.category_name} · {program.winner_count}{' '}
                        {program.winner_count === 1 ? 'winner' : 'winners'} · {program.total_points} pts
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.statusBadge,
                        { backgroundColor: badge.bg, borderColor: badge.border },
                      ]}
                    >
                      <Text style={[styles.statusBadgeText, { color: badge.fg }]}>
                        {badge.label}
                      </Text>
                    </View>
                  </View>

                  {/* Audit Warnings */}
                  {issues.length > 0 && (
                    <View style={styles.auditAlertBox}>
                      <AlertTriangle size={14} color="#B45309" />
                      <Text style={styles.auditAlertText}>
                        {issues.map((i) => i.message).join(' • ')}
                      </Text>
                    </View>
                  )}

                  {/* Quick Winner Summary Strip */}
                  <View style={styles.winnerStrip}>
                    {program.entries_json.slice(0, 3).map((e) => (
                      <View key={e.id} style={styles.winnerTag}>
                        <Text style={styles.winnerTagText} numberOfLines={1}>
                          {e.rank > 0 ? `#${e.rank} ` : ''}{e.participant_name || e.organisation_name}
                          {e.organisation_name ? ` (${e.organisation_name})` : ''} · {e.points} pts
                        </Text>
                      </View>
                    ))}
                    {program.entries_json.length > 3 && (
                      <Text style={styles.moreText}>+{program.entries_json.length - 3} more</Text>
                    )}
                  </View>

                  {/* Action Controls Row */}
                  <View style={styles.actionRow}>
                    <View style={styles.reconcileBtns}>
                      <TouchableOpacity
                        accessibilityRole="button"
                        accessibilityLabel={`Mark ${program.item_name} Verified`}
                        disabled={isBusy}
                        onPress={() =>
                          onUpdateReconciliation(program, {
                            reconciliation_status:
                              program.reconciliation_status === 'verified' ? 'pending' : 'verified',
                          })
                        }
                        style={[
                          styles.verifyBtn,
                          program.reconciliation_status === 'verified' && styles.verifyBtnActive,
                        ]}
                      >
                        <CheckCircle2
                          size={14}
                          color={program.reconciliation_status === 'verified' ? '#FFFFFF' : '#15803D'}
                        />
                        <Text
                          style={[
                            styles.verifyBtnText,
                            program.reconciliation_status === 'verified' && { color: '#FFFFFF' },
                          ]}
                        >
                          {program.reconciliation_status === 'verified' ? 'Verified' : 'Verify'}
                        </Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        accessibilityRole="button"
                        accessibilityLabel={`Flag ${program.item_name} for Review`}
                        disabled={isBusy}
                        onPress={() =>
                          onUpdateReconciliation(program, {
                            reconciliation_status:
                              program.reconciliation_status === 'flagged' ? 'pending' : 'flagged',
                          })
                        }
                        style={[
                          styles.flagBtn,
                          program.reconciliation_status === 'flagged' && styles.flagBtnActive,
                        ]}
                      >
                        <Flag
                          size={13}
                          color={program.reconciliation_status === 'flagged' ? '#FFFFFF' : '#B91C1C'}
                        />
                        <Text
                          style={[
                            styles.flagBtnText,
                            program.reconciliation_status === 'flagged' && { color: '#FFFFFF' },
                          ]}
                        >
                          {program.reconciliation_status === 'flagged' ? 'Flagged' : 'Flag'}
                        </Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        accessibilityRole="button"
                        accessibilityLabel={`Inspect details for ${program.item_name}`}
                        onPress={() => setExpandedProgramId(isExpanded ? null : program.id)}
                        style={styles.ghostBtn}
                      >
                        <Text style={styles.ghostBtnText}>{isExpanded ? 'Hide' : 'Audit'}</Text>
                        {isExpanded ? (
                          <ChevronUp size={14} color="#475569" />
                        ) : (
                          <ChevronDown size={14} color="#475569" />
                        )}
                      </TouchableOpacity>

                      <TouchableOpacity
                        accessibilityRole="button"
                        accessibilityLabel={`Edit ${program.item_name}`}
                        onPress={() => onEditProgram(program)}
                        style={styles.ghostBtn}
                      >
                        <Edit3 size={13} color="#475569" />
                      </TouchableOpacity>
                    </View>

                    <TouchableOpacity
                      accessibilityRole="button"
                      accessibilityLabel={`Return ${program.item_name} to Vault`}
                      disabled={isBusy}
                      onPress={() => onReturnToVault(program)}
                      style={styles.returnBtn}
                    >
                      <ArrowLeft size={13} color="#475569" />
                      <Text style={styles.returnBtnText}>Return to Vault</Text>
                    </TouchableOpacity>
                  </View>

                  {/* Expanded Audit & Notes Drawer */}
                  {isExpanded && (
                    <View style={styles.expandedDrawer}>
                      <View style={styles.detailTableHead}>
                        <Text style={[styles.dth, { width: 44 }]}>Rank</Text>
                        <Text style={[styles.dth, { flex: 1.3 }]}>Participant</Text>
                        <Text style={[styles.dth, { flex: 1 }]}>Unit</Text>
                        <Text style={[styles.dth, { width: 52, textAlign: 'center' }]}>Grade</Text>
                        <Text style={[styles.dth, { width: 54, textAlign: 'right' }]}>Pts</Text>
                      </View>
                      {program.entries_json.map((e) => (
                        <View key={e.id} style={styles.detailRow}>
                          <Text style={[styles.dtd, { width: 44, fontFamily: 'Outfit_700Bold' }]}>
                            {e.rank > 0 ? `#${e.rank}` : '—'}
                          </Text>
                          <Text style={[styles.dtd, { flex: 1.3 }]}>
                            {e.participant_name || '—'}
                            {e.chest_number ? ` (#${e.chest_number})` : ''}
                          </Text>
                          <Text style={[styles.dtd, { flex: 1 }]}>{e.organisation_name || 'Unassigned'}</Text>
                          <Text style={[styles.dtd, { width: 52, textAlign: 'center' }]}>{e.grade || '—'}</Text>
                          <Text style={[styles.dtd, { width: 54, textAlign: 'right', fontFamily: 'Outfit_700Bold' }]}>
                            {e.points}
                          </Text>
                        </View>
                      ))}

                      <View style={styles.noteRow}>
                        <TextInput
                          accessibilityLabel={`Reconciliation note for ${program.item_name}`}
                          value={draftNote}
                          onChangeText={(text) =>
                            setNoteDrafts((prev) => ({ ...prev, [program.id]: text }))
                          }
                          placeholder="Add reconciliation note or judge sheet verification memo..."
                          placeholderTextColor="#94A3B8"
                          style={styles.noteInput}
                        />
                        <TouchableOpacity
                          accessibilityRole="button"
                          accessibilityLabel={`Save note for ${program.item_name}`}
                          disabled={!noteDirty || isBusy}
                          onPress={() =>
                            onUpdateReconciliation(program, { reconciliation_notes: draftNote })
                          }
                          style={[styles.saveNoteBtn, !noteDirty && styles.disabledBtn]}
                        >
                          <Save size={13} color="#FFFFFF" />
                          <Text style={styles.saveNoteText}>Save Note</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  )}
                </View>
              );
            })}
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#D6E4E5',
    padding: 16,
    gap: 14,
  },
  panelHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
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
  countBadge: {
    backgroundColor: '#CCFBF1',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  countBadgeText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 12,
    color: '#0F766E',
  },
  panelSubtitle: {
    fontFamily: 'Outfit_400Regular',
    fontSize: 12,
    color: '#64748B',
    marginTop: 3,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  exportBtn: {
    height: 34,
    paddingHorizontal: 12,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    backgroundColor: '#EFF6FF',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  exportBtnText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 12,
    color: ui.colors.primary,
  },
  clearBtn: {
    height: 34,
    paddingHorizontal: 10,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  clearBtnText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 12,
    color: '#64748B',
  },
  disabledBtn: {
    opacity: 0.45,
  },
  confirmStrip: {
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 10,
    padding: 12,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  confirmText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 12,
    color: '#92400E',
    flex: 1,
    minWidth: 200,
  },
  confirmCancelBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  confirmCancelText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 12,
    color: '#475569',
  },
  confirmProceedBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#B45309',
  },
  confirmProceedText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 12,
    color: '#FFFFFF',
  },
  emptyCard: {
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
  emptyIconBox: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: '#CCFBF1',
    alignItems: 'center',
    justifyContent: 'center',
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
  standingsCard: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    backgroundColor: '#FBFCFE',
    overflow: 'hidden',
  },
  standingsHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: '#F8FAFC',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  cardHeading: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 13,
    color: '#181B34',
  },
  standingsMeta: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 12,
    color: '#0F766E',
  },
  tableHead: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
  },
  th: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 11,
    color: '#64748B',
    textTransform: 'uppercase',
  },
  unitRowWrap: {
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  unitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: '#FFFFFF',
  },
  rankCell: {
    width: 34,
    marginRight: 8,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
  },
  rankCellGold: {
    backgroundColor: '#FEF3C7',
  },
  rankText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 12,
    color: '#475569',
  },
  rankTextGold: {
    color: '#B45309',
  },
  unitName: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 13,
    color: '#181B34',
  },
  podiumCell: {
    width: 76,
    textAlign: 'center',
    fontFamily: 'Outfit_400Regular',
    fontSize: 12,
    color: '#64748B',
  },
  itemsCell: {
    width: 58,
    textAlign: 'center',
    fontFamily: 'Outfit_700Bold',
    fontSize: 12,
    color: '#334155',
  },
  pointsCell: {
    width: 72,
    textAlign: 'right',
    fontFamily: 'Outfit_700Bold',
    fontSize: 14,
    color: ui.colors.primary,
  },
  unitAuditTrail: {
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 14,
    paddingVertical: 8,
    gap: 5,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  auditRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  auditProgram: {
    flex: 1.2,
    fontFamily: 'Outfit_700Bold',
    fontSize: 12,
    color: '#1E293B',
  },
  auditDetail: {
    flex: 1,
    fontFamily: 'Outfit_400Regular',
    fontSize: 11,
    color: '#64748B',
  },
  auditPts: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 12,
    color: '#0F766E',
  },
  filterStrip: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  filterChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
  },
  filterChipActive: {
    borderColor: '#0F766E',
    backgroundColor: '#0F766E',
  },
  filterChipText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 12,
    color: '#475569',
  },
  filterChipTextActive: {
    color: '#FFFFFF',
  },
  programCard: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    padding: 12,
    gap: 10,
  },
  programTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  orderPill: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  orderPillText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 12,
    color: ui.colors.primary,
  },
  programTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  codeTag: {
    backgroundColor: '#F1F5F9',
    borderRadius: 5,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  codeTagText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 11,
    color: '#334155',
  },
  programName: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 14,
    color: '#181B34',
    flex: 1,
  },
  programMeta: {
    fontFamily: 'Outfit_400Regular',
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  statusBadge: {
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  statusBadgeText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 11,
  },
  auditAlertBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  auditAlertText: {
    fontFamily: 'Outfit_400Regular',
    fontSize: 12,
    color: '#92400E',
    flex: 1,
  },
  winnerStrip: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  winnerTag: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 7,
    paddingHorizontal: 8,
    paddingVertical: 4,
    maxWidth: '100%',
  },
  winnerTagText: {
    fontFamily: 'Outfit_400Regular',
    fontSize: 12,
    color: '#334155',
  },
  moreText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 11,
    color: '#64748B',
  },
  actionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  reconcileBtns: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  verifyBtn: {
    height: 32,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#86EFAC',
    backgroundColor: '#ECFDF5',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  verifyBtnActive: {
    backgroundColor: '#15803D',
    borderColor: '#15803D',
  },
  verifyBtnText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 12,
    color: '#15803D',
  },
  flagBtn: {
    height: 32,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#FECACA',
    backgroundColor: '#FEF2F2',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  flagBtnActive: {
    backgroundColor: '#B91C1C',
    borderColor: '#B91C1C',
  },
  flagBtnText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 12,
    color: '#B91C1C',
  },
  ghostBtn: {
    height: 32,
    paddingHorizontal: 9,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  ghostBtnText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 12,
    color: '#475569',
  },
  returnBtn: {
    height: 32,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  returnBtnText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 12,
    color: '#475569',
  },
  expandedDrawer: {
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 10,
    gap: 6,
  },
  detailTableHead: {
    flexDirection: 'row',
    paddingBottom: 5,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  dth: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 11,
    color: '#64748B',
    textTransform: 'uppercase',
  },
  detailRow: {
    flexDirection: 'row',
    paddingVertical: 4,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  dtd: {
    fontFamily: 'Outfit_400Regular',
    fontSize: 12,
    color: '#1E293B',
  },
  noteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 6,
  },
  noteInput: {
    flex: 1,
    height: 36,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 10,
    fontFamily: 'Outfit_400Regular',
    fontSize: 12,
    color: '#181B34',
  },
  saveNoteBtn: {
    height: 36,
    paddingHorizontal: 12,
    borderRadius: 8,
    backgroundColor: ui.colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  saveNoteText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 12,
    color: '#FFFFFF',
  },
});
