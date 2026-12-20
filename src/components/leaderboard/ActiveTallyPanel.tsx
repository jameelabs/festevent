import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  ScrollView,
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

export function formatOrdinalRank(rank: number): string {
  const safe = Math.max(1, Math.floor(Number.isFinite(rank) ? rank : 1));
  const mod100 = safe % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${safe}th`;
  switch (safe % 10) {
    case 1:
      return `${safe}st`;
    case 2:
      return `${safe}nd`;
    case 3:
      return `${safe}rd`;
    default:
      return `${safe}th`;
  }
}

export function formatPublishStagedLabel(stagedCount: number): string {
  if (stagedCount <= 0) return 'Publish Staged Programs';
  if (stagedCount === 1) return 'Publish 1 Staged Program';
  return `Publish ${stagedCount} Staged Programs`;
}

function getRankBadgeColors(rank: number): { bg: string; border: string; text: string } {
  if (rank === 1) return { bg: '#FEF3C7', border: '#F59E0B', text: '#92400E' };
  if (rank === 2) return { bg: '#F1F5F9', border: '#94A3B8', text: '#334155' };
  if (rank === 3) return { bg: '#FFEDD5', border: '#FB923C', text: '#9A3412' };
  return { bg: '#F8FAFC', border: '#E2E8F0', text: '#475569' };
}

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
  const isMobileSticky = width < 768;
  const isCompactTable = width < 960;
  const colRankW = isCompactTable ? 76 : 92;
  const colCurrW = isCompactTable ? 68 : 82;
  const colAddW = isCompactTable ? 70 : 84;
  const colTotalW = isCompactTable ? 76 : 94;

  const [mobileExpanded, setMobileExpanded] = useState(false);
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

  const topMobileTeams = useMemo(() => visibleRows.slice(0, 3), [visibleRows]);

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

  const renderMilestoneDrawer = () => {
    if (!showMilestonePanel) return null;
    return (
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
    );
  };

  // MOBILE STICKY COMPACT SCOREBOARD BAR (< 768px)
  if (isMobileSticky) {
    return (
      <View
        style={[
          styles.mobileStickyWrap,
          Platform.OS === 'web'
            ? ({
                position: 'sticky',
                top: 0,
                zIndex: 30,
              } as any)
            : null,
        ]}
        testID="live-team-scoreboard"
      >
        <View style={styles.mobileStickyCard} testID="active-tally-unit-standings">
          {/* Top Compact Header Row (always visible while scrolling) */}
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityState={{ expanded: mobileExpanded }}
            accessibilityLabel={
              mobileExpanded
                ? 'Collapse Live Team Standings'
                : `Expand Live Team Standings to view all ${visibleRows.length} teams`
            }
            onPress={() => setMobileExpanded((prev) => !prev)}
            style={styles.mobileStickyHeaderBtn}
            testID="mobile-standings-expand-toggle"
          >
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <View style={styles.mobileStickyTitleRow}>
                <Trophy size={15} color="#00854D" />
                <Text style={styles.mobileStickyTitle} numberOfLines={1}>
                  Live Team Standings
                </Text>
                {projected.total_added_points > 0 && (
                  <Text style={[styles.mobileStickyDeltaText, styles.tabularNum]}>
                    +{projected.total_added_points} pts
                  </Text>
                )}
              </View>
              <Text style={styles.mobileStickySub} numberOfLines={1}>
                {visibleRows.length === 0
                  ? 'Tap Stage below to preview standings'
                  : projected.programs_in_tally > 0
                  ? `${projected.programs_in_tally} staged · ${projected.total_projected_points} pts total`
                  : `${visibleRows.length} teams · Published ${projected.total_current_points} pts`}
              </Text>
            </View>

            <View style={styles.mobileExpandAffordance}>
              <Text style={styles.mobileExpandText}>
                {mobileExpanded
                  ? 'Hide'
                  : visibleRows.length > 3
                  ? `All (${visibleRows.length})`
                  : 'Details'}
              </Text>
              {mobileExpanded ? (
                <ChevronUp size={16} color="#0F172A" />
              ) : (
                <ChevronDown size={16} color="#0F172A" />
              )}
            </View>
          </TouchableOpacity>

          {/* Compact Top-3 Live Strip (shown when collapsed so admin sees rank shifts immediately) */}
          {!mobileExpanded && topMobileTeams.length > 0 && (
            <View style={styles.mobileTopStrip} testID="mobile-standings-compact-strip">
              {topMobileTeams.map((team) => {
                const badge = getRankBadgeColors(team.projected_rank);
                const hasGain = team.added_points > 0;
                return (
                  <View
                    key={team.organisation_id || team.organisation_name}
                    style={[
                      styles.mobileTopTeamCell,
                      hasGain && styles.mobileTopTeamCellGained,
                    ]}
                  >
                    <View style={styles.mobileTopTeamRow}>
                      <View
                        style={[
                          styles.rankBadgeSm,
                          { backgroundColor: badge.bg, borderColor: badge.border },
                        ]}
                      >
                        <Text style={[styles.rankBadgeSmText, styles.tabularNum, { color: badge.text }]}>
                          {formatOrdinalRank(team.projected_rank)}
                        </Text>
                      </View>
                      <Text style={styles.mobileTopTeamName} numberOfLines={1}>
                        {team.organisation_name}
                      </Text>
                    </View>
                    <View style={styles.mobileTopTeamScoreRow}>
                      <Text
                        style={[
                          styles.mobileTopTeamPts,
                          styles.tabularNum,
                          hasGain && styles.projectedPtsHighlight,
                        ]}
                      >
                        {team.projected_points}
                      </Text>
                      {hasGain && (
                        <Text style={[styles.mobileTopTeamDelta, styles.tabularNum]}>
                          +{team.added_points}
                        </Text>
                      )}
                      {team.rank_delta > 0 ? (
                        <ArrowUp size={10} color="#00854D" />
                      ) : team.rank_delta < 0 ? (
                        <ArrowDown size={10} color="#BE123C" />
                      ) : null}
                    </View>
                  </View>
                );
              })}
            </View>
          )}

          {/* Expanded Full Mobile Team Standings Drawer */}
          {mobileExpanded && (
            <View style={styles.mobileExpandedBody} testID="mobile-standings-expanded-list">
              {/* Leader Takeover Callout */}
              {projected.leader_changed && projected.projected_leader && (
                <View style={styles.leaderChangeStrip} testID="leader-change-banner">
                  <Sparkles size={14} color="#00854D" />
                  <Text style={styles.leaderChangeText}>
                    New 1st Place: {projected.projected_leader.organisation_name} (
                    {projected.projected_leader.projected_points} pts, +
                    {projected.projected_leader.added_points})
                  </Text>
                </View>
              )}

              {/* Export / Milestone Actions */}
              {(onDownloadPublished || onPrintMilestone || onDownloadMilestoneCsv) && (
                <View style={styles.mobileExpandedActions}>
                  {onDownloadPublished && (publishedCount > 0 || visibleRows.length > 0) && (
                    <TouchableOpacity
                      accessibilityRole="button"
                      accessibilityLabel="Download Published Results CSV in Ranked Order"
                      onPress={onDownloadPublished}
                      style={styles.mobileActionBtn}
                      testID="download-published-results-top-btn"
                    >
                      <Download size={14} color="#065F46" />
                      <Text style={styles.downloadPublishedBtnText}>Download CSV</Text>
                    </TouchableOpacity>
                  )}
                  {(onPrintMilestone || onDownloadMilestoneCsv) && (
                    <TouchableOpacity
                      accessibilityRole="button"
                      accessibilityLabel="Milestone Printout and Download"
                      onPress={() => setShowMilestonePanel((prev) => !prev)}
                      style={[
                        styles.mobileMilestoneBtn,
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
                        Print / Milestone
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>
              )}

              {renderMilestoneDrawer()}

              {visibleRows.length === 0 ? (
                <View style={styles.emptyBoardCompact}>
                  <Text style={styles.emptyBoardTitle}>No assigned team scores yet</Text>
                  <Text style={styles.emptyBoardSub}>
                    Tap &ldquo;Stage&rdquo; on any program below to preview live team standings.
                  </Text>
                </View>
              ) : (
                <ScrollView
                  style={styles.mobileExpandedScroll}
                  nestedScrollEnabled
                  showsVerticalScrollIndicator
                >
                  {visibleRows.map((team) => {
                    const isOpen = expandedTeam === team.organisation_name;
                    const hasGain = team.added_points > 0;
                    const badge = getRankBadgeColors(team.projected_rank);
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
                          style={styles.mobileExpandedRow}
                        >
                          <View style={styles.mobileScoreTop}>
                            <View style={styles.mobileScoreIdentity}>
                              <View
                                style={[
                                  styles.rankBadge,
                                  { backgroundColor: badge.bg, borderColor: badge.border },
                                ]}
                              >
                                <Text style={[styles.rankBadgeText, styles.tabularNum, { color: badge.text }]}>
                                  {formatOrdinalRank(team.projected_rank)}
                                </Text>
                              </View>
                              <Text style={[styles.teamName, { flex: 1 }]} numberOfLines={1}>
                                {team.organisation_name}
                              </Text>
                            </View>
                            <View style={styles.mobileScoreTotals}>
                              {hasGain && (
                                <Text style={[styles.deltaInlineText, styles.tabularNum]}>
                                  +{team.added_points}
                                </Text>
                              )}
                              <Text
                                style={[
                                  styles.projectedPtsCellAuto,
                                  styles.tabularNum,
                                  hasGain && styles.projectedPtsHighlight,
                                ]}
                              >
                                {team.projected_points} pts
                              </Text>
                            </View>
                          </View>

                          <View style={styles.mobileScoreBottom}>
                            <Text style={[styles.mobileScoreSub, styles.tabularNum]}>
                              Published {team.current_points}
                            </Text>
                            {team.is_new_to_board && hasGain ? (
                              <Text style={styles.movementNewText}>· NEW</Text>
                            ) : team.rank_delta > 0 ? (
                              <Text style={[styles.movementUpText, styles.tabularNum]}>
                                · ↑{team.rank_delta}
                              </Text>
                            ) : team.rank_delta < 0 ? (
                              <Text style={[styles.movementDownText, styles.tabularNum]}>
                                · ↓{Math.abs(team.rank_delta)}
                              </Text>
                            ) : null}
                            {team.contributions.length > 0 && (
                              <View style={styles.expandHintRow}>
                                <Text style={styles.expandHintText}>
                                  · {team.added_program_count}{' '}
                                  {team.added_program_count === 1 ? 'program' : 'programs'}
                                </Text>
                                {isOpen ? (
                                  <ChevronUp size={13} color="#00854D" />
                                ) : (
                                  <ChevronDown size={13} color="#00854D" />
                                )}
                              </View>
                            )}
                          </View>
                        </TouchableOpacity>

                        {isOpen && team.contributions.length > 0 && (
                          <View style={styles.breakdownDrawer}>
                            {team.contributions.map((c, idx) => (
                              <View key={`${c.staged_id}-${idx}`} style={styles.breakdownRowMobile}>
                                <View style={{ flex: 1, minWidth: 0 }}>
                                  <Text style={styles.breakdownProgram} numberOfLines={1}>
                                    {c.item_name}
                                  </Text>
                                  <Text style={styles.breakdownDetail} numberOfLines={1}>
                                    {c.rank > 0 ? `#${c.rank}` : 'Grade'} · {c.participant_name}
                                    {c.grade && c.grade !== '-' ? ` · ${c.grade}` : ''}
                                  </Text>
                                </View>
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
                </ScrollView>
              )}
            </View>
          )}
        </View>
      </View>
    );
  }

  // DESKTOP & TABLET COMPACT SCANNABLE SCOREBOARD CARD (>= 768px)
  return (
    <View style={styles.scoreboardCard} testID="live-team-scoreboard">
      {/* Header Bar */}
      <View style={styles.scoreboardHeader} testID="active-tally-unit-standings">
        <View style={{ flex: 1, minWidth: 220, gap: 3 }}>
          <View style={styles.titleRow}>
            <Trophy size={17} color="#00854D" />
            <Text style={styles.scoreboardTitle}>Live Team Standings</Text>
            <Text style={styles.scoreboardCountMeta}>
              · {visibleRows.length} {visibleRows.length === 1 ? 'team' : 'teams'} · Highest → Lowest
            </Text>
          </View>
          <Text style={styles.scoreboardMeta}>
            Published: {projected.total_current_points} pts
            {projected.total_added_points > 0
              ? ` · Staged: +${projected.total_added_points} pts (${projected.programs_in_tally} ${projected.programs_in_tally === 1 ? 'program' : 'programs'}) · Projected Total: ${projected.total_projected_points} pts`
              : ' · Toggle Stage on any program below to preview live rank changes'}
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
        <View style={styles.leaderChangeBannerInline} testID="leader-change-banner">
          <Sparkles size={15} color="#00854D" />
          <Text style={styles.leaderChangeText}>
            New 1st Place Preview: {projected.projected_leader.organisation_name} climbs to 1st with{' '}
            {projected.projected_leader.projected_points} pts (+{projected.projected_leader.added_points} pts)
          </Text>
        </View>
      )}

      {/* Staged Competitions included in this Live Standings preview */}
      {stagedPrograms.length > 0 && (
        <View style={styles.liveStagedCompsBar} testID="live-staged-competitions">
          <Text style={styles.liveStagedCompsLabel}>
            Included Staged Programs ({stagedPrograms.length}):
          </Text>
          <View style={styles.liveStagedCompsList}>
            {stagedPrograms.map((prog) => (
              <Text key={prog.id} style={styles.liveStagedCompInline} numberOfLines={1}>
                {prog.item_code ? `${prog.item_code} · ` : ''}
                {prog.item_name}{' '}
                <Text style={[styles.liveStagedCompPts, styles.tabularNum]}>
                  (+{prog.total_points})
                </Text>
              </Text>
            ))}
          </View>
        </View>
      )}

      {/* Inline Milestone Printout / Download Drawer */}
      {renderMilestoneDrawer()}

      {visibleRows.length === 0 ? (
        <View style={styles.emptyBoard}>
          <Trophy size={22} color="#94A3B8" />
          <Text style={styles.emptyBoardTitle}>No assigned team scores yet</Text>
          <Text style={styles.emptyBoardSub}>
            Move uploaded programs from Waiting to Tally, then toggle &ldquo;Stage&rdquo; below to preview live team standings here.
          </Text>
        </View>
      ) : (
        <View>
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
              Total Pts
            </Text>
          </View>

          {visibleRows.map((team) => {
            const isOpen = expandedTeam === team.organisation_name;
            const hasGain = team.added_points > 0;
            const badge = getRankBadgeColors(team.projected_rank);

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
                  style={styles.teamRow}
                >
                  {/* Ordinal Rank Badge + Movement */}
                  <View style={[styles.rankCol, { width: colRankW }]}>
                    <View
                      style={[
                        styles.rankBadge,
                        { backgroundColor: badge.bg, borderColor: badge.border },
                      ]}
                    >
                      <Text style={[styles.rankBadgeText, styles.tabularNum, { color: badge.text }]}>
                        {formatOrdinalRank(team.projected_rank)}
                      </Text>
                    </View>
                    {team.is_new_to_board && hasGain ? (
                      <Text style={styles.movementNewText}>NEW</Text>
                    ) : team.rank_delta > 0 ? (
                      <View style={styles.movementInline}>
                        <ArrowUp size={11} color="#00854D" />
                        <Text style={[styles.movementUpText, styles.tabularNum]}>
                          {team.rank_delta}
                        </Text>
                      </View>
                    ) : team.rank_delta < 0 ? (
                      <View style={styles.movementInline}>
                        <ArrowDown size={11} color="#BE123C" />
                        <Text style={[styles.movementDownText, styles.tabularNum]}>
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
                          <ChevronUp size={13} color="#00854D" />
                        ) : (
                          <ChevronDown size={13} color="#00854D" />
                        )}
                      </View>
                    )}
                  </View>

                  {/* Published Points */}
                  <Text style={[styles.currentPtsCell, styles.tabularNum, { width: colCurrW }]}>
                    {team.current_points}
                  </Text>

                  {/* Live Staged Point Delta */}
                  <View style={[styles.addedCol, { width: colAddW }]}>
                    {hasGain ? (
                      <Text style={[styles.deltaBadgeText, styles.tabularNum]}>
                        +{team.added_points}
                      </Text>
                    ) : (
                      <Text style={[styles.noGainText, styles.tabularNum]}>—</Text>
                    )}
                  </View>

                  {/* Total Points */}
                  <Text
                    style={[
                      styles.projectedPtsCell,
                      styles.tabularNum,
                      { width: colTotalW },
                      hasGain && styles.projectedPtsHighlight,
                    ]}
                  >
                    {team.projected_points}
                  </Text>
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
  );
}

interface ActiveTallyPanelProps {
  activePrograms: StagedProgramResult[];
  stagedProgramIds: ReadonlySet<string>;
  allPrograms?: StagedProgramResult[];
  festivalTeams?: FestivalTeamOption[];
  tally: ActiveTallyComputation;
  projected: ProjectedScoreboardResult;
  baselineTeams: PublicBaselineTeam[];
  publishedCount?: number;
  busyId: string | null;
  publishing: boolean;
  isMutationBusy?: boolean;
  onToggleStageProgram: (program: StagedProgramResult) => void;
  onReturnToWaiting: (program: StagedProgramResult) => void;
  onPublishPrograms: (programs: StagedProgramResult[]) => void;
  onEditProgram: (program: StagedProgramResult) => void;
  onExportCsv: () => void;
  onReturnAllToWaiting: () => void;
  onDownloadPublished?: () => void;
  onPrintMilestone?: (report: MilestoneReport, format: MilestoneExportFormat) => void;
  onDownloadMilestoneCsv?: (report: MilestoneReport, format: MilestoneExportFormat) => void;
}

export function ActiveTallyPanel({
  activePrograms,
  stagedProgramIds,
  allPrograms,
  festivalTeams,
  tally,
  projected,
  baselineTeams,
  publishedCount = 0,
  busyId,
  publishing,
  isMutationBusy = false,
  onToggleStageProgram,
  onReturnToWaiting,
  onPublishPrograms,
  onEditProgram,
  onExportCsv,
  onReturnAllToWaiting,
  onDownloadPublished,
  onPrintMilestone,
  onDownloadMilestoneCsv,
}: ActiveTallyPanelProps) {
  const { width } = useWindowDimensions();
  const isMobile = width < 640;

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
  const publishCtaLabel = formatPublishStagedLabel(stagedPrograms.length);

  const confirmSummary = useMemo(
    () =>
      confirmPublishOpen && stagedPrograms.length > 0
        ? buildPublishConfirmationSummary(stagedPrograms, baselineTeams)
        : '',
    [confirmPublishOpen, stagedPrograms, baselineTeams],
  );

  return (
    <View style={[styles.container, isMobile && styles.containerMobile]} testID="active-tally-section">
      {/* Section Header: Programs to Tally ({count}) */}
      <View style={styles.panelHeader}>
        <View style={{ flex: 1, minWidth: 200 }}>
          <View style={styles.titleRow}>
            <Text style={styles.panelTitle}>Programs to Tally ({activePrograms.length})</Text>
          </View>
          <Text style={styles.panelSubtitle}>
            {activePrograms.length > 0
              ? `${stagedPrograms.length} of ${activePrograms.length} staged · +${projected.total_added_points} pts live preview`
              : 'Move uploaded results from Waiting to Tally, then stage programs to preview Live Team Standings.'}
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
            style={[styles.subtleReturnAllBtn, anyRequestInProgress && styles.disabledBtn]}
          >
            <RotateCcw size={14} color="#475569" />
            <Text style={styles.subtleBtnText}>Return All</Text>
          </TouchableOpacity>
        )}
      </View>

      {confirmClearAll && activePrograms.length > 0 && (
        <View style={styles.confirmStrip}>
          <Text style={styles.confirmText}>
            Move all {activePrograms.length} programs back to Waiting to Tally? Saved marks will not be deleted.
          </Text>
          <View style={styles.confirmActionsRow}>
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

      {/* Top Widget Inside Section: Live Team Standings (Sticky Compact Strip on Mobile) */}
      <LiveTeamScoreboard
        activePrograms={activePrograms}
        stagedPrograms={stagedPrograms}
        allPrograms={allPrograms}
        festivalTeams={festivalTeams}
        projected={projected}
        publishedCount={publishedCount}
        onDownloadPublished={onDownloadPublished}
        onPrintMilestone={onPrintMilestone}
        onDownloadMilestoneCsv={onDownloadMilestoneCsv}
      />

      {/* Programs to Tally List */}
      <View style={styles.programsSection}>
        {activePrograms.length === 0 ? (
          <View style={styles.emptyTallyHint}>
            <Text style={styles.emptyTallyHintText}>
              Open <Text style={{ fontFamily: 'Outfit_700Bold', color: '#0F172A' }}>Waiting to Tally</Text> and click{' '}
              <Text style={{ fontFamily: 'Outfit_700Bold', color: '#0073EA' }}>Move to Team Marks →</Text> on any
              program. Then toggle <Text style={{ fontFamily: 'Outfit_700Bold', color: '#0073EA' }}>Stage</Text> to
              preview its impact in Live Team Standings and publish when ready.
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
              const teamScores = computeProgramTeamScoreSummary(program, festivalTeams);

              return (
                <View
                  key={program.id}
                  style={[
                    styles.programCard,
                    isMobile && styles.programCardMobile,
                    isStaged && styles.programCardStaged,
                  ]}
                  testID={`active-program-${program.id}`}
                >
                  {/* Program Header + Primary Stage/Staged Toggle */}
                  <View style={[styles.programTop, isMobile && styles.programTopMobile]}>
                    <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                      <View style={styles.programStatusRow}>
                        {isStaged ? (
                          <View style={styles.stagedStateLabel}>
                            <CheckCircle2 size={13} color="#065F46" />
                            <Text style={styles.stagedStateText}>Staged</Text>
                          </View>
                        ) : (
                          <Text style={styles.unstagedStateText}>Unstaged</Text>
                        )}
                        <Text style={styles.metaSep}>·</Text>
                        <Text style={styles.programCategoryText} numberOfLines={1}>
                          {program.category_name}
                        </Text>
                      </View>

                      <Text style={styles.programName} numberOfLines={2}>
                        {program.item_code ? `${program.item_code} · ` : ''}
                        {program.item_name}
                      </Text>

                      <Text style={styles.programMeta}>
                        {program.winner_count} {program.winner_count === 1 ? 'winner' : 'winners'} ·{' '}
                        <Text style={[styles.programPtsStrong, styles.tabularNum]}>
                          +{program.total_points} pts
                        </Text>
                      </Text>
                    </View>

                    {/* Primary Stage / Staged Toggle Button (>= 44x44 touch target) */}
                    <TouchableOpacity
                      accessibilityRole="button"
                      accessibilityLabel={
                        isStaged
                          ? `Staged — click to unstage ${program.item_name}`
                          : `Stage ${program.item_name} into Live Team Standings`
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
                        isMobile && styles.toggleBtnMobileFull,
                        anyRequestInProgress && styles.disabledBtn,
                      ]}
                      testID={`toggle-stage-${program.id}`}
                    >
                      {isStaged ? (
                        <>
                          <CheckCircle2 size={16} color="#FFFFFF" />
                          <Text style={styles.stagedToggleText}>Staged</Text>
                        </>
                      ) : (
                        <Text style={styles.stageToggleText}>Stage</Text>
                      )}
                    </TouchableOpacity>
                  </View>

                  {/* Per-Program Team Scores (Unassigned omitted, clean inline list) */}
                  {teamScores.length > 0 && (
                    <View
                      style={[styles.programTeamScoresRow, isStaged && styles.programTeamScoresRowStaged]}
                      testID={`staged-team-scores-${program.id}`}
                    >
                      {teamScores.map((ts, idx) => (
                        <View key={ts.organisation_name} style={styles.programTeamScoreInline}>
                          {idx > 0 && <Text style={styles.metaSep}>·</Text>}
                          <Text style={styles.programTeamScoreName} numberOfLines={1}>
                            {ts.organisation_name}
                          </Text>
                          <Text style={[styles.programTeamScorePts, styles.tabularNum]}>
                            +{ts.points}
                          </Text>
                        </View>
                      ))}
                    </View>
                  )}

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

                  {/* Compact Winner Summary */}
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
                            {e.rank > 0 ? formatOrdinalRank(e.rank) : '•'}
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

                  {/* Secondary Actions Footer (>= 44px touch targets) */}
                  <View style={styles.cardFooter}>
                    <View style={styles.cardFooterLeft}>
                      <TouchableOpacity
                        accessibilityRole="button"
                        accessibilityLabel={`View winners for ${program.item_name}`}
                        onPress={() => setExpandedProgramId(isExpanded ? null : program.id)}
                        style={styles.secondaryActionBtn}
                      >
                        <Text style={styles.secondaryActionText}>
                          {isExpanded ? 'Hide Winners' : 'Winners'}
                        </Text>
                        {isExpanded ? (
                          <ChevronUp size={14} color="#475569" />
                        ) : (
                          <ChevronDown size={14} color="#475569" />
                        )}
                      </TouchableOpacity>

                      <TouchableOpacity
                        accessibilityRole="button"
                        accessibilityLabel={`Edit ${program.item_name}`}
                        disabled={anyRequestInProgress}
                        onPress={() => onEditProgram(program)}
                        style={[styles.secondaryActionBtn, anyRequestInProgress && styles.disabledBtn]}
                      >
                        <Edit3 size={14} color="#475569" />
                        <Text style={styles.secondaryActionText}>Edit</Text>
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
                      style={[styles.subtleBackBtn, anyRequestInProgress && styles.disabledBtn]}
                      testID={`return-to-waiting-${program.id}`}
                    >
                      {isRowSpinning ? (
                        <ActivityIndicator size="small" color="#64748B" />
                      ) : (
                        <>
                          <ArrowLeft size={14} color="#64748B" />
                          <Text style={styles.subtleBackBtnText}>
                            {isMobile ? 'Back to Waiting' : 'Move back to Waiting to Tally'}
                          </Text>
                        </>
                      )}
                    </TouchableOpacity>
                  </View>

                  {/* Expanded Full Winner Table (Responsive: stacked rows on mobile, columns on desktop) */}
                  {isExpanded && (
                    <View style={styles.expandedTable}>
                      {!isMobile && (
                        <View style={styles.detailHead}>
                          <Text style={[styles.dth, { width: 48 }]}>Rank</Text>
                          <Text style={[styles.dth, { flex: 1.3 }]}>Participant</Text>
                          <Text style={[styles.dth, { flex: 1 }]}>Team</Text>
                          <Text style={[styles.dth, { width: 52, textAlign: 'center' }]}>Grade</Text>
                          <Text style={[styles.dth, styles.tabularNum, { width: 52, textAlign: 'right' }]}>
                            Pts
                          </Text>
                        </View>
                      )}
                      {program.entries_json.map((e) =>
                        isMobile ? (
                          <View key={e.id} style={styles.detailRowMobile}>
                            <View style={{ flex: 1, minWidth: 0 }}>
                              <Text style={styles.detailMobileTitle} numberOfLines={1}>
                                {e.rank > 0 ? `${formatOrdinalRank(e.rank)} · ` : ''}
                                {e.participant_name || '—'}
                                {e.chest_number ? ` (#${e.chest_number})` : ''}
                              </Text>
                              <Text style={styles.detailMobileSub} numberOfLines={1}>
                                {e.organisation_name && !isPlaceholderTeamName(e.organisation_name)
                                  ? e.organisation_name
                                  : '—'}
                                {e.grade ? ` · Grade ${e.grade}` : ''}
                              </Text>
                            </View>
                            <Text style={[styles.detailMobilePts, styles.tabularNum]}>
                              {e.points} pts
                            </Text>
                          </View>
                        ) : (
                          <View key={e.id} style={styles.detailRow}>
                            <Text style={[styles.dtd, { width: 48, fontFamily: 'Outfit_700Bold' }]}>
                              {e.rank > 0 ? formatOrdinalRank(e.rank) : '—'}
                            </Text>
                            <Text style={[styles.dtd, { flex: 1.3 }]} numberOfLines={1}>
                              {e.participant_name || '—'}
                              {e.chest_number ? ` (#${e.chest_number})` : ''}
                            </Text>
                            <Text style={[styles.dtd, { flex: 1 }]} numberOfLines={1}>
                              {e.organisation_name && !isPlaceholderTeamName(e.organisation_name)
                                ? e.organisation_name
                                : '—'}
                            </Text>
                            <Text style={[styles.dtd, { width: 52, textAlign: 'center' }]}>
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
                        ),
                      )}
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
            <View style={{ flex: 1, minWidth: 0 }}>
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
                  <CheckCircle2 size={15} color="#FFFFFF" />
                  <Text style={styles.confirmPublishBtnText}>Confirm &amp; Publish</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* Sticky Bottom Publish Bar (Prevents Accidental Publish & Shows Exact Staged Count) */}
      <View
        style={[
          styles.publishFooterBar,
          isMobile && styles.publishFooterBarMobile,
          Platform.OS === 'web'
            ? ({
                position: 'sticky',
                bottom: 0,
                zIndex: 25,
              } as any)
            : null,
        ]}
        testID="tally-publish-footer"
      >
        <View style={{ flex: 1, minWidth: 160 }}>
          <Text style={styles.publishFooterTitle} numberOfLines={1}>
            {stagedPrograms.length > 0
              ? `${stagedPrograms.length} staged · +${projected.total_added_points} pts ready`
              : 'No programs staged yet'}
          </Text>
          {!isMobile && (
            <Text style={styles.publishFooterSub} numberOfLines={2}>
              {stagedPrograms.length > 0
                ? `Moves staged programs to Published Scoreboard as a new batch.${unstagedProgramsCount > 0 ? ` ${unstagedProgramsCount} unstaged ${unstagedProgramsCount === 1 ? 'program remains' : 'programs remain'} here.` : ''}`
                : 'Toggle "Stage" on verified programs above to enable publishing.'}
            </Text>
          )}
        </View>

        <View style={[styles.publishFooterActions, isMobile && styles.publishFooterActionsMobile]}>
          {activePrograms.length > 0 && (
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Download List CSV"
              onPress={onExportCsv}
              style={styles.downloadListBtn}
              testID="download-tally-list-btn"
            >
              <Download size={15} color="#334155" />
              {!isMobile && <Text style={styles.downloadListBtnText}>CSV</Text>}
            </TouchableOpacity>
          )}

          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={publishCtaLabel}
            accessibilityState={{ disabled: isPublishDisabled }}
            disabled={isPublishDisabled}
            onPress={() => {
              if (isPublishDisabled) return;
              setConfirmClearAll(false);
              setConfirmPublishOpen(true);
            }}
            style={[
              styles.publishAllBtn,
              isMobile && styles.publishAllBtnMobile,
              isPublishDisabled && styles.disabledBtn,
            ]}
            testID="publish-all-tally-btn"
          >
            {publishing ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <>
                <Globe size={16} color="#FFFFFF" />
                <Text style={styles.publishAllBtnText} numberOfLines={1}>
                  {publishCtaLabel}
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
    borderColor: '#E2E8F0',
    padding: 18,
    gap: 16,
  },
  containerMobile: {
    padding: 12,
    borderRadius: 14,
    gap: 12,
  },
  panelHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  titleRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 7,
  },
  panelTitle: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 18,
    color: '#0F172A',
  },
  panelSubtitle: {
    fontFamily: 'Outfit_400Regular',
    fontSize: 13,
    color: '#5C667A',
    marginTop: 2,
    lineHeight: 18,
  },
  subtleReturnAllBtn: {
    minHeight: 44,
    minWidth: 44,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  subtleBtnText: {
    fontFamily: 'Outfit_600SemiBold',
    fontSize: 12.5,
    color: '#475569',
  },
  // ── Mobile Sticky Compact Scoreboard ────────────────────────────────────
  mobileStickyWrap: {
    marginHorizontal: -2,
    paddingTop: 2,
    paddingBottom: 2,
  },
  mobileStickyCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 4,
  },
  mobileStickyHeaderBtn: {
    minHeight: 46,
    paddingHorizontal: 12,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  mobileStickyTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'nowrap',
  },
  mobileStickyTitle: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 14,
    color: '#0F172A',
    flexShrink: 1,
  },
  mobileStickyDeltaText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 12,
    color: '#00854D',
  },
  mobileStickySub: {
    fontFamily: 'Outfit_400Regular',
    fontSize: 11.5,
    color: '#64748B',
  },
  mobileExpandAffordance: {
    minHeight: 36,
    paddingHorizontal: 10,
    borderRadius: 8,
    backgroundColor: '#F1F5F9',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  mobileExpandText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 12,
    color: '#0F172A',
  },
  mobileTopStrip: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    borderBottomLeftRadius: 11,
    borderBottomRightRadius: 11,
    paddingHorizontal: 8,
    paddingVertical: 7,
    gap: 6,
  },
  mobileTopTeamCell: {
    flex: 1,
    minWidth: 0,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 8,
    paddingHorizontal: 7,
    paddingVertical: 5,
    gap: 2,
  },
  mobileTopTeamCellGained: {
    borderColor: '#6EE7B7',
    backgroundColor: '#F0FDF9',
  },
  mobileTopTeamRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minWidth: 0,
  },
  mobileTopTeamName: {
    fontFamily: 'Outfit_600SemiBold',
    fontSize: 11,
    color: '#1E293B',
    flex: 1,
    minWidth: 0,
  },
  mobileTopTeamScoreRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 4,
  },
  mobileTopTeamPts: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 13.5,
    color: '#0F172A',
  },
  mobileTopTeamDelta: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 11,
    color: '#00854D',
  },
  mobileExpandedBody: {
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  mobileExpandedActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: '#F8FAFC',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  mobileActionBtn: {
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: '#A7F3D0',
    backgroundColor: '#ECFDF5',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  mobileMilestoneBtn: {
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: '#C7D2FE',
    backgroundColor: '#EEF2FF',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  mobileExpandedScroll: {
    maxHeight: 320,
  },
  mobileExpandedRow: {
    minHeight: 52,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 4,
  },
  mobileScoreTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  mobileScoreIdentity: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
    minWidth: 0,
  },
  mobileScoreTotals: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
    flexShrink: 0,
  },
  mobileScoreBottom: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
    paddingLeft: 44,
  },
  mobileScoreSub: {
    fontFamily: 'Outfit_400Regular',
    fontSize: 12,
    color: '#64748B',
  },
  // ── Desktop & Tablet Live Team Standings Card ───────────────────────────
  scoreboardCard: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
  },
  scoreboardHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: '#F8FAFC',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  scoreboardTitle: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 15.5,
    color: '#0F172A',
  },
  scoreboardCountMeta: {
    fontFamily: 'Outfit_500Medium',
    fontSize: 12,
    color: '#64748B',
  },
  scoreboardMeta: {
    fontFamily: 'Outfit_400Regular',
    fontSize: 12.5,
    color: '#475569',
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
    minHeight: 38,
    paddingHorizontal: 12,
    borderRadius: 9,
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
  leaderChangeStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#ECFDF5',
    borderBottomWidth: 1,
    borderBottomColor: '#A7F3D0',
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  leaderChangeBannerInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#ECFDF5',
    borderBottomWidth: 1,
    borderBottomColor: '#A7F3D0',
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  leaderChangeText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 12.5,
    color: '#065F46',
    flex: 1,
  },
  emptyBoard: {
    alignItems: 'center',
    paddingVertical: 24,
    paddingHorizontal: 16,
    gap: 6,
  },
  emptyBoardCompact: {
    alignItems: 'center',
    paddingVertical: 18,
    paddingHorizontal: 14,
    gap: 4,
  },
  emptyBoardTitle: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 14,
    color: '#0F172A',
  },
  emptyBoardSub: {
    fontFamily: 'Outfit_400Regular',
    fontSize: 12.5,
    color: '#64748B',
    textAlign: 'center',
    maxWidth: 400,
    lineHeight: 18,
  },
  tableHead: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
  },
  th: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 11.5,
    color: '#64748B',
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
    paddingVertical: 10,
    gap: 8,
  },
  rankCol: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  rankBadge: {
    minWidth: 36,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 7,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rankBadgeText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 12,
  },
  rankBadgeSm: {
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 5,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rankBadgeSmText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 10,
  },
  movementInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 1,
  },
  movementUpText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 11,
    color: '#00854D',
  },
  movementDownText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 11,
    color: '#BE123C',
  },
  movementNewText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 10.5,
    color: '#0073EA',
  },
  teamNameCol: {
    flex: 1,
    minWidth: 0,
  },
  teamName: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 14,
    color: '#0F172A',
  },
  expandHintRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    marginTop: 1,
  },
  expandHintText: {
    fontFamily: 'Outfit_500Medium',
    fontSize: 11.5,
    color: '#00854D',
  },
  currentPtsCell: {
    textAlign: 'right',
    fontFamily: 'Outfit_500Medium',
    fontSize: 13.5,
    color: '#64748B',
  },
  addedCol: {
    alignItems: 'flex-end',
  },
  deltaBadgeText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 13.5,
    color: '#00854D',
  },
  deltaInlineText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 12.5,
    color: '#00854D',
  },
  noGainText: {
    fontFamily: 'Outfit_400Regular',
    fontSize: 13,
    color: '#94A3B8',
  },
  projectedPtsCell: {
    textAlign: 'right',
    fontFamily: 'Outfit_700Bold',
    fontSize: 16,
    color: '#0F172A',
  },
  projectedPtsCellAuto: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 15,
    color: '#0F172A',
  },
  projectedPtsHighlight: {
    color: '#00854D',
  },
  breakdownDrawer: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    paddingVertical: 8,
    gap: 6,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  breakdownRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  breakdownRowMobile: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingVertical: 2,
  },
  breakdownProgram: {
    flex: 1.1,
    fontFamily: 'Outfit_700Bold',
    fontSize: 12,
    color: '#0F172A',
  },
  breakdownDetail: {
    flex: 1.1,
    fontFamily: 'Outfit_400Regular',
    fontSize: 12,
    color: '#64748B',
  },
  breakdownPts: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 12,
    color: '#00854D',
  },
  liveStagedCompsBar: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: '#F0FDF9',
    borderBottomWidth: 1,
    borderBottomColor: '#D1FAE5',
    gap: 4,
  },
  liveStagedCompsLabel: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 11.5,
    color: '#065F46',
  },
  liveStagedCompsList: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  liveStagedCompInline: {
    fontFamily: 'Outfit_500Medium',
    fontSize: 12,
    color: '#1E293B',
  },
  liveStagedCompPts: {
    fontFamily: 'Outfit_700Bold',
    color: '#00854D',
  },
  // ── Programs to Tally Cards ─────────────────────────────────────────────
  programsSection: {
    gap: 10,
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
    fontFamily: 'Outfit_600SemiBold',
    fontSize: 12.5,
    color: '#92400E',
    flex: 1,
    minWidth: 200,
  },
  confirmActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  warnProceedBtn: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: 9,
    backgroundColor: '#B45309',
    justifyContent: 'center',
  },
  warnProceedText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 12.5,
    color: '#FFFFFF',
  },
  emptyTallyHint: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#CBD5E1',
    borderRadius: 12,
    padding: 18,
  },
  emptyTallyHintText: {
    fontFamily: 'Outfit_400Regular',
    fontSize: 13,
    color: '#475569',
    lineHeight: 20,
    textAlign: 'center',
  },
  programCard: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    padding: 14,
    gap: 10,
  },
  programCardMobile: {
    padding: 12,
    gap: 9,
  },
  programCardStaged: {
    borderWidth: 1.5,
    borderColor: '#10B981',
    backgroundColor: '#F0FDF9',
  },
  programTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  programTopMobile: {
    flexDirection: 'column',
    alignItems: 'stretch',
    gap: 10,
  },
  programStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  stagedStateLabel: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  stagedStateText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 12,
    color: '#065F46',
  },
  unstagedStateText: {
    fontFamily: 'Outfit_600SemiBold',
    fontSize: 12,
    color: '#64748B',
  },
  metaSep: {
    fontFamily: 'Outfit_400Regular',
    fontSize: 12,
    color: '#94A3B8',
  },
  programCategoryText: {
    fontFamily: 'Outfit_500Medium',
    fontSize: 12,
    color: '#64748B',
    flexShrink: 1,
  },
  programName: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 15.5,
    color: '#0F172A',
    lineHeight: 21,
  },
  programMeta: {
    fontFamily: 'Outfit_400Regular',
    fontSize: 12.5,
    color: '#475569',
  },
  programPtsStrong: {
    fontFamily: 'Outfit_700Bold',
    color: '#00854D',
  },
  stageToggleBtn: {
    minHeight: 44,
    minWidth: 104,
    paddingHorizontal: 18,
    borderRadius: 10,
    backgroundColor: '#0073EA',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  stageToggleText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 13.5,
    color: '#FFFFFF',
  },
  stagedToggleBtn: {
    minHeight: 44,
    minWidth: 112,
    paddingHorizontal: 18,
    borderRadius: 10,
    backgroundColor: '#00854D',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  stagedToggleText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 13.5,
    color: '#FFFFFF',
  },
  toggleBtnMobileFull: {
    width: '100%',
  },
  programTeamScoresRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 8,
    backgroundColor: '#F8FAFC',
  },
  programTeamScoresRowStaged: {
    backgroundColor: '#ECFDF5',
  },
  programTeamScoreInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    maxWidth: '100%',
  },
  programTeamScoreName: {
    fontFamily: 'Outfit_600SemiBold',
    fontSize: 12,
    color: '#1E293B',
    flexShrink: 1,
  },
  programTeamScorePts: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 12,
    color: '#00854D',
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
    gap: 3,
  },
  winnerLine: {
    fontFamily: 'Outfit_400Regular',
    fontSize: 12.5,
    color: '#334155',
    lineHeight: 18,
  },
  winnerRankStrong: {
    fontFamily: 'Outfit_700Bold',
    color: '#0F172A',
  },
  winnerPtsStrong: {
    fontFamily: 'Outfit_700Bold',
    color: ui.colors.primary,
  },
  moreLine: {
    fontFamily: 'Outfit_600SemiBold',
    fontSize: 11.5,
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
    borderTopColor: '#E2E8F0',
  },
  cardFooterLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  secondaryActionBtn: {
    minHeight: 44,
    minWidth: 44,
    paddingHorizontal: 12,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  secondaryActionText: {
    fontFamily: 'Outfit_600SemiBold',
    fontSize: 12.5,
    color: '#475569',
  },
  subtleBackBtn: {
    minHeight: 44,
    minWidth: 44,
    paddingHorizontal: 10,
    borderRadius: 9,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  subtleBackBtnText: {
    fontFamily: 'Outfit_600SemiBold',
    fontSize: 12.5,
    color: '#64748B',
  },
  expandedTable: {
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 10,
    gap: 6,
  },
  detailHead: {
    flexDirection: 'row',
    paddingBottom: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  dth: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 11.5,
    color: '#64748B',
  },
  detailRow: {
    flexDirection: 'row',
    paddingVertical: 5,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    alignItems: 'center',
  },
  detailRowMobile: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  detailMobileTitle: {
    fontFamily: 'Outfit_600SemiBold',
    fontSize: 12.5,
    color: '#0F172A',
  },
  detailMobileSub: {
    fontFamily: 'Outfit_400Regular',
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 1,
  },
  detailMobilePts: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 13,
    color: '#00854D',
    flexShrink: 0,
  },
  dtd: {
    fontFamily: 'Outfit_400Regular',
    fontSize: 12.5,
    color: '#0F172A',
  },
  // ── Publish Confirmation & Sticky Publish Bar ───────────────────────────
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
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    gap: 8,
  },
  cancelBtn: {
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: 9,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    justifyContent: 'center',
    alignItems: 'center',
  },
  cancelBtnText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 13,
    color: '#475569',
  },
  confirmPublishBtn: {
    minHeight: 44,
    paddingHorizontal: 18,
    borderRadius: 9,
    backgroundColor: '#00854D',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  confirmPublishBtnText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 13,
    color: '#FFFFFF',
  },
  publishFooterBar: {
    marginTop: 4,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 3,
  },
  publishFooterBarMobile: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 8,
  },
  publishFooterTitle: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 13.5,
    color: '#0F172A',
  },
  publishFooterSub: {
    fontFamily: 'Outfit_400Regular',
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  publishFooterActions: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  publishFooterActionsMobile: {
    width: '100%',
    flexWrap: 'nowrap',
  },
  downloadListBtn: {
    minHeight: 44,
    minWidth: 44,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  downloadListBtnText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 13,
    color: '#334155',
  },
  publishAllBtn: {
    minHeight: 44,
    paddingHorizontal: 18,
    borderRadius: 10,
    backgroundColor: '#00854D',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  publishAllBtnMobile: {
    flex: 1,
    paddingHorizontal: 14,
  },
  publishAllBtnText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 13.5,
    color: '#FFFFFF',
  },
  disabledBtn: {
    opacity: 0.5,
  },
  // ── Milestone Printout Drawer ───────────────────────────────────────────
  milestoneToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 38,
    paddingHorizontal: 12,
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
    fontSize: 12.5,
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
    minHeight: 38,
    paddingHorizontal: 12,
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
    minHeight: 38,
    paddingHorizontal: 10,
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
    height: 26,
    borderBottomWidth: 1,
    borderBottomColor: '#94A3B8',
    textAlign: 'center',
    fontFamily: 'Outfit_700Bold',
    fontSize: 12.5,
    color: '#0F172A',
    paddingVertical: 0,
  },
  milestoneFormatRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  milestoneFormatCard: {
    flex: 1,
    minWidth: 150,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 2,
  },
  milestoneFormatCardActive: {
    borderColor: '#4338CA',
    backgroundColor: '#EEF2FF',
  },
  milestoneFormatTitle: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 12.5,
    color: '#0F172A',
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
    color: '#0F172A',
  },
  milestoneActionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  milestonePrintBtn: {
    minHeight: 44,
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
    minHeight: 44,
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
});
