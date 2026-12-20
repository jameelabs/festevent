import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  Edit3,
  Globe,
  Printer,
  RotateCcw,
  Sparkles,
  Trophy,
} from 'lucide-react-native';
import { ui } from '@/constants/designSystem';
import {
  buildPublishConfirmationSummary,
  computeMilestoneStandings,
  computeProgramTeamScoreSummary,
  getMilestonePresets,
  isPlaceholderTeamName,
  isPublishedStage,
  isStagingStage,
  type ActiveTallyComputation,
  type FestivalTeamOption,
  type MilestoneExportFormat,
  type MilestoneReport,
  type ProjectedScoreboardResult,
  type PublicBaselineTeam,
  type StagedProgramResult,
} from '@/core/utils/resultTallyEngine';

export interface LiveTeamScoreboardProps {
  activePrograms: StagedProgramResult[];
  stagedPrograms?: StagedProgramResult[];
  allPrograms?: StagedProgramResult[];
  festivalTeams?: FestivalTeamOption[];
  projected: ProjectedScoreboardResult;
  publishedCount?: number;
  onDownloadPublished?: () => void;
  onPrintMilestone?: (report: MilestoneReport, format: MilestoneExportFormat) => void;
  onDownloadMilestoneCsv?: (report: MilestoneReport, format: MilestoneExportFormat) => void;
}

export function LiveTeamScoreboard({
  activePrograms,
  stagedPrograms = [],
  allPrograms,
  festivalTeams,
  projected,
  publishedCount = 0,
  onDownloadPublished,
  onPrintMilestone,
  onDownloadMilestoneCsv,
}: LiveTeamScoreboardProps) {
  const { width } = useWindowDimensions();
  const isCompactMobile = width < 520;
  const colRankW = isCompactMobile ? 52 : 66;
  const colCurrW = isCompactMobile ? 48 : 82;
  const colAddW = isCompactMobile ? 54 : 84;
  const colTotalW = isCompactMobile ? 60 : 94;

  const [expandedTeam, setExpandedTeam] = useState<string | null>(null);
  const [showMilestonePanel, setShowMilestonePanel] = useState(false);
  const [milestoneCount, setMilestoneCount] = useState<number>(5);
  const [customMilestoneInput, setCustomMilestoneInput] = useState<string>('');
  const [milestoneFormat, setMilestoneFormat] = useState<MilestoneExportFormat>('grand_total');

  const milestoneSource = allPrograms ?? activePrograms;
  const totalMilestoneAvailable = useMemo(
    () =>
      milestoneSource.filter(
        (p) => isPublishedStage(p.workflow_stage) || isStagingStage(p.workflow_stage),
      ).length,
    [milestoneSource],
  );
  const milestonePresets = useMemo(
    () => getMilestonePresets(totalMilestoneAvailable),
    [totalMilestoneAvailable],
  );
  const milestoneReport = useMemo(
    () => computeMilestoneStandings(milestoneSource, milestoneCount, festivalTeams),
    [milestoneSource, milestoneCount, festivalTeams],
  );

  // Exclude any null, empty, or "Unassigned" entries defensively at render time as well
  const visibleRows = useMemo(
    () =>
      projected.rows.filter(
        (row) => row.organisation_name && !isPlaceholderTeamName(row.organisation_name),
      ),
    [projected.rows],
  );

  const handleSelectPreset = (preset: number) => {
    setMilestoneCount(preset);
    setCustomMilestoneInput('');
  };

  const handleCustomMilestoneChange = (text: string) => {
    const cleaned = text.replace(/[^0-9]/g, '');
    setCustomMilestoneInput(cleaned);
    const parsed = parseInt(cleaned, 10);
    if (Number.isFinite(parsed) && parsed > 0) {
      setMilestoneCount(parsed);
    }
  };

  return (
    <View style={styles.container} testID="live-team-scoreboard">
      {/* Header Bar */}
      <View style={styles.panelHeader}>
        <View style={{ flex: 1, minWidth: 220 }}>
          <View style={styles.titleRow}>
            <Trophy size={18} color="#00854D" />
            <Text style={styles.panelTitle}>Live Scoreboard</Text>
            <View style={styles.sortOrderBadge}>
              <Text style={styles.sortOrderBadgeText}>Highest → Lowest</Text>
            </View>
          </View>
          <Text style={styles.panelSubtitle}>
            {projected.programs_in_tally > 0
              ? `Published (${projected.total_current_points} pts) + Staged (+${projected.total_added_points} pts from ${projected.programs_in_tally} ${projected.programs_in_tally === 1 ? 'program' : 'programs'}) = ${projected.total_projected_points} pts post-publish preview.`
              : `Starts from Published Totals (${projected.total_current_points} pts). Click "Stage" on any program below to preview exact post-publish team standings live.`}
          </Text>
        </View>

        <View style={styles.headerActions}>
          {onDownloadPublished && (publishedCount > 0 || visibleRows.length > 0) && (
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Download Published Results CSV in Ranked Order"
              onPress={onDownloadPublished}
              style={styles.downloadPublishedBtn}
              testID="download-published-results-top-btn"
            >
              <Download size={14} color="#065F46" />
              <Text style={styles.downloadPublishedBtnText}>Download Published</Text>
            </TouchableOpacity>
          )}
          {(onPrintMilestone || onDownloadMilestoneCsv) && (
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Milestone Printout and Download"
              onPress={() => setShowMilestonePanel((prev) => !prev)}
              style={[
                styles.milestoneToggleBtn,
                showMilestonePanel && styles.milestoneToggleBtnActive,
              ]}
              testID="milestone-printout-toggle"
            >
              <Printer size={14} color={showMilestonePanel ? '#FFFFFF' : '#3730A3'} />
              <Text
                style={[
                  styles.milestoneToggleText,
                  showMilestonePanel && styles.milestoneToggleTextActive,
                ]}
              >
                Print / Download
              </Text>
              {showMilestonePanel ? (
                <ChevronUp size={13} color="#FFFFFF" />
              ) : (
                <ChevronDown size={13} color="#3730A3" />
              )}
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Leader Takeover Callout */}
      {projected.leader_changed && projected.projected_leader && (
        <View style={styles.leaderChangeStrip} testID="leader-change-banner">
          <Sparkles size={15} color="#00854D" />
          <Text style={styles.leaderChangeText}>
            New #1 Leader Preview: {projected.projected_leader.organisation_name} climbs to #1 with{' '}
            {projected.projected_leader.projected_points} pts (+{projected.projected_leader.added_points} pts)
          </Text>
        </View>
      )}

      {/* Ranked Team Scoreboard Table (Always Sorted Highest → Lowest) */}
      <View style={styles.scoreboardCard} testID="active-tally-unit-standings">
        <View style={styles.scoreboardHeader}>
          <View style={{ flex: 1, minWidth: 180, gap: 3 }}>
            <Text style={styles.scoreboardTitle}>
              Staged Scoreboard · Assigned Teams ({visibleRows.length})
            </Text>
            <Text style={styles.scoreboardMeta}>
              Published: {projected.total_current_points} pts
              {projected.total_added_points > 0
                ? `  ·  Staged: +${projected.total_added_points} pts  ·  Live Total: ${projected.total_projected_points} pts`
                : '  ·  Auto-sorts live on every Stage or Unstage'}
            </Text>
          </View>
        </View>

        {/* Staged Competitions included in this Live Scoreboard */}
        {stagedPrograms.length > 0 && (
          <View style={styles.liveStagedCompsBar} testID="live-staged-competitions">
            <Text style={styles.liveStagedCompsLabel}>
              Staged Competitions ({stagedPrograms.length}):
            </Text>
            <View style={styles.liveStagedCompsList}>
              {stagedPrograms.map((prog) => (
                <View key={prog.id} style={styles.liveStagedCompChip}>
                  <Text style={styles.liveStagedCompName} numberOfLines={1}>
                    {prog.item_code ? `${prog.item_code} · ` : ''}
                    {prog.item_name}
                  </Text>
                  <Text style={[styles.liveStagedCompPts, styles.tabularNum]}>
                    +{prog.total_points}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* Inline Milestone Printout / Download Drawer */}
        {showMilestonePanel && (
          <View style={styles.milestoneDrawer} testID="milestone-printout-panel">
            <View style={styles.milestoneGroup}>
              <Text style={styles.milestoneLabel}>
                1. Choose Milestone ({totalMilestoneAvailable}{' '}
                {totalMilestoneAvailable === 1 ? 'program' : 'programs'} available)
              </Text>
              <View style={styles.milestonePresetRow}>
                {milestonePresets.map((preset) => {
                  const active = !customMilestoneInput && milestoneCount === preset;
                  return (
                    <TouchableOpacity
                      key={preset}
                      accessibilityRole="button"
                      accessibilityLabel={`After ${preset} Programs`}
                      onPress={() => handleSelectPreset(preset)}
                      style={[styles.milestoneChip, active && styles.milestoneChipActive]}
                      testID={`milestone-preset-${preset}`}
                    >
                      <Text
                        style={[
                          styles.milestoneChipText,
                          active && styles.milestoneChipTextActive,
                        ]}
                      >
                        After {preset}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
                <View style={styles.milestoneCustomWrap}>
                  <Text style={styles.milestoneCustomPrefix}>After</Text>
                  <TextInput
                    accessibilityLabel="Custom program milestone count"
                    value={customMilestoneInput}
                    onChangeText={handleCustomMilestoneChange}
                    placeholder="X"
                    placeholderTextColor="#94A3B8"
                    keyboardType="number-pad"
                    style={styles.milestoneCustomInput}
                    testID="milestone-custom-input"
                  />
                  <Text style={styles.milestoneCustomPrefix}>programs</Text>
                </View>
              </View>
            </View>

            <View style={styles.milestoneGroup}>
              <Text style={styles.milestoneLabel}>2. Choose Export Format</Text>
              <View style={styles.milestoneFormatRow}>
                <TouchableOpacity
                  accessibilityRole="radio"
                  accessibilityState={{ checked: milestoneFormat === 'grand_total' }}
                  onPress={() => setMilestoneFormat('grand_total')}
                  style={[
                    styles.milestoneFormatCard,
                    milestoneFormat === 'grand_total' && styles.milestoneFormatCardActive,
                  ]}
                  testID="milestone-format-grand-total"
                >
                  <Text
                    style={[
                      styles.milestoneFormatTitle,
                      milestoneFormat === 'grand_total' && styles.milestoneFormatTitleActive,
                    ]}
                  >
                    Grand Total Only
                  </Text>
                  <Text style={styles.milestoneFormatSub}>
                    Team rankings and cumulative totals only
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  accessibilityRole="radio"
                  accessibilityState={{ checked: milestoneFormat === 'detailed' }}
                  onPress={() => setMilestoneFormat('detailed')}
                  style={[
                    styles.milestoneFormatCard,
                    milestoneFormat === 'detailed' && styles.milestoneFormatCardActive,
                  ]}
                  testID="milestone-format-detailed"
                >
                  <Text
                    style={[
                      styles.milestoneFormatTitle,
                      milestoneFormat === 'detailed' && styles.milestoneFormatTitleActive,
                    ]}
                  >
                    Detailed Printout
                  </Text>
                  <Text style={styles.milestoneFormatSub}>
                    Rankings, totals &amp; every included program
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            <View style={styles.milestonePreviewBar} testID="milestone-preview-summary">
              <Text style={styles.milestonePreviewText}>
                <Text style={styles.milestonePreviewStrong}>{milestoneReport.label}</Text>
                {' · '}
                {milestoneReport.included_count} of {milestoneReport.total_available_programs}{' '}
                counted · {milestoneReport.total_points} pts
                {milestoneReport.standings[0]
                  ? ` · Leader: ${milestoneReport.standings[0].organisation_name} (${milestoneReport.standings[0].total_points} pts)`
                  : ''}
              </Text>
            </View>

            <View style={styles.milestoneActionRow}>
              {onPrintMilestone && (
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel="Print or Save Milestone PDF"
                  disabled={milestoneReport.included_count === 0}
                  onPress={() => onPrintMilestone(milestoneReport, milestoneFormat)}
                  style={[
                    styles.milestonePrintBtn,
                    milestoneReport.included_count === 0 && styles.disabledBtn,
                  ]}
                  testID="milestone-print-btn"
                >
                  <Printer size={14} color="#FFFFFF" />
                  <Text style={styles.milestonePrintBtnText}>Print / Save PDF</Text>
                </TouchableOpacity>
              )}
              {onDownloadMilestoneCsv && (
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel="Download Milestone CSV"
                  disabled={milestoneReport.included_count === 0}
                  onPress={() => onDownloadMilestoneCsv(milestoneReport, milestoneFormat)}
                  style={[
                    styles.milestoneCsvBtn,
                    milestoneReport.included_count === 0 && styles.disabledBtn,
                  ]}
                  testID="milestone-csv-btn"
                >
                  <Download size={14} color="#3730A3" />
                  <Text style={styles.milestoneCsvBtnText}>Download CSV</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        )}

        {visibleRows.length === 0 ? (
          <View style={styles.emptyBoard}>
            <Trophy size={22} color="#94A3B8" />
            <Text style={styles.emptyBoardTitle}>No assigned team scores yet</Text>
            <Text style={styles.emptyBoardSub}>
              Move uploaded programs from Waiting to Tally into Team Marks, then click &ldquo;Stage&rdquo; to preview assigned team standings live here.
            </Text>
          </View>
        ) : (
          <View>
            {!isCompactMobile && (
              <View style={styles.tableHead}>
                <Text style={[styles.th, { width: colRankW }]}>Rank</Text>
                <Text style={[styles.th, { flex: 1 }]}>Team</Text>
                <Text style={[styles.th, styles.tabularNum, { width: colCurrW, textAlign: 'right' }]}>
                  Published
                </Text>
                <Text style={[styles.th, styles.tabularNum, { width: colAddW, textAlign: 'right' }]}>
                  Staged
                </Text>
                <Text style={[styles.th, styles.tabularNum, { width: colTotalW, textAlign: 'right' }]}>
                  Total Marks
                </Text>
              </View>
            )}

            {visibleRows.map((team) => {
              const isOpen = expandedTeam === team.organisation_name;
              const hasGain = team.added_points > 0;
              return (
                <View
                  key={team.organisation_id || team.organisation_name}
                  style={[styles.teamRowWrap, hasGain && styles.teamRowGained]}
                >
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel={`Toggle point breakdown for ${team.organisation_name}`}
                    disabled={team.contributions.length === 0}
                    onPress={() =>
                      team.contributions.length > 0 &&
                      setExpandedTeam(isOpen ? null : team.organisation_name)
                    }
                    style={isCompactMobile ? styles.teamRowMobile : styles.teamRow}
                  >
                    {isCompactMobile ? (
                      <>
                        <View style={styles.mobileScoreTop}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1, minWidth: 0 }}>
                            <Text
                              style={[
                                styles.rankNum,
                                styles.tabularNum,
                                team.projected_rank === 1 && styles.rankNumFirst,
                              ]}
                            >
                              #{team.projected_rank}
                            </Text>
                            {team.is_new_to_board && hasGain ? (
                              <View style={styles.newPill}>
                                <Text style={styles.newPillText}>NEW</Text>
                              </View>
                            ) : team.rank_delta > 0 ? (
                              <View style={styles.upPill}>
                                <ArrowUp size={10} color="#00854D" />
                                <Text style={[styles.upPillText, styles.tabularNum]}>
                                  {team.rank_delta}
                                </Text>
                              </View>
                            ) : team.rank_delta < 0 ? (
                              <View style={styles.downPill}>
                                <ArrowDown size={10} color="#BE123C" />
                                <Text style={[styles.downPillText, styles.tabularNum]}>
                                  {Math.abs(team.rank_delta)}
                                </Text>
                              </View>
                            ) : null}
                            <Text style={[styles.teamName, { flex: 1 }]} numberOfLines={1}>
                              {team.organisation_name}
                            </Text>
                          </View>
                          <Text
                            style={[
                              styles.projectedPtsCell,
                              styles.tabularNum,
                              { width: 'auto' },
                              hasGain && styles.projectedPtsCellHighlight,
                            ]}
                          >
                            {team.projected_points} pts
                          </Text>
                        </View>
                        <View style={styles.mobileScoreBottom}>
                          <Text style={[styles.mobileScoreSub, styles.tabularNum]}>
                            Published: {team.current_points}
                          </Text>
                          {hasGain && (
                            <View style={styles.addedPill}>
                              <Text style={[styles.addedPillText, styles.tabularNum]}>
                                +{team.added_points} staged
                              </Text>
                            </View>
                          )}
                          {team.contributions.length > 0 && (
                            <View style={styles.expandHintRow}>
                              <Text style={styles.expandHintText}>
                                {team.added_program_count}{' '}
                                {team.added_program_count === 1 ? 'program' : 'programs'}
                              </Text>
                              {isOpen ? (
                                <ChevronUp size={13} color="#64748B" />
                              ) : (
                                <ChevronDown size={13} color="#64748B" />
                              )}
                            </View>
                          )}
                        </View>
                      </>
                    ) : (
                      <>
                        {/* Rank + Movement */}
                        <View style={[styles.rankCol, { width: colRankW }]}>
                          <Text
                            style={[
                              styles.rankNum,
                              styles.tabularNum,
                              team.projected_rank === 1 && styles.rankNumFirst,
                            ]}
                          >
                            #{team.projected_rank}
                          </Text>
                          {team.is_new_to_board && hasGain ? (
                            <View style={styles.newPill}>
                              <Text style={styles.newPillText}>NEW</Text>
                            </View>
                          ) : team.rank_delta > 0 ? (
                            <View style={styles.upPill}>
                              <ArrowUp size={10} color="#00854D" />
                              <Text style={[styles.upPillText, styles.tabularNum]}>
                                {team.rank_delta}
                              </Text>
                            </View>
                          ) : team.rank_delta < 0 ? (
                            <View style={styles.downPill}>
                              <ArrowDown size={10} color="#BE123C" />
                              <Text style={[styles.downPillText, styles.tabularNum]}>
                                {Math.abs(team.rank_delta)}
                              </Text>
                            </View>
                          ) : null}
                        </View>

                        {/* Team Name */}
                        <View style={styles.teamNameCol}>
                          <Text style={styles.teamName} numberOfLines={1}>
                            {team.organisation_name}
                          </Text>
                          {team.contributions.length > 0 && (
                            <View style={styles.expandHintRow}>
                              <Text style={styles.expandHintText}>
                                {team.added_program_count}{' '}
                                {team.added_program_count === 1 ? 'staged program' : 'staged programs'}
                              </Text>
                              {isOpen ? (
                                <ChevronUp size={13} color="#64748B" />
                              ) : (
                                <ChevronDown size={13} color="#64748B" />
                              )}
                            </View>
                          )}
                        </View>

                        {/* Published Points */}
                        <Text style={[styles.currentPtsCell, styles.tabularNum, { width: colCurrW }]}>
                          {team.current_points}
                        </Text>

                        {/* Staged Points */}
                        <View style={[styles.addedCol, { width: colAddW }]}>
                          {hasGain ? (
                            <View style={styles.addedPill}>
                              <Text style={[styles.addedPillText, styles.tabularNum]}>
                                +{team.added_points}
                              </Text>
                            </View>
                          ) : (
                            <Text style={[styles.noGainText, styles.tabularNum]}>—</Text>
                          )}
                        </View>

                        {/* Live Total Marks */}
                        <Text
                          style={[
                            styles.projectedPtsCell,
                            styles.tabularNum,
                            { width: colTotalW },
                            hasGain && styles.projectedPtsCellHighlight,
                          ]}
                        >
                          {team.projected_points}
                        </Text>
                      </>
                    )}
                  </TouchableOpacity>

                  {/* Breakdown of staged points for this team */}
                  {isOpen && team.contributions.length > 0 && (
                    <View style={styles.breakdownDrawer}>
                      {team.contributions.map((c, idx) => (
                        <View key={`${c.staged_id}-${idx}`} style={styles.breakdownRow}>
                          <Text style={styles.breakdownProgram} numberOfLines={1}>
                            {c.item_name}
                          </Text>
                          <Text style={styles.breakdownDetail} numberOfLines={1}>
                            {c.rank > 0 ? `#${c.rank}` : 'Grade'} · {c.participant_name}
                            {c.grade && c.grade !== '-' ? ` · ${c.grade}` : ''}
                          </Text>
                          <Text style={[styles.breakdownPts, styles.tabularNum]}>
                            +{c.points} pts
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
    </View>
  );
}

interface ActiveTallyPanelProps {
  activePrograms: StagedProgramResult[];
  stagedProgramIds: ReadonlySet<string>;
  festivalTeams?: FestivalTeamOption[];
  tally: ActiveTallyComputation;
  projected: ProjectedScoreboardResult;
  baselineTeams: PublicBaselineTeam[];
  busyId: string | null;
  publishing: boolean;
  isMutationBusy?: boolean;
  onToggleStageProgram: (program: StagedProgramResult) => void;
  onReturnToWaiting: (program: StagedProgramResult) => void;
  onPublishPrograms: (programs: StagedProgramResult[]) => void;
  onEditProgram: (program: StagedProgramResult) => void;
  onExportCsv: () => void;
  onReturnAllToWaiting: () => void;
}

export function ActiveTallyPanel({
  activePrograms,
  stagedProgramIds,
  festivalTeams,
  tally,
  projected,
  baselineTeams,
  busyId,
  publishing,
  isMutationBusy = false,
  onToggleStageProgram,
  onReturnToWaiting,
  onPublishPrograms,
  onEditProgram,
  onExportCsv,
  onReturnAllToWaiting,
}: ActiveTallyPanelProps) {
  const [expandedProgramId, setExpandedProgramId] = useState<string | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [confirmPublishOpen, setConfirmPublishOpen] = useState(false);

  const stagedPrograms = useMemo(
    () => activePrograms.filter((p) => stagedProgramIds.has(p.id)),
    [activePrograms, stagedProgramIds],
  );
  const unstagedProgramsCount = activePrograms.length - stagedPrograms.length;

  const anyRequestInProgress = isMutationBusy || publishing || busyId !== null;
  const isPublishDisabled = stagedPrograms.length === 0 || anyRequestInProgress;

  const confirmSummary = useMemo(
    () =>
      confirmPublishOpen && stagedPrograms.length > 0
        ? buildPublishConfirmationSummary(stagedPrograms, baselineTeams)
        : '',
    [confirmPublishOpen, stagedPrograms, baselineTeams],
  );

  return (
    <View style={styles.container} testID="active-tally-section">
      {/* Team Marks Programs Header */}
      <View style={styles.panelHeader}>
        <View style={{ flex: 1, minWidth: 200 }}>
          <View style={styles.titleRow}>
            <Trophy size={18} color="#0073EA" />
            <Text style={styles.panelTitle}>Programs in Team Marks ({activePrograms.length})</Text>
            {stagedPrograms.length > 0 && (
              <View style={styles.stagedCountPill}>
                <Text style={styles.stagedCountPillText}>
                  {stagedPrograms.length} Staged
                </Text>
              </View>
            )}
          </View>
          <Text style={styles.panelSubtitle}>
            {activePrograms.length > 0
              ? `${stagedPrograms.length} of ${activePrograms.length} staged (+${projected.total_added_points} pts in Live Scoreboard). Toggle "Stage" / "Staged" to preview standings, or move any program back to Waiting to Tally.`
              : 'Move programs from Waiting to Tally into Team Marks, then toggle "Stage" to add their points to the Live Scoreboard.'}
          </Text>
        </View>

        {activePrograms.length > 0 && !confirmClearAll && (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Move all programs back to Waiting to Tally"
            disabled={anyRequestInProgress}
            onPress={() => {
              setConfirmPublishOpen(false);
              setConfirmClearAll(true);
            }}
            style={[styles.quietBtn, anyRequestInProgress && styles.disabledBtn]}
          >
            <RotateCcw size={13} color="#475569" />
            <Text style={styles.quietBtnText}>Return All to Waiting</Text>
          </TouchableOpacity>
        )}
      </View>

      {confirmClearAll && activePrograms.length > 0 && (
        <View style={styles.confirmStrip}>
          <Text style={styles.confirmText}>
            Move all {activePrograms.length} programs in this workspace back to Waiting to Tally? Your saved marks will not be deleted.
          </Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TouchableOpacity
              accessibilityRole="button"
              disabled={anyRequestInProgress}
              onPress={() => setConfirmClearAll(false)}
              style={styles.cancelBtn}
            >
              <Text style={styles.cancelBtnText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              accessibilityRole="button"
              disabled={anyRequestInProgress}
              onPress={() => {
                if (anyRequestInProgress) return;
                setConfirmClearAll(false);
                onReturnAllToWaiting();
              }}
              style={[styles.warnProceedBtn, anyRequestInProgress && styles.disabledBtn]}
            >
              <Text style={styles.warnProceedText}>Move All Back</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* Programs to Tally List */}
      <View style={styles.programsSection}>
        {activePrograms.length === 0 ? (
          <View style={styles.emptyTallyHint}>
            <Text style={styles.emptyTallyHintText}>
              Open <Text style={{ fontFamily: 'Outfit_700Bold' }}>Waiting to Tally</Text> and click <Text style={{ fontFamily: 'Outfit_700Bold', color: '#0073EA' }}>Move to Team Marks →</Text> on any program. Then click <Text style={{ fontFamily: 'Outfit_700Bold', color: '#0073EA' }}>Stage</Text> to preview its points in the Live Scoreboard and <Text style={{ fontFamily: 'Outfit_700Bold', color: '#00854D' }}>Publish</Text> when ready.
            </Text>
          </View>
        ) : (
          <View style={{ gap: 10 }}>
            {activePrograms.map((program) => {
              const isExpanded = expandedProgramId === program.id;
              const isStaged = stagedProgramIds.has(program.id);
              const issues = (tally.issuesByProgramId[program.id] ?? []).filter(
                (i) => i.code !== 'FLAGGED',
              );
              const isRowSpinning = busyId === program.id || busyId === '__all__';

              return (
                <View
                  key={program.id}
                  style={[styles.programCard, isStaged && styles.programCardStaged]}
                  testID={`active-program-${program.id}`}
                >
                  <View style={styles.programTop}>
                    <View style={{ flex: 1, minWidth: 160 }}>
                      <View style={styles.programTitleBadgeRow}>
                        <View style={isStaged ? styles.stagedBadgeActive : styles.readyToStageBadge}>
                          <Text
                            style={
                              isStaged ? styles.stagedBadgeActiveText : styles.readyToStageBadgeText
                            }
                          >
                            {isStaged ? 'Staged' : 'Unstaged'}
                          </Text>
                        </View>
                        <Text style={[styles.programName, { flex: 1 }]} numberOfLines={2}>
                          {program.item_code ? `${program.item_code} · ` : ''}
                          {program.item_name}
                        </Text>
                      </View>
                      <Text style={styles.programMeta}>
                        {program.category_name} · {program.winner_count}{' '}
                        {program.winner_count === 1 ? 'winner' : 'winners'} ·{' '}
                        <Text style={[styles.programPtsStrong, styles.tabularNum]}>
                          +{program.total_points} pts
                        </Text>
                      </Text>
                    </View>

                    {/* Primary Stage / Staged Toggle Button */}
                    <TouchableOpacity
                      accessibilityRole="button"
                      accessibilityLabel={
                        isStaged
                          ? `Staged — click to unstage ${program.item_name}`
                          : `Stage ${program.item_name} into Live Scoreboard`
                      }
                      accessibilityState={{ selected: isStaged, disabled: anyRequestInProgress }}
                      disabled={anyRequestInProgress}
                      onPress={() => {
                        if (anyRequestInProgress) return;
                        setConfirmPublishOpen(false);
                        onToggleStageProgram(program);
                      }}
                      style={[
                        isStaged ? styles.stagedToggleBtn : styles.stageToggleBtn,
                        anyRequestInProgress && styles.disabledBtn,
                      ]}
                      testID={`toggle-stage-${program.id}`}
                    >
                      {isStaged ? (
                        <>
                          <CheckCircle2 size={14} color="#FFFFFF" />
                          <Text style={styles.stagedToggleText}>Staged</Text>
                        </>
                      ) : (
                        <Text style={styles.stageToggleText}>Stage</Text>
                      )}
                    </TouchableOpacity>
                  </View>

                  {/* Per-Program Team Scores (Sorted Highest -> Lowest, Unassigned omitted) */}
                  {(() => {
                    const teamScores = computeProgramTeamScoreSummary(program, festivalTeams);
                    if (teamScores.length === 0) return null;
                    return (
                      <View style={styles.programTeamScoresRow} testID={`staged-team-scores-${program.id}`}>
                        {teamScores.map((ts) => (
                          <View key={ts.organisation_name} style={styles.programTeamScoreItem}>
                            <Text style={styles.programTeamScoreName} numberOfLines={1}>
                              {ts.organisation_name}
                            </Text>
                            <Text style={[styles.programTeamScorePts, styles.tabularNum]}>
                              +{ts.points}
                            </Text>
                          </View>
                        ))}
                      </View>
                    );
                  })()}

                  {/* Gentle Check Note if 0 pts / duplicate rank */}
                  {issues.filter((i) => i.code !== 'MISSING_UNIT').length > 0 && (
                    <View style={styles.checkAlert}>
                      <AlertTriangle size={14} color="#B45309" />
                      <Text style={styles.checkAlertText}>
                        {issues
                          .filter((i) => i.code !== 'MISSING_UNIT')
                          .map((i) => i.message)
                          .join(' · ')}
                      </Text>
                    </View>
                  )}

                  {/* Clean Winner Summary (zero clutter, no Unassigned) */}
                  <View style={styles.winnerListCompact}>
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
                          <Text style={styles.winnerRankStrong}>
                            {e.rank > 0 ? `#${e.rank}` : '•'}
                          </Text>{' '}
                          {displayParticipant}
                          {hasTeam && displayParticipant !== e.organisation_name
                            ? ` (${e.organisation_name})`
                            : ''}
                          {e.grade ? ` · ${e.grade}` : ''} ·{' '}
                          <Text style={[styles.winnerPtsStrong, styles.tabularNum]}>
                            {e.points} pts
                          </Text>
                        </Text>
                      );
                    })}
                    {program.entries_json.length > 3 && (
                      <Text style={styles.moreLine}>
                        +{program.entries_json.length - 3} more winners
                      </Text>
                    )}
                  </View>

                  {/* Bottom Action Strip (Revert to Waiting to Tally available on unstaged programs) */}
                  <View style={styles.cardFooter}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <TouchableOpacity
                        accessibilityRole="button"
                        accessibilityLabel={`View winners for ${program.item_name}`}
                        onPress={() => setExpandedProgramId(isExpanded ? null : program.id)}
                        style={styles.quietBtn}
                      >
                        <Text style={styles.quietBtnText}>
                          {isExpanded ? 'Hide Winners' : 'View Winners'}
                        </Text>
                        {isExpanded ? (
                          <ChevronUp size={13} color="#475569" />
                        ) : (
                          <ChevronDown size={13} color="#475569" />
                        )}
                      </TouchableOpacity>

                      <TouchableOpacity
                        accessibilityRole="button"
                        accessibilityLabel={`Edit ${program.item_name}`}
                        disabled={anyRequestInProgress}
                        onPress={() => onEditProgram(program)}
                        style={[styles.quietBtn, anyRequestInProgress && styles.disabledBtn]}
                      >
                        <Edit3 size={13} color="#475569" />
                        <Text style={styles.quietBtnText}>Edit</Text>
                      </TouchableOpacity>
                    </View>

                    <TouchableOpacity
                      accessibilityRole="button"
                      accessibilityLabel={
                        isStaged
                          ? `Deduct staged points and move ${program.item_name} back to Waiting to Tally`
                          : `Move ${program.item_name} back to Waiting to Tally`
                      }
                      accessibilityState={{ disabled: anyRequestInProgress }}
                      disabled={anyRequestInProgress}
                      onPress={() => {
                        if (anyRequestInProgress) return;
                        setConfirmPublishOpen(false);
                        onReturnToWaiting(program);
                      }}
                      style={[styles.removeBtn, anyRequestInProgress && styles.disabledBtn]}
                      testID={`return-to-waiting-${program.id}`}
                    >
                      {isRowSpinning ? (
                        <ActivityIndicator size="small" color="#475569" />
                      ) : (
                        <>
                          <ArrowLeft size={13} color="#475569" />
                          <Text style={styles.removeBtnText}>Move back to Waiting to Tally</Text>
                        </>
                      )}
                    </TouchableOpacity>
                  </View>

                  {/* Expanded Full Winner Table */}
                  {isExpanded && (
                    <View style={styles.expandedTable}>
                      <View style={styles.detailHead}>
                        <Text style={[styles.dth, { width: 42 }]}>Rank</Text>
                        <Text style={[styles.dth, { flex: 1.3 }]}>Participant</Text>
                        <Text style={[styles.dth, { flex: 1 }]}>Team</Text>
                        <Text style={[styles.dth, { width: 48, textAlign: 'center' }]}>Grade</Text>
                        <Text style={[styles.dth, styles.tabularNum, { width: 52, textAlign: 'right' }]}>
                          Pts
                        </Text>
                      </View>
                      {program.entries_json.map((e) => (
                        <View key={e.id} style={styles.detailRow}>
                          <Text style={[styles.dtd, { width: 42, fontFamily: 'Outfit_700Bold' }]}>
                            {e.rank > 0 ? `#${e.rank}` : '—'}
                          </Text>
                          <Text style={[styles.dtd, { flex: 1.3 }]}>
                            {e.participant_name || '—'}
                            {e.chest_number ? ` (#${e.chest_number})` : ''}
                          </Text>
                          <Text style={[styles.dtd, { flex: 1 }]}>
                            {e.organisation_name && !isPlaceholderTeamName(e.organisation_name)
                              ? e.organisation_name
                              : '—'}
                          </Text>
                          <Text style={[styles.dtd, { width: 48, textAlign: 'center' }]}>
                            {e.grade || '—'}
                          </Text>
                          <Text
                            style={[
                              styles.dtd,
                              styles.tabularNum,
                              { width: 52, textAlign: 'right', fontFamily: 'Outfit_700Bold' },
                            ]}
                          >
                            {e.points}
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

      {/* Inline Atomic Publish Confirmation Panel */}
      {confirmPublishOpen && stagedPrograms.length > 0 && (
        <View style={styles.publishConfirmCard} testID="publish-confirm-box">
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
            <View style={styles.publishConfirmIcon}>
              <Globe size={17} color="#00854D" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.publishConfirmTitle}>
                Publish {stagedPrograms.length} staged{' '}
                {stagedPrograms.length === 1 ? 'program' : 'programs'} to the official leaderboard?
              </Text>
              <Text style={styles.publishConfirmText}>{confirmSummary}</Text>
            </View>
          </View>
          <View style={styles.publishConfirmActions}>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Cancel publish"
              disabled={anyRequestInProgress}
              onPress={() => setConfirmPublishOpen(false)}
              style={[styles.cancelBtn, anyRequestInProgress && styles.disabledBtn]}
            >
              <Text style={styles.cancelBtnText}>Not Yet</Text>
            </TouchableOpacity>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Confirm and Publish"
              disabled={isPublishDisabled}
              onPress={() => {
                if (isPublishDisabled) return;
                setConfirmPublishOpen(false);
                onPublishPrograms(stagedPrograms);
              }}
              style={[styles.confirmPublishBtn, isPublishDisabled && styles.disabledBtn]}
              testID="confirm-publish-live-btn"
            >
              {publishing ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <>
                  <CheckCircle2 size={14} color="#FFFFFF" />
                  <Text style={styles.confirmPublishBtnText}>Confirm &amp; Publish</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* Publishing Action Footer */}
      <View style={styles.publishFooterBar} testID="tally-publish-footer">
        <View style={{ flex: 1, minWidth: 180 }}>
          <Text style={styles.publishFooterTitle}>
            {stagedPrograms.length > 0
              ? `${stagedPrograms.length} staged ${stagedPrograms.length === 1 ? 'program' : 'programs'} ready to publish`
              : 'No programs staged yet'}
          </Text>
          <Text style={styles.publishFooterSub}>
            {stagedPrograms.length > 0
              ? `+${projected.total_added_points} pts will move to Published Scoreboard as a new batch.${unstagedProgramsCount > 0 ? ` ${unstagedProgramsCount} unstaged ${unstagedProgramsCount === 1 ? 'program remains' : 'programs remain'} in Team Marks.` : ''}`
              : 'Click "Stage" on verified programs above to preview standings and enable Publish.'}
          </Text>
        </View>

        <View style={styles.publishFooterActions}>
          {activePrograms.length > 0 && (
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Download List CSV"
              onPress={onExportCsv}
              style={styles.downloadListBtn}
              testID="download-tally-list-btn"
            >
              <Download size={14} color="#334155" />
              <Text style={styles.downloadListBtnText}>Download List</Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={
              stagedPrograms.length > 0
                ? `Publish ${stagedPrograms.length} staged programs`
                : 'Publish (no staged programs)'
            }
            accessibilityState={{ disabled: isPublishDisabled }}
            disabled={isPublishDisabled}
            onPress={() => {
              if (isPublishDisabled) return;
              setConfirmClearAll(false);
              setConfirmPublishOpen(true);
            }}
            style={[styles.publishAllBtn, isPublishDisabled && styles.disabledBtn]}
            testID="publish-all-tally-btn"
          >
            {publishing ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <>
                <Globe size={15} color="#FFFFFF" />
                <Text style={styles.publishAllBtnText}>
                  {stagedPrograms.length > 0 ? `Publish (${stagedPrograms.length})` : 'Publish'}
                </Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E6E9EF',
    padding: 18,
    gap: 16,
  },
  panelHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E6E9EF',
    paddingBottom: 14,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  panelTitle: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 17,
    color: '#1E2433',
  },
  panelSubtitle: {
    fontFamily: 'Outfit_400Regular',
    fontSize: 13,
    color: '#5C667A',
    marginTop: 3,
    lineHeight: 19,
  },
  headerActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
    maxWidth: '100%',
    flexShrink: 1,
  },
  downloadPublishedBtn: {
    height: 40,
    paddingHorizontal: 13,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#A7F3D0',
    backgroundColor: '#ECFDF5',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  downloadPublishedBtnText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 12.5,
    color: '#065F46',
  },
  publishAllBtn: {
    height: 40,
    paddingHorizontal: 16,
    borderRadius: 10,
    backgroundColor: '#00854D',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  publishAllBtnText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 13,
    color: '#FFFFFF',
  },
  disabledBtn: {
    opacity: 0.5,
  },
  publishConfirmCard: {
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#6EE7B7',
    borderRadius: 12,
    padding: 14,
    gap: 12,
  },
  publishConfirmIcon: {
    width: 34,
    height: 34,
    borderRadius: 9,
    backgroundColor: '#D1FAE5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  publishConfirmTitle: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 14,
    color: '#065F46',
  },
  publishConfirmText: {
    fontFamily: 'Outfit_400Regular',
    fontSize: 13,
    color: '#064E3B',
    marginTop: 2,
    lineHeight: 19,
  },
  publishConfirmActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
  },
  cancelBtn: {
    height: 36,
    paddingHorizontal: 14,
    borderRadius: 9,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    justifyContent: 'center',
  },
  cancelBtnText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 12,
    color: '#475569',
  },
  confirmPublishBtn: {
    height: 36,
    paddingHorizontal: 16,
    borderRadius: 9,
    backgroundColor: '#00854D',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  confirmPublishBtnText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 13,
    color: '#FFFFFF',
  },
  leaderChangeStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  leaderChangeText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 13,
    color: '#065F46',
    flex: 1,
  },
  scoreboardCard: {
    borderWidth: 1,
    borderColor: '#E6E9EF',
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
  },
  scoreboardHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 11,
    backgroundColor: '#F8FAFC',
    borderBottomWidth: 1,
    borderBottomColor: '#E6E9EF',
  },
  scoreboardTitle: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 14,
    color: '#1E2433',
  },
  sortOrderBadge: {
    backgroundColor: '#EEF2FF',
    borderWidth: 1,
    borderColor: '#C7D2FE',
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  sortOrderBadgeText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 10.5,
    color: '#4338CA',
  },
  scoreboardMeta: {
    fontFamily: 'Outfit_400Regular',
    fontSize: 12,
    color: '#5C667A',
  },
  emptyBoard: {
    alignItems: 'center',
    paddingVertical: 28,
    paddingHorizontal: 18,
    gap: 6,
  },
  emptyBoardTitle: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 14,
    color: '#1E2433',
  },
  emptyBoardSub: {
    fontFamily: 'Outfit_400Regular',
    fontSize: 13,
    color: '#5C667A',
    textAlign: 'center',
    maxWidth: 400,
    lineHeight: 19,
  },
  tableHead: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#E6E9EF',
    backgroundColor: '#FFFFFF',
  },
  th: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 11,
    color: '#64748B',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  tabularNum: {
    fontVariant: ['tabular-nums'],
  },
  teamRowWrap: {
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    backgroundColor: '#FFFFFF',
  },
  teamRowGained: {
    backgroundColor: '#F4FBF7',
  },
  teamRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 11,
    gap: 6,
  },
  teamRowMobile: {
    paddingHorizontal: 14,
    paddingVertical: 11,
    gap: 6,
  },
  mobileScoreTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  mobileScoreBottom: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  mobileScoreSub: {
    fontFamily: 'Outfit_400Regular',
    fontSize: 12,
    color: '#5C667A',
  },
  rankCol: {
    width: 66,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  rankNum: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 13,
    color: '#475569',
    minWidth: 24,
  },
  rankNumFirst: {
    color: '#B45309',
  },
  upPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    backgroundColor: '#D1FAE5',
    borderRadius: 6,
    paddingHorizontal: 5,
    paddingVertical: 2,
  },
  upPillText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 10,
    color: '#00854D',
  },
  downPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    backgroundColor: '#FFE4E6',
    borderRadius: 6,
    paddingHorizontal: 5,
    paddingVertical: 2,
  },
  downPillText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 10,
    color: '#BE123C',
  },
  newPill: {
    backgroundColor: '#DBEAFE',
    borderRadius: 6,
    paddingHorizontal: 5,
    paddingVertical: 2,
  },
  newPillText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 9,
    color: '#0073EA',
  },
  teamNameCol: {
    flex: 1,
    minWidth: 0,
  },
  teamName: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 14,
    color: '#1E2433',
  },
  expandHintRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 1,
  },
  expandHintText: {
    fontFamily: 'Outfit_400Regular',
    fontSize: 11,
    color: '#00854D',
  },
  currentPtsCell: {
    width: 68,
    textAlign: 'right',
    fontFamily: 'Outfit_400Regular',
    fontSize: 13,
    color: '#5C667A',
  },
  addedCol: {
    width: 70,
    alignItems: 'flex-end',
  },
  addedPill: {
    backgroundColor: '#D1FAE5',
    borderRadius: 7,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  addedPillText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 12,
    color: '#00854D',
  },
  noGainText: {
    fontFamily: 'Outfit_400Regular',
    fontSize: 13,
    color: '#94A3B8',
  },
  projectedPtsCell: {
    width: 78,
    textAlign: 'right',
    fontFamily: 'Outfit_700Bold',
    fontSize: 15,
    color: '#1E2433',
  },
  projectedPtsCellHighlight: {
    color: '#00854D',
  },
  breakdownDrawer: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    paddingVertical: 9,
    gap: 6,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  breakdownRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  breakdownProgram: {
    flex: 1.1,
    fontFamily: 'Outfit_700Bold',
    fontSize: 12,
    color: '#1E2433',
  },
  breakdownDetail: {
    flex: 1.1,
    fontFamily: 'Outfit_400Regular',
    fontSize: 12,
    color: '#5C667A',
  },
  breakdownPts: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 12,
    color: '#00854D',
  },
  programsSection: {
    gap: 10,
  },
  programsHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  sectionHeading: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 14,
    color: '#1E2433',
  },
  quietBtn: {
    height: 32,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  quietBtnText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 12,
    color: '#475569',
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
  warnProceedBtn: {
    height: 36,
    paddingHorizontal: 12,
    borderRadius: 8,
    backgroundColor: '#B45309',
    justifyContent: 'center',
  },
  warnProceedText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 12,
    color: '#FFFFFF',
  },
  emptyTallyHint: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#CBD5E1',
    borderRadius: 12,
    padding: 16,
  },
  emptyTallyHintText: {
    fontFamily: 'Outfit_400Regular',
    fontSize: 13,
    color: '#5C667A',
    lineHeight: 20,
    textAlign: 'center',
  },
  programCard: {
    borderWidth: 1,
    borderColor: '#E6E9EF',
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    padding: 14,
    gap: 10,
  },
  programTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  programName: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 15,
    color: '#1E2433',
  },
  programMeta: {
    fontFamily: 'Outfit_400Regular',
    fontSize: 12,
    color: '#5C667A',
    marginTop: 2,
  },
  programPtsStrong: {
    fontFamily: 'Outfit_700Bold',
    color: '#00854D',
  },
  singlePublishBtn: {
    height: 34,
    paddingHorizontal: 13,
    borderRadius: 9,
    backgroundColor: '#00854D',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  singlePublishText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 12,
    color: '#FFFFFF',
  },
  checkAlert: {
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
  checkAlertText: {
    fontFamily: 'Outfit_400Regular',
    fontSize: 12,
    color: '#92400E',
    flex: 1,
  },
  winnerListCompact: {
    gap: 4,
    paddingLeft: 2,
  },
  winnerLine: {
    fontFamily: 'Outfit_400Regular',
    fontSize: 12.5,
    color: '#334155',
  },
  winnerRankStrong: {
    fontFamily: 'Outfit_700Bold',
    color: '#1E2433',
  },
  winnerPtsStrong: {
    fontFamily: 'Outfit_700Bold',
    color: ui.colors.primary,
  },
  moreLine: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 11,
    color: '#64748B',
    marginTop: 2,
  },
  cardFooter: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  removeBtn: {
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
  removeBtnText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 12,
    color: '#475569',
  },
  expandedTable: {
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 10,
    gap: 5,
  },
  detailHead: {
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
    color: '#1E2433',
  },
  milestoneToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 34,
    paddingHorizontal: 11,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: '#C7D2FE',
    backgroundColor: '#EEF2FF',
  },
  milestoneToggleBtnActive: {
    backgroundColor: '#4338CA',
    borderColor: '#4338CA',
  },
  milestoneToggleText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 12,
    color: '#3730A3',
  },
  milestoneToggleTextActive: {
    color: '#FFFFFF',
  },
  milestoneDrawer: {
    backgroundColor: '#F8FAFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E0E7FF',
    paddingHorizontal: 14,
    paddingVertical: 13,
    gap: 12,
  },
  milestoneGroup: {
    gap: 6,
  },
  milestoneLabel: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 12,
    color: '#334155',
  },
  milestonePresetRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 7,
  },
  milestoneChip: {
    height: 32,
    paddingHorizontal: 11,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
  },
  milestoneChipActive: {
    backgroundColor: '#4338CA',
    borderColor: '#4338CA',
  },
  milestoneChipText: {
    fontFamily: 'Outfit_600SemiBold',
    fontSize: 12,
    color: '#334155',
  },
  milestoneChipTextActive: {
    color: '#FFFFFF',
  },
  milestoneCustomWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 32,
    paddingHorizontal: 9,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
  },
  milestoneCustomPrefix: {
    fontFamily: 'Outfit_500Medium',
    fontSize: 12,
    color: '#64748B',
  },
  milestoneCustomInput: {
    width: 42,
    height: 24,
    borderBottomWidth: 1,
    borderBottomColor: '#94A3B8',
    textAlign: 'center',
    fontFamily: 'Outfit_700Bold',
    fontSize: 12.5,
    color: '#1E2433',
    paddingVertical: 0,
  },
  milestoneFormatRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  milestoneFormatCard: {
    flex: 1,
    minWidth: 160,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    paddingVertical: 9,
    gap: 2,
  },
  milestoneFormatCardActive: {
    borderColor: '#4338CA',
    backgroundColor: '#EEF2FF',
  },
  milestoneFormatTitle: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 12.5,
    color: '#1E2433',
  },
  milestoneFormatTitleActive: {
    color: '#3730A3',
  },
  milestoneFormatSub: {
    fontFamily: 'Outfit_400Regular',
    fontSize: 11.5,
    color: '#64748B',
  },
  milestonePreviewBar: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E0E7FF',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  milestonePreviewText: {
    fontFamily: 'Outfit_400Regular',
    fontSize: 12,
    color: '#475569',
    lineHeight: 17,
  },
  milestonePreviewStrong: {
    fontFamily: 'Outfit_700Bold',
    color: '#1E2433',
  },
  milestoneActionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  milestonePrintBtn: {
    height: 36,
    paddingHorizontal: 14,
    borderRadius: 9,
    backgroundColor: '#4338CA',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  milestonePrintBtnText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 12.5,
    color: '#FFFFFF',
  },
  milestoneCsvBtn: {
    height: 36,
    paddingHorizontal: 14,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: '#C7D2FE',
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  milestoneCsvBtnText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 12.5,
    color: '#3730A3',
  },
  programTitleBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    flexWrap: 'wrap',
  },
  stagedBadge: {
    backgroundColor: '#DBEAFE',
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  stagedBadgeText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 10.5,
    color: '#1D4ED8',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  programTeamScoresRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  programTeamScoreItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  programTeamScoreName: {
    fontFamily: 'Outfit_600SemiBold',
    fontSize: 11.5,
    color: '#1E2433',
    maxWidth: 130,
  },
  programTeamScorePts: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 11.5,
    color: '#00854D',
  },
  stagedCountPill: {
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 2,
  },
  stagedCountPillText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 11.5,
    color: '#065F46',
  },
  programCardStaged: {
    borderColor: '#6EE7B7',
    backgroundColor: '#F0FDF9',
  },
  readyToStageBadge: {
    backgroundColor: '#F1F5F9',
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  readyToStageBadgeText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 10.5,
    color: '#475569',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  stagedBadgeActive: {
    backgroundColor: '#DCFCE7',
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  stagedBadgeActiveText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 10.5,
    color: '#065F46',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  stageToggleBtn: {
    height: 36,
    minWidth: 88,
    paddingHorizontal: 14,
    borderRadius: 9,
    backgroundColor: '#0073EA',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  stageToggleText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 13,
    color: '#FFFFFF',
  },
  stagedToggleBtn: {
    height: 36,
    minWidth: 96,
    paddingHorizontal: 14,
    borderRadius: 9,
    backgroundColor: '#00854D',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  stagedToggleText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 13,
    color: '#FFFFFF',
  },
  publishFooterBar: {
    marginTop: 4,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: '#E6E9EF',
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  publishFooterTitle: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 13.5,
    color: '#1E2433',
  },
  publishFooterSub: {
    fontFamily: 'Outfit_400Regular',
    fontSize: 12,
    color: '#5C667A',
    marginTop: 2,
  },
  publishFooterActions: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  downloadListBtn: {
    height: 40,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  downloadListBtnText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 13,
    color: '#334155',
  },
  liveStagedCompsBar: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: '#F0FDF9',
    borderBottomWidth: 1,
    borderBottomColor: '#D1FAE5',
    gap: 6,
  },
  liveStagedCompsLabel: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 11.5,
    color: '#065F46',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  liveStagedCompsList: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  liveStagedCompChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    borderRadius: 7,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  liveStagedCompName: {
    fontFamily: 'Outfit_600SemiBold',
    fontSize: 12,
    color: '#1E2433',
    maxWidth: 200,
  },
  liveStagedCompPts: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 12,
    color: '#00854D',
  },
});
