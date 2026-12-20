import type { CompetitionPublication } from '../../types/scoring';

export type QueryResult<T> = {
  data: T | null;
  error: { code?: string; message: string } | null;
};

export type ListResult<T> = {
  data: T[];
  error: { code?: string; message: string } | null;
};

export type PublicCandidateSearchCursor = { name: string; id: string };
export type PublicCandidateSearchItem = {
  slug: string;
  name: string;
  chest_number: string | null;
  category_code: string | null;
};
export type PublicCandidateSearchPage = {
  festival_id: string | null;
  items: PublicCandidateSearchItem[];
  has_more: boolean;
  next_cursor: PublicCandidateSearchCursor | null;
};

export type CompetitionItemUpdate = {
  festivalId: string;
  itemId: string;
  itemNameMl: string;
  itemNameEn?: string | null;
  categoryCodes: string[];
  groupMemberCount: number | null;
  groupMinMembers?: number | null;
  groupMaxMembers?: number | null;
  itemType: 'stage' | 'offstage' | null;
  maxParticipantsPerTeam: number | null;
  participationType?: 'individual' | 'group';
  expectedUpdatedAt: string | null;
};

export type BulkItemLimitsUpdate = {
  festivalId: string;
  mode: 'fix_zero_only' | 'all_active' | 'selected_ids';
  itemIds?: string[];
  maxParticipantsPerTeam: number | null;
  groupMinMembers?: number | null;
  groupMaxMembers?: number | null;
};

export type BulkItemLimitsResult = {
  ok: boolean;
  updated_count: number;
  remaining_zero_count: number;
  max_participants_per_team: number | null;
};

export interface DatabaseProvider {
  getActiveFestival<T = any>(tenantId: string): Promise<QueryResult<T>>;
  getPointsConfig<T = any>(festivalId: string): Promise<QueryResult<T>>;
  upsertPointsConfig<T = any>(payload: Record<string, unknown>): Promise<QueryResult<T>>;
  deletePointsConfig(festivalId: string): Promise<QueryResult<{ deleted: boolean }>>;
  upsertFestival<T = any>(payload: Record<string, unknown>): Promise<QueryResult<T>>;
  getActiveItemCodes(festivalId: string): Promise<ListResult<{ item_code: string }>>;
  getItems<T = any>(festivalId: string): Promise<ListResult<T>>;
  getSelectableItems<T = any>(festivalId: string, tenantId: string): Promise<ListResult<T>>;
  updateCompetitionItem(input: CompetitionItemUpdate): Promise<QueryResult<void>>;
  bulkUpdateItemLimits(input: BulkItemLimitsUpdate): Promise<QueryResult<BulkItemLimitsResult>>;
  applyItemChanges(
    festivalId: string,
    activateCodes: string[],
    deactivateCodes: string[],
    itemRecords?: any[],
  ): Promise<QueryResult<void>>;
  setActiveItemCodes(
    festivalId: string,
    tenantId: string,
    itemCodes: string[],
    itemRecords?: {
      item_code: string;
      item_name_ml: string;
      participation_type: string;
      category_codes: string[];
      duration_minutes?: number;
    }[]
  ): Promise<QueryResult<void>>;
  listParticipants<T = any>(): Promise<ListResult<T>>;
  getParticipant<T = any>(participantId: string): Promise<QueryResult<T>>;
  getPublicCandidateProfile<T = any>(slug: string): Promise<QueryResult<T>>;
  searchPublicCandidateProfiles(input: {
    tenantId: string;
    festivalId?: string | null;
    query: string;
    cursor?: PublicCandidateSearchCursor | null;
  }): Promise<QueryResult<PublicCandidateSearchPage>>;
  getParticipantRegistrations<T = any>(participantId: string): Promise<ListResult<T>>;
  getRegistrationsByItem<T = any>(itemId: string, tenantId: string, festivalId?: string): Promise<ListResult<T>>;
  getAdminRegistrationsBySchedule<T = any>(scheduleId: string): Promise<ListResult<T>>;
  listRegistrationsByFestival<T = any>(festivalId: string): Promise<ListResult<T>>;
  updateRegistration<T = any>(registrationId: string, updates: Record<string, unknown>): Promise<QueryResult<T>>;
  safeUnassignRegistration<T = any>(registrationId: string, reason?: string | null): Promise<QueryResult<T>>;
  updateParticipant<T = any>(participantId: string, updates: Record<string, unknown>): Promise<QueryResult<T>>;
  deleteParticipant(participantId: string): Promise<QueryResult<void>>;
  deleteParticipants(participantIds: string[]): Promise<QueryResult<void>>;
  updateParticipants(participantIds: string[], updates: Record<string, unknown>): Promise<QueryResult<void>>;
  countParticipantsByCategory(categoryCode: string, festivalId?: string): Promise<QueryResult<number>>;
  createParticipant<T = any>(payload: Record<string, unknown>): Promise<QueryResult<T>>;
  createParticipants<T = any>(payloads: Record<string, unknown>[]): Promise<ListResult<T>>;
  createRegistration<T = any>(payload: Record<string, unknown>): Promise<QueryResult<T>>;
  listParticipantDuplicateKeys(tenantId: string): Promise<ListResult<{ name: string | null; dob: string | null }>>;
  getTenantOrgType(tenantId: string): Promise<QueryResult<{ org_type: string | null }>>;
  listOrganisations<T = any>(tenantId: string): Promise<ListResult<T>>;
  getAdminDashboardStats(tenantId: string): Promise<QueryResult<{
    orgName: string;
    orgType: string;
    participantsCount: number;
    participantsLast7Days: number;
    itemsCount: number;
    pendingRegsCount: number;
    pendingRegsLast7Days: number;
    activeSchedulesCount: number;
    recentRegistrations: {
      id: string;
      participantName: string;
      itemName: string;
      organisationName: string;
      status: string;
      createdAt: string;
    }[];
  }>>;
  
  // Schedule & Venue Methods
  listVenues<T = any>(tenantId: string, festivalId?: string): Promise<ListResult<T>>;
  createVenue<T = any>(payload: Record<string, unknown>): Promise<QueryResult<T>>;
  updateVenue<T = any>(id: string, payload: Record<string, unknown>): Promise<QueryResult<T>>;
  deleteVenue(id: string): Promise<QueryResult<void>>;
  
  listSchedules<T = any>(tenantId: string, festivalId?: string): Promise<ListResult<T>>;
  createSchedule<T = any>(payload: Record<string, unknown>): Promise<QueryResult<T>>;
  createSchedules<T = any>(festivalId: string, payloads: Record<string, unknown>[]): Promise<ListResult<T>>;
  updateSchedule<T = any>(id: string, payload: Record<string, unknown>): Promise<QueryResult<T>>;
  updateScheduleAssignment<T = any>(scheduleId: string, venueId: string | null, updateSubstages: boolean, substageConfig: unknown): Promise<QueryResult<T>>;
  deleteSchedule(id: string): Promise<QueryResult<void>>;

  // Code Letter Management Methods
  getParticipantConflicts(participantIds: string[], currentScheduleId: string, tenantId?: string): Promise<QueryResult<Record<string, Set<string>>>>;
  updateCodeLetter(registrationId: string, codeLetter: string): Promise<QueryResult<void>>;
  stageUpdateCodeLetter(scheduleId: string, registrationId: string, codeLetter: string): Promise<QueryResult<unknown>>;

  // Judge Methods
  listJudges<T = any>(tenantId: string): Promise<ListResult<T>>;
  createJudge<T = any>(payload: Record<string, unknown>): Promise<QueryResult<T>>;
  updateJudge<T = any>(id: string, payload: Record<string, unknown>): Promise<QueryResult<T>>;
  deleteJudge(id: string): Promise<QueryResult<void>>;
  listJudgeActivityLogs<T = any>(tenantId: string): Promise<ListResult<T>>;
  assignJudgesToSchedule(scheduleId: string, judgeIds: string[]): Promise<QueryResult<void>>;
  removeJudgeFromSchedule(scheduleId: string, judgeId: string, force?: boolean): Promise<QueryResult<void>>;
  getScheduleJudges<T = any>(scheduleId: string): Promise<ListResult<T>>;

  // Mark Entry Methods
  listMarkEntries<T = any>(scheduleId: string, complete?: boolean): Promise<ListResult<T>>;
  upsertMarkEntry<T = any>(payload: Record<string, unknown>): Promise<QueryResult<T>>;
  finalizeMarkEntry(markEntryId: string): Promise<QueryResult<void>>;
  unlockJudgeMarks(scheduleId: string, judgeId: string): Promise<QueryResult<void>>;
  unlockScheduleMarks(scheduleId: string): Promise<QueryResult<void>>;
  getRegistrationsBySchedule<T = any>(scheduleId: string): Promise<ListResult<T>>;
  getJudgeRegistrationsByToken<T = any>(token: string): Promise<ListResult<T>>;
  submitJudgeMark<T = any>(payload: {
    token: string;
    registrationId: string;
    criteriaScores: Record<string, number>;
    totalMark: number;
    status: 'draft' | 'final';
    entryMode?: 'criteria' | 'total_only';
    maxMark?: number;
    criteriaSnapshot?: { key: string; label: string; max: number }[];
  }): Promise<QueryResult<T>>;
  submitJudgeMarks<T = any>(payload: {
    token: string;
    entries: { registrationId: string; criteriaScores: Record<string, number>; totalMark: number }[];
    entryMode: 'criteria' | 'total_only';
    maxMark: number;
    criteriaSnapshot?: { key: string; label: string; max: number }[];
  }): Promise<QueryResult<T>>;
  
  // Results Methods
  listResults<T = any>(scheduleId: string): Promise<ListResult<T>>;
  publishResults(input: CompetitionPublication): Promise<QueryResult<void>>;
  listAdminLeaderboard<T = any>(tenantId?: string | null, festivalId?: string | null): Promise<ListResult<T>>;
  listPublicLeaderboard<T = any>(tenantId?: string | null, festivalId?: string | null): Promise<ListResult<T>>;
  listPublicPublishedResults<T = any>(tenantId?: string | null, festivalId?: string | null, includeParticipantDetails?: boolean, scope?: 'results' | 'participant_results'): Promise<ListResult<T>>;
  getPublicLeaderboardSettings<T = any>(tenantId?: string | null, festivalId?: string | null): Promise<QueryResult<T>>;
  // Result Visibility Management
  listAdminPublishedResults<T = any>(tenantId?: string | null, festivalId?: string | null): Promise<ListResult<T>>;
  listPosterStudioPublishedResults<T = any>(tenantId?: string | null, festivalId?: string | null): Promise<ListResult<T>>;
  listFestivalResults<T = any>(tenantId?: string | null, festivalId?: string | null): Promise<ListResult<T>>;
  updateResultVisibility(resultId: string, status: 'draft' | 'ready' | 'published' | 'hidden' | 'archived'): Promise<QueryResult<void>>;
  bulkUpdateResultVisibility(resultIds: string[], status: 'draft' | 'ready' | 'published' | 'hidden' | 'archived'): Promise<QueryResult<void>>;

  // Judge Token Methods (One-Time Access)
  generateJudgeToken<T = any>(payload: { judgeId: string; scheduleId: string; tenantId: string; createdBy: string; forceRefresh?: boolean }): Promise<QueryResult<T>>;
  validateJudgeToken<T = any>(token: string): Promise<QueryResult<T>>;
  expireJudgeToken(token: string): Promise<QueryResult<void>>;
  listJudgeTokens<T = any>(scheduleId: string): Promise<ListResult<T>>;
  getJudgeSubmissionSummary<T = any>(scheduleId: string): Promise<ListResult<T>>;
  getScheduleReadiness<T = any>(scheduleId: string): Promise<ListResult<T>>;
  logJudgeActivity(payload: { judgeId: string; scheduleId: string; tenantId: string; actionType: string; actionDetails: Record<string, any>; token?: string }): Promise<QueryResult<void>>;


  // Leaderboard Settings & Poster Template Methods
  getLeaderboardSettings<T = any>(festivalId: string): Promise<QueryResult<T>>;
  upsertLeaderboardSettings<T = any>(payload: Record<string, unknown>): Promise<QueryResult<T>>;
  getPosterTemplates<T = any>(festivalId: string): Promise<ListResult<T>>;
  upsertPosterTemplate<T = any>(payload: Record<string, unknown>): Promise<QueryResult<T>>;
  deletePosterTemplate(templateId: string): Promise<QueryResult<void>>;
  saveGeneratedPoster<T = any>(payload: Record<string, unknown>): Promise<QueryResult<T>>;

  // Super Admin Methods
  getSuperAdminStats(): Promise<QueryResult<{ orgs: number; tenants: number }>>;
  listGlobalOrganisations<T = any>(): Promise<ListResult<T>>;
  createGlobalOrganisation<T = any>(payload: Record<string, unknown>): Promise<QueryResult<T>>;
  archiveGlobalOrganisation(id: string): Promise<QueryResult<void>>;
  restoreGlobalOrganisation(id: string): Promise<QueryResult<void>>;
  permanentlyDeleteArchivedOrganisation(id: string): Promise<QueryResult<void>>;
  listTenantAccounts<T = any>(): Promise<ListResult<T>>;
  revokeTenantAccess(orgId: string): Promise<QueryResult<void>>;
  disableTenantAccess(orgId: string, reason?: string): Promise<QueryResult<void>>;
  enableTenantAccess(orgId: string, reason?: string): Promise<QueryResult<void>>;
  getTenantLeaderboardAgentPrompt<T = any>(tenantId: string): Promise<QueryResult<T>>;

  // Bulk Unit Reassignment Methods
  previewBulkUnitAssignment(participantIds: string[], targetUnitId: string, tenantId: string): Promise<ListResult<any>>;
  executeBulkUnitAssignment(participantIds: string[], expectedHashes: string[], targetUnitId: string, batchId: string, tenantId: string): Promise<QueryResult<any>>;
  rollbackUnitAssignment(batchId: string): Promise<QueryResult<any>>;
  listParticipantUnitAuditLogs<T = any>(): Promise<ListResult<T>>;
  listParticipantUnitBatches<T = any>(tenantId: string): Promise<ListResult<T>>;
  createParticipantUnitBatch<T = any>(payload: Record<string, unknown>): Promise<QueryResult<T>>;
  updateParticipantUnitBatch<T = any>(id: string, updates: Record<string, unknown>): Promise<QueryResult<T>>;
  createSystemEvent<T = any>(payload: Record<string, unknown>): Promise<QueryResult<T>>;

  // Junior Dataset Import
  createImportSession<T = any>(payload: Record<string, unknown>): Promise<QueryResult<T>>;
  updateImportSession<T = any>(id: string, updates: Record<string, unknown>): Promise<QueryResult<T>>;
  executeJuniorImportChunk(payload: { tenant_id: string; festival_id: string; session_id: string | null; participants: any[] }): Promise<QueryResult<any>>;
  executeSeniorImportChunk(payload: { tenant_id: string; festival_id: string; session_id: string | null; participants: any[] }): Promise<QueryResult<any>>;
  executeUpperPrimaryImportChunk(payload: { tenant_id: string; festival_id: string; session_id: string | null; participants: any[] }): Promise<QueryResult<any>>;
  executeLpImportChunk(payload: { tenant_id: string; festival_id: string; session_id: string | null; participants: any[] }): Promise<QueryResult<any>>;
  executeHsImportChunk(payload: { tenant_id: string; festival_id: string; session_id: string | null; participants: any[] }): Promise<QueryResult<any>>;
  executeHssImportChunk(payload: { tenant_id: string; festival_id: string; session_id: string | null; participants: any[] }): Promise<QueryResult<any>>;
  executeGeneralImportChunk(payload: { tenant_id: string; festival_id: string; session_id: string | null; participants: any[] }): Promise<QueryResult<any>>;
  validateChestNumbers(festivalId: string, chestNumbers: string[]): Promise<ListResult<{ chest_number: string; name: string }>>;
}
