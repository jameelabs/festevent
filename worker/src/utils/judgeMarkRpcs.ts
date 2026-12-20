import type { AuthUser, D1DatabaseConnection } from '../types';
import { bumpPublicSnapshotRevision, hydrateRow } from '../routes/db';
import { hydratePointsConfigRow } from './pointsConfig';
import { generateUuid } from './crypto';
import { RpcHttpError } from './programManagementRpcs';
import { syncSingleItemResultsToTally } from './resultTallyRpcs';

function asStr(val: unknown): string | null {
  if (val === null || val === undefined) return null;
  const s = String(val).trim();
  return s.length > 0 ? s : null;
}

function asNum(val: unknown, fallback = 0): number {
  if (val === null || val === undefined || val === '') return fallback;
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

function asArr<T = unknown>(raw: unknown): T[] {
  if (Array.isArray(raw)) return raw as T[];
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as T[]) : [];
    } catch {
      return [];
    }
  }
  return [];
}

function asObj(raw: unknown): Record<string, unknown> {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) return raw as Record<string, unknown>;
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : {};
    } catch {
      return {};
    }
  }
  return {};
}

function assertAdmin(authUser: AuthUser | null, actionLabel: string): AuthUser {
  if (!authUser) {
    throw new RpcHttpError(401, 'UNAUTHORIZED', `Authentication is required to ${actionLabel}.`);
  }
  const role = String(authUser.role ?? '').trim().toLowerCase();
  const allowed =
    authUser.is_superadmin || role === 'admin' || role === 'superadmin' || role === 'tenant_admin';
  if (!allowed) {
    throw new RpcHttpError(403, 'FORBIDDEN', `Administrator access is required to ${actionLabel}.`);
  }
  return authUser;
}

function assertTenantScope(authUser: AuthUser, targetTenantId: string | null | undefined, actionLabel: string): void {
  if (authUser.is_superadmin) return;
  const userTenant = String(authUser.tenant_id ?? '').trim();
  const resourceTenant = String(targetTenantId ?? '').trim();
  if (userTenant && resourceTenant && userTenant !== resourceTenant) {
    throw new RpcHttpError(403, 'FORBIDDEN', `Cannot ${actionLabel} for another tenant.`);
  }
}

export interface ValidatedJudgeTokenRow {
  id: string;
  judge_id: string;
  schedule_id: string;
  tenant_id: string;
  token: string;
  expires_at: string | null;
  is_revoked: number;
  status: string;
  festival_id: string;
  item_id: string;
}

/**
 * Resolves and validates an active, unrevoked, non-expired judge token
 * case-insensitively (`UPPER(token)`), along with its schedule's festival & item.
 */
export async function resolveValidJudgeToken(
  db: D1DatabaseConnection,
  rawToken: unknown,
  nowIso: string,
): Promise<ValidatedJudgeTokenRow> {
  const token = (asStr(rawToken) || '').toUpperCase();
  if (!token) {
    throw new RpcHttpError(401, 'INVALID_TOKEN', 'A valid judge access code is required.');
  }

  const row = await db
    .prepare(
      `SELECT jt.id, jt.judge_id, jt.schedule_id, jt.tenant_id, jt.token,
              jt.expires_at, jt.is_revoked, jt.status,
              s.festival_id, s.item_id
       FROM judge_tokens jt
       JOIN schedules s ON s.id = jt.schedule_id
       WHERE UPPER(jt.token) = ?
       LIMIT 1`,
    )
    .bind(token)
    .first<ValidatedJudgeTokenRow>();

  if (!row) {
    throw new RpcHttpError(401, 'INVALID_TOKEN', 'Invalid judge access code. Please request a fresh code.');
  }
  if (Number(row.is_revoked ?? 0) === 1 || row.status === 'revoked' || row.status === 'closed' || row.status === 'expired') {
    throw new RpcHttpError(401, 'TOKEN_REVOKED', 'This judge access code has been closed or revoked.');
  }
  if (row.expires_at) {
    const expMs = Date.parse(row.expires_at);
    const nowMs = Date.parse(nowIso) || Date.now();
    if (Number.isFinite(expMs) && expMs < nowMs) {
      throw new RpcHttpError(401, 'TOKEN_EXPIRED', 'This judge access code has expired. Please request a new code.');
    }
  }
  return row;
}

function normalizeEntryMode(raw: unknown): 'criteria' | 'total_only' {
  const val = String(raw ?? '').trim().toLowerCase();
  return val === 'total_only' ? 'total_only' : 'criteria';
}

function normalizeMaxMark(raw: unknown): number {
  if (raw === null || raw === undefined || raw === '') return 100;
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0 || n > 10000) {
    throw new RpcHttpError(400, 'INVALID_INPUT', 'Maximum mark must be between 1 and 10000.');
  }
  return Math.round(n * 100) / 100;
}

function validateMarkNumber(raw: unknown, maxMark: number): number {
  const n = Number(raw ?? 0);
  if (!Number.isFinite(n) || n < 0 || n > Math.max(maxMark, 10000)) {
    throw new RpcHttpError(400, 'INVALID_INPUT', `Total mark must be a valid number between 0 and ${Math.max(maxMark, 10000)}.`);
  }
  return Math.round(n * 100) / 100;
}

async function fetchValidRegistrationIdsForItem(
  db: D1DatabaseConnection,
  festivalId: string,
  itemId: string,
): Promise<Set<string>> {
  const res = await db
    .prepare(
      `SELECT id FROM registrations
       WHERE festival_id = ? AND item_id = ? AND COALESCE(status, 'approved') != 'rejected'`,
    )
    .bind(festivalId, itemId)
    .all<{ id: string }>();
  return new Set((res.results ?? []).map((r) => String(r.id)));
}

/**
 * Single-row token-bound draft/final mark upsert (`upsert_judge_mark`).
 */
export async function handleUpsertJudgeMark(
  db: D1DatabaseConnection,
  params: Record<string, unknown>,
  now: string,
): Promise<Record<string, unknown> | null> {
  const jt = await resolveValidJudgeToken(db, params.p_token, now);
  const registrationId = asStr(params.p_registration_id);
  if (!registrationId) {
    throw new RpcHttpError(400, 'INVALID_INPUT', 'Participant registration ID is required to save a mark.');
  }

  const validRegIds = await fetchValidRegistrationIdsForItem(db, jt.festival_id, jt.item_id);
  if (!validRegIds.has(registrationId)) {
    throw new RpcHttpError(400, 'INVALID_REGISTRATION', 'Registration does not belong to this judging schedule.');
  }

  const entryMode = normalizeEntryMode(params.p_entry_mode);
  const maxMark = normalizeMaxMark(params.p_max_mark);
  const totalMark = validateMarkNumber(params.p_total_mark, maxMark);
  const criteriaScores = JSON.stringify(asObj(params.p_criteria_scores));
  const criteriaSnapshot = JSON.stringify(asArr(params.p_criteria_snapshot));
  const isFinal =
    params.p_status === 'final' || params.p_is_final === true || params.p_is_draft === false ? 1 : 0;
  const isDraft = isFinal ? 0 : 1;

  const row = await db
    .prepare(
      `INSERT INTO mark_entries (
         id, tenant_id, schedule_id, judge_id, registration_id,
         criteria_scores, total_mark, is_draft, is_final, submitted_at,
         entry_mode_snapshot, max_mark_snapshot, criteria_snapshot, token_id, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(schedule_id, judge_id, registration_id) DO UPDATE SET
         criteria_scores = excluded.criteria_scores,
         total_mark = excluded.total_mark,
         is_draft = excluded.is_draft,
         is_final = excluded.is_final,
         submitted_at = CASE WHEN excluded.is_final = 1 THEN excluded.submitted_at ELSE mark_entries.submitted_at END,
         entry_mode_snapshot = excluded.entry_mode_snapshot,
         max_mark_snapshot = excluded.max_mark_snapshot,
         criteria_snapshot = excluded.criteria_snapshot,
         token_id = COALESCE(excluded.token_id, mark_entries.token_id),
         updated_at = excluded.updated_at
       RETURNING *`,
    )
    .bind(
      generateUuid(),
      jt.tenant_id,
      jt.schedule_id,
      jt.judge_id,
      registrationId,
      criteriaScores,
      totalMark,
      isDraft,
      isFinal,
      isFinal ? now : null,
      entryMode,
      maxMark,
      criteriaSnapshot,
      jt.id,
      now,
    )
    .first<Record<string, unknown>>();

  return row ? hydrateRow(row) : null;
}

/**
 * Batch final mark submission (`submit_judge_marks`) from Judge Portal.
 * Fixes `NOT NULL constraint failed: mark_entries.registration_id` by reading `p_entries`,
 * validating every registration belongs to the token's schedule/item, and persisting atomically.
 */
export async function handleSubmitJudgeMarks(
  db: D1DatabaseConnection,
  params: Record<string, unknown>,
  now: string,
): Promise<Record<string, unknown>> {
  const jt = await resolveValidJudgeToken(db, params.p_token, now);
  const entryMode = normalizeEntryMode(params.p_entry_mode);
  const maxMark = normalizeMaxMark(params.p_max_mark);
  const criteriaSnapshot = JSON.stringify(asArr(params.p_criteria_snapshot));

  let rawEntries = asArr<Record<string, unknown>>(params.p_entries);
  if (rawEntries.length === 0 && asStr(params.p_registration_id)) {
    rawEntries = [
      {
        registration_id: params.p_registration_id,
        criteria_scores: params.p_criteria_scores ?? {},
        total_mark: params.p_total_mark ?? 0,
      },
    ];
  }

  if (rawEntries.length === 0) {
    throw new RpcHttpError(400, 'INVALID_INPUT', 'At least one participant mark entry is required to submit marks.');
  }

  const validRegIds = await fetchValidRegistrationIdsForItem(db, jt.festival_id, jt.item_id);
  const statements: D1PreparedStatement[] = [];
  const seenRegs = new Set<string>();

  for (const raw of rawEntries) {
    const registrationId = asStr(raw?.registration_id ?? raw?.registrationId);
    if (!registrationId) {
      throw new RpcHttpError(400, 'INVALID_INPUT', 'Each submitted mark entry must include a valid registration_id.');
    }
    if (!validRegIds.has(registrationId)) {
      throw new RpcHttpError(
        400,
        'INVALID_REGISTRATION',
        `Registration ${registrationId} does not belong to this judging schedule.`,
      );
    }
    if (seenRegs.has(registrationId)) continue;
    seenRegs.add(registrationId);

    const totalMark = validateMarkNumber(raw?.total_mark ?? raw?.totalMark ?? 0, maxMark);
    const criteriaScores = JSON.stringify(asObj(raw?.criteria_scores ?? raw?.criteriaScores));

    statements.push(
      db
        .prepare(
          `INSERT INTO mark_entries (
             id, tenant_id, schedule_id, judge_id, registration_id,
             criteria_scores, total_mark, is_draft, is_final, submitted_at,
             entry_mode_snapshot, max_mark_snapshot, criteria_snapshot, token_id, updated_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, 1, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(schedule_id, judge_id, registration_id) DO UPDATE SET
             criteria_scores = excluded.criteria_scores,
             total_mark = excluded.total_mark,
             is_draft = 0,
             is_final = 1,
             submitted_at = excluded.submitted_at,
             entry_mode_snapshot = excluded.entry_mode_snapshot,
             max_mark_snapshot = excluded.max_mark_snapshot,
             criteria_snapshot = excluded.criteria_snapshot,
             token_id = COALESCE(excluded.token_id, mark_entries.token_id),
             updated_at = excluded.updated_at
           RETURNING *`,
        )
        .bind(
          generateUuid(),
          jt.tenant_id,
          jt.schedule_id,
          jt.judge_id,
          registrationId,
          criteriaScores,
          totalMark,
          now,
          entryMode,
          maxMark,
          criteriaSnapshot,
          jt.id,
          now,
        ),
    );
  }

  statements.push(
    db
      .prepare(`UPDATE judge_tokens SET is_used = 1, used_at = COALESCE(used_at, ?) WHERE id = ?`)
      .bind(now, jt.id),
  );

  const batchResults = await db.batch<Record<string, unknown>>(statements);
  const savedRows = batchResults
    .slice(0, seenRegs.size)
    .flatMap((res) => (res.results ?? []).map(hydrateRow));

  return {
    ok: true,
    schedule_id: jt.schedule_id,
    judge_id: jt.judge_id,
    submitted_count: seenRegs.size,
    entries: savedRows,
  };
}

/**
 * Admin manual mark upsert (`admin_upsert_mark`) with admin auth, tenant ownership,
 * registration verification, and snapshot preservation.
 */
export async function handleAdminUpsertMark(
  db: D1DatabaseConnection,
  authUser: AuthUser | null,
  params: Record<string, unknown>,
  now: string,
): Promise<Record<string, unknown> | null> {
  const actor = assertAdmin(authUser, 'record or update judge marks');
  const scheduleId = asStr(params.p_schedule_id);
  const judgeId = asStr(params.p_judge_id);
  const registrationId = asStr(params.p_registration_id);

  if (!scheduleId || !judgeId || !registrationId) {
    throw new RpcHttpError(
      400,
      'INVALID_INPUT',
      'Schedule ID, Judge ID, and Registration ID are all required to save a mark.',
    );
  }

  const sched = await db
    .prepare(`SELECT id, tenant_id, festival_id, item_id FROM schedules WHERE id = ? LIMIT 1`)
    .bind(scheduleId)
    .first<{ id: string; tenant_id: string; festival_id: string; item_id: string }>();
  if (!sched) {
    throw new RpcHttpError(404, 'NOT_FOUND', 'Schedule was not found.');
  }
  assertTenantScope(actor, sched.tenant_id, 'update marks');

  const judge = await db
    .prepare(`SELECT id, tenant_id FROM judges WHERE id = ? LIMIT 1`)
    .bind(judgeId)
    .first<{ id: string; tenant_id: string }>();
  if (!judge) {
    throw new RpcHttpError(404, 'NOT_FOUND', 'Judge was not found.');
  }
  assertTenantScope(actor, judge.tenant_id, 'update judge marks');

  const validRegIds = await fetchValidRegistrationIdsForItem(db, sched.festival_id, sched.item_id);
  if (!validRegIds.has(registrationId)) {
    throw new RpcHttpError(400, 'INVALID_REGISTRATION', 'Registration does not belong to this schedule.');
  }

  const entryMode = normalizeEntryMode(params.p_entry_mode);
  const maxMark = normalizeMaxMark(params.p_max_mark);
  const totalMark = validateMarkNumber(params.p_total_mark, maxMark);
  const criteriaScores = JSON.stringify(asObj(params.p_criteria_scores));
  const criteriaSnapshot = JSON.stringify(asArr(params.p_criteria_snapshot));
  const isFinal =
    params.p_status === 'draft' || params.p_is_draft === true || params.p_is_final === false ? 0 : 1;
  const isDraft = isFinal ? 0 : 1;

  const row = await db
    .prepare(
      `INSERT INTO mark_entries (
         id, tenant_id, schedule_id, judge_id, registration_id,
         criteria_scores, total_mark, is_draft, is_final, submitted_at,
         entry_mode_snapshot, max_mark_snapshot, criteria_snapshot, token_id, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)
       ON CONFLICT(schedule_id, judge_id, registration_id) DO UPDATE SET
         criteria_scores = excluded.criteria_scores,
         total_mark = excluded.total_mark,
         is_draft = excluded.is_draft,
         is_final = excluded.is_final,
         submitted_at = COALESCE(excluded.submitted_at, mark_entries.submitted_at),
         entry_mode_snapshot = excluded.entry_mode_snapshot,
         max_mark_snapshot = excluded.max_mark_snapshot,
         criteria_snapshot = excluded.criteria_snapshot,
         updated_at = excluded.updated_at
       RETURNING *`,
    )
    .bind(
      generateUuid(),
      sched.tenant_id,
      scheduleId,
      judgeId,
      registrationId,
      criteriaScores,
      totalMark,
      isDraft,
      isFinal,
      isFinal ? now : null,
      entryMode,
      maxMark,
      criteriaSnapshot,
      now,
    )
    .first<Record<string, unknown>>();

  return row ? hydrateRow(row) : null;
}

/**
 * Revokes/expires a judge token by either `p_token_id` OR `p_token` (case-insensitive).
 */
export async function handleExpireJudgeToken(
  db: D1DatabaseConnection,
  authUser: AuthUser | null,
  params: Record<string, unknown>,
  now: string,
): Promise<Record<string, unknown>> {
  const tokenId = asStr(params.p_token_id);
  const tokenCode = (asStr(params.p_token) || '').toUpperCase();
  if (!tokenId && !tokenCode) {
    throw new RpcHttpError(400, 'INVALID_INPUT', 'Token ID or access code is required to expire a judge token.');
  }

  let existing: { id: string; tenant_id: string | null } | null = null;
  if (tokenId) {
    existing = await db
      .prepare(`SELECT id, tenant_id FROM judge_tokens WHERE id = ? LIMIT 1`)
      .bind(tokenId)
      .first<{ id: string; tenant_id: string | null }>();
  } else {
    existing = await db
      .prepare(`SELECT id, tenant_id FROM judge_tokens WHERE UPPER(token) = ? LIMIT 1`)
      .bind(tokenCode)
      .first<{ id: string; tenant_id: string | null }>();
  }

  if (!existing) {
    return { ok: true, expired: false };
  }

  // Admin calls by token_id must match tenant scope; judge self-expiry passes exact token secret.
  if (tokenId && !tokenCode) {
    const actor = assertAdmin(authUser, 'expire a judge access code');
    assertTenantScope(actor, existing.tenant_id, 'expire judge access codes');
  }

  await db
    .prepare(`UPDATE judge_tokens SET is_revoked = 1, revoked_at = ?, status = 'expired' WHERE id = ?`)
    .bind(now, existing.id)
    .run();

  return { ok: true, expired: true, token_id: existing.id };
}

/**
 * Logs judge portal activity, accepting both `p_action_type`/`p_action`,
 * `p_action_details`/`p_details`, and `p_token`/`p_token_id`.
 */
export async function handleLogJudgeActivity(
  db: D1DatabaseConnection,
  authUser: AuthUser | null,
  params: Record<string, unknown>,
  now: string,
): Promise<Record<string, unknown>> {
  let tenantId = asStr(params.p_tenant_id) || authUser?.tenant_id || null;
  let judgeId = asStr(params.p_judge_id);
  let scheduleId = asStr(params.p_schedule_id);
  let tokenId = asStr(params.p_token_id);

  const rawToken = (asStr(params.p_token) || '').toUpperCase();
  if (rawToken) {
    const jt = await db
      .prepare(`SELECT id, tenant_id, judge_id, schedule_id FROM judge_tokens WHERE UPPER(token) = ? LIMIT 1`)
      .bind(rawToken)
      .first<{ id: string; tenant_id: string; judge_id: string; schedule_id: string }>();
    if (jt) {
      tokenId = tokenId || jt.id;
      tenantId = tenantId || jt.tenant_id;
      judgeId = judgeId || jt.judge_id;
      scheduleId = scheduleId || jt.schedule_id;
    }
  }

  if (!tenantId && scheduleId) {
    const sched = await db
      .prepare(`SELECT tenant_id FROM schedules WHERE id = ? LIMIT 1`)
      .bind(scheduleId)
      .first<{ tenant_id: string | null }>();
    tenantId = sched?.tenant_id || null;
  }

  const action = asStr(params.p_action_type ?? params.p_action) || 'activity';
  const details = JSON.stringify(asObj(params.p_action_details ?? params.p_details));

  await db
    .prepare(
      `INSERT INTO judge_activity_logs (id, tenant_id, judge_id, schedule_id, token_id, action, details, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(generateUuid(), tenantId || 'fe-tenant-0001', judgeId, scheduleId, tokenId, action, details, now)
    .run();

  return { ok: true, action };
}

export interface ComputedCompetitionScoreRow {
  registration_id: string;
  total_score: number;
  rank: number | null;
  grade: string | null;
  rank_points: number;
  grade_points: number;
  points_awarded: number;
}

/**
 * Shared tie-safe competition score calculator used by both
 * `preview_competition_points` and `publish_results_closing_judge_codes`.
 * Supports both `p_mode = 'judges'` (reads D1 `mark_entries`) and `p_mode = 'manual'` (`raw_marks`).
 */
export async function computeCompetitionScoresFromSchedule(
  db: D1DatabaseConnection,
  params: Record<string, unknown>,
): Promise<{
  schedule: { id: string; tenant_id: string; festival_id: string; item_id: string; participation_type: string } | null;
  configVersion: number;
  rows: ComputedCompetitionScoreRow[];
}> {
  const scheduleId = asStr(params.p_schedule_id);
  const mode = String(params.p_mode ?? 'judges').trim().toLowerCase();
  const rawEntries = asArr<Record<string, unknown>>(params.p_entries);
  const zeroMaximum = asNum(params.p_zero_maximum, 100) || 100;

  let schedule: { id: string; tenant_id: string; festival_id: string; item_id: string; participation_type: string } | null =
    null;

  if (scheduleId) {
    schedule = await db
      .prepare(
        `SELECT s.id, s.tenant_id, s.festival_id, s.item_id,
                COALESCE(i.participation_type, 'individual') AS participation_type
         FROM schedules s
         JOIN items i ON i.id = s.item_id
         WHERE s.id = ?
         LIMIT 1`,
      )
      .bind(scheduleId)
      .first<{ id: string; tenant_id: string; festival_id: string; item_id: string; participation_type: string }>();
  }

  const festivalId = schedule?.festival_id ?? null;
  const isGroup = schedule?.participation_type === 'group';

  const rawCfg = festivalId
    ? await db
        .prepare(`SELECT * FROM points_config WHERE festival_id = ? ORDER BY config_version DESC LIMIT 1`)
        .bind(festivalId)
        .first<Record<string, unknown>>()
    : null;
  const cfg = rawCfg ? hydratePointsConfigRow(hydrateRow(rawCfg)) : null;
  const configVersion = asNum(cfg?.config_version, 1);

  const thresholds = asObj(cfg?.grade_thresholds ?? cfg?.thresholds);
  const tAPlus = asNum(thresholds.a_plus ?? thresholds.aPlus ?? thresholds['A+'], 80);
  const tA = asNum(thresholds.a ?? thresholds.A, 70);
  const tB = asNum(thresholds.b ?? thresholds.B, 60);
  const tC = asNum(thresholds.c ?? thresholds.C, 50);

  const brackets = asArr<Record<string, unknown>>(
    isGroup && cfg?.separate_group_brackets && asArr(cfg?.group_point_brackets).length > 0
      ? cfg.group_point_brackets
      : cfg?.point_brackets,
  );
  const selectedBracketKey = asStr(params.p_bracket);
  const chosenBracket =
    (selectedBracketKey ? brackets.find((b) => String(b?.key ?? '') === selectedBracketKey) : null) ??
    brackets.find((b) => b?.enabled !== false) ??
    brackets[0];
  const bracketPts = asArr<unknown>(chosenBracket?.points);
  const gradeAPlusPts = asNum(bracketPts[0] ?? cfg?.grade_a_plus, 5);
  const gradeAPts = asNum(bracketPts[1] ?? cfg?.grade_a, 3);
  const gradeBPts = asNum(bracketPts[2] ?? cfg?.grade_b, 1);
  const gradeCPts = asNum(bracketPts[3] ?? cfg?.grade_c, 0);

  const r1 = asNum(cfg?.rank_1_points ?? cfg?.individual_first, 5);
  const r2 = asNum(cfg?.rank_2_points ?? cfg?.individual_second, 3);
  const r3 = asNum(cfg?.rank_3_points ?? cfg?.individual_third, 1);
  const g1 = asNum(cfg?.group_first ?? cfg?.rank_1_points, r1);
  const g2 = asNum(cfg?.group_second ?? cfg?.rank_2_points, r2);
  const g3 = asNum(cfg?.group_third ?? cfg?.rank_3_points, r3);

  // Load D1 mark_entries for judge-scored schedules when needed
  const marksByReg = new Map<string, { total: number; maximum: number }[]>();
  if (scheduleId && mode !== 'manual') {
    const meRes = await db
      .prepare(
        `SELECT registration_id, total_mark, max_mark_snapshot, is_final
         FROM mark_entries
         WHERE schedule_id = ?
         ORDER BY is_final DESC, updated_at DESC`,
      )
      .bind(scheduleId)
      .all<{ registration_id: string; total_mark: number; max_mark_snapshot: number | null; is_final: number }>();

    const allMarks = meRes.results ?? [];
    const hasAnyFinal = allMarks.some((m) => Number(m.is_final ?? 0) === 1);
    const chosenMarks = hasAnyFinal ? allMarks.filter((m) => Number(m.is_final ?? 0) === 1) : allMarks;

    for (const m of chosenMarks) {
      const regId = String(m.registration_id || '');
      if (!regId) continue;
      const list = marksByReg.get(regId) ?? [];
      list.push({
        total: asNum(m.total_mark, 0),
        maximum: asNum(m.max_mark_snapshot, zeroMaximum) || zeroMaximum,
      });
      marksByReg.set(regId, list);
    }
  }

  // If caller did not pass p_entries for a judge schedule, derive from schedule's registrations
  let targetEntries = rawEntries;
  if (targetEntries.length === 0 && schedule) {
    const regRes = await db
      .prepare(
        `SELECT id FROM registrations
         WHERE festival_id = ? AND item_id = ? AND COALESCE(status, 'approved') != 'rejected'`,
      )
      .bind(schedule.festival_id, schedule.item_id)
      .all<{ id: string }>();
    targetEntries = (regRes.results ?? []).map((r) => ({ registration_id: r.id }));
  }

  const scored = targetEntries
    .map((entry) => {
      const registrationId = asStr(entry?.registration_id ?? entry?.registrationId);
      if (!registrationId) return null;

      const explicitRawMarks = asArr<{ total?: number; maximum?: number }>(entry.raw_marks);
      const scalarRawMark =
        typeof entry.raw_marks === 'number' || (typeof entry.raw_marks === 'string' && entry.raw_marks.trim() !== '' && Number.isFinite(Number(entry.raw_marks)))
          ? Number(entry.raw_marks)
          : null;
      const sourceMarks =
        explicitRawMarks.length > 0 ? explicitRawMarks : (marksByReg.get(registrationId) ?? []);

      let total = 0;
      let max = zeroMaximum;
      if (explicitRawMarks.length > 0) {
        total = explicitRawMarks.reduce((sum, m) => sum + asNum(m.total, 0), 0) / explicitRawMarks.length;
        max = explicitRawMarks.reduce((sum, m) => sum + (asNum(m.maximum, zeroMaximum) || zeroMaximum), 0) / explicitRawMarks.length;
      } else if (scalarRawMark !== null) {
        total = scalarRawMark;
      } else if (sourceMarks.length > 0) {
        total = sourceMarks.reduce((sum, m) => sum + asNum(m.total, 0), 0) / sourceMarks.length;
        max = sourceMarks.reduce((sum, m) => sum + (asNum(m.maximum, zeroMaximum) || zeroMaximum), 0) / sourceMarks.length;
      } else if (entry.total_score !== undefined && entry.total_score !== null) {
        total = asNum(entry.total_score, 0);
      }

      const pct = max > 0 ? (total / max) * 100 : 0;
      let grade: string | null = null;
      let gradePts = 0;
      if (pct >= tAPlus) {
        grade = 'A+';
        gradePts = gradeAPlusPts;
      } else if (pct >= tA) {
        grade = 'A';
        gradePts = gradeAPts;
      } else if (pct >= tB) {
        grade = 'B';
        gradePts = gradeBPts;
      } else if (pct >= tC) {
        grade = 'C';
        gradePts = gradeCPts;
      }

      return {
        registration_id: registrationId,
        total_score: Math.round(total * 100) / 100,
        pct,
        grade,
        gradePts,
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  // Tie-safe consecutive ranking (1, 2, 2, 3) for positive scores
  const sorted = [...scored].sort((a, b) => b.total_score - a.total_score);
  let currentRank = 0;
  let prevScore: number | null = null;
  const rows: ComputedCompetitionScoreRow[] = sorted.map((item) => {
    let rank: number | null = null;
    if (item.total_score > 0) {
      if (prevScore === null || item.total_score !== prevScore) {
        currentRank += 1;
        prevScore = item.total_score;
      }
      if (currentRank <= 3) {
        rank = currentRank;
      }
    }
    const rankPoints =
      rank === 1
        ? (isGroup ? g1 : r1)
        : rank === 2
          ? (isGroup ? g2 : r2)
          : rank === 3
            ? (isGroup ? g3 : r3)
            : 0;

    return {
      registration_id: item.registration_id,
      total_score: item.total_score,
      rank,
      grade: item.grade,
      rank_points: rankPoints,
      grade_points: item.gradePts,
      points_awarded: rankPoints + item.gradePts,
    };
  });

  return { schedule, configVersion, rows };
}

/**
 * Publishes results for a schedule and closes its active judge access codes.
 * Supports both modern `p_entries` + `p_mode` ('judges' | 'manual') AND legacy `p_results`.
 */
export async function handlePublishResultsClosingJudgeCodes(
  db: D1DatabaseConnection,
  authUser: AuthUser | null,
  params: Record<string, unknown>,
  now: string,
): Promise<Record<string, unknown>> {
  const actor = assertAdmin(authUser, 'publish competition results');
  const scheduleId = asStr(params.p_schedule_id);
  const legacyResults = asArr<Record<string, unknown>>(params.p_results);

  if (!scheduleId && legacyResults.length === 0) {
    throw new RpcHttpError(400, 'INVALID_INPUT', 'Schedule ID is required to publish results.');
  }

  let schedule: { id: string; tenant_id: string; festival_id: string; item_id: string; participation_type: string } | null =
    null;
  let rowsToPersist: {
    tenant_id: string;
    festival_id: string;
    item_id: string;
    registration_id: string;
    schedule_id: string | null;
    total_score: number;
    rank: number | null;
    grade: string | null;
    points_awarded: number;
    points_config_version: number;
    points_calculation: Record<string, unknown>;
  }[] = [];

  if (legacyResults.length > 0) {
    if (scheduleId) {
      schedule = await db
        .prepare(
          `SELECT s.id, s.tenant_id, s.festival_id, s.item_id,
                  COALESCE(i.participation_type, 'individual') AS participation_type
           FROM schedules s JOIN items i ON i.id = s.item_id WHERE s.id = ? LIMIT 1`,
        )
        .bind(scheduleId)
        .first();
      if (schedule) assertTenantScope(actor, schedule.tenant_id, 'publish results');
    }
    for (const r of legacyResults) {
      const regId = asStr(r.registration_id);
      const itemId = asStr(r.item_id) || schedule?.item_id || null;
      const festId = asStr(r.festival_id) || schedule?.festival_id || null;
      const tenId = asStr(r.tenant_id) || schedule?.tenant_id || actor.tenant_id || null;
      if (!regId || !itemId || !festId || !tenId) {
        throw new RpcHttpError(
          400,
          'INVALID_INPUT',
          'Each published result row requires tenant_id, festival_id, item_id, and registration_id.',
        );
      }
      assertTenantScope(actor, tenId, 'publish results');
      rowsToPersist.push({
        tenant_id: tenId,
        festival_id: festId,
        item_id: itemId,
        registration_id: regId,
        schedule_id: scheduleId || asStr(r.schedule_id),
        total_score: asNum(r.total_score, 0),
        rank: r.rank !== null && r.rank !== undefined ? Number(r.rank) : null,
        grade: asStr(r.grade),
        points_awarded: asNum(r.points_awarded, 0),
        points_config_version: 1,
        points_calculation: { source: 'legacy_publish' },
      });
    }
  } else {
    const computed = await computeCompetitionScoresFromSchedule(db, params);
    schedule = computed.schedule;
    if (!schedule) {
      throw new RpcHttpError(404, 'NOT_FOUND', 'Schedule was not found.');
    }
    assertTenantScope(actor, schedule.tenant_id, 'publish results');

    const validRegIds = await fetchValidRegistrationIdsForItem(db, schedule.festival_id, schedule.item_id);
    for (const row of computed.rows) {
      if (!validRegIds.has(row.registration_id)) {
        throw new RpcHttpError(
          400,
          'INVALID_REGISTRATION',
          `Registration ${row.registration_id} does not belong to this schedule.`,
        );
      }
      rowsToPersist.push({
        tenant_id: schedule.tenant_id,
        festival_id: schedule.festival_id,
        item_id: schedule.item_id,
        registration_id: row.registration_id,
        schedule_id: schedule.id,
        total_score: row.total_score,
        rank: row.rank,
        grade: row.grade,
        points_awarded: row.points_awarded,
        points_config_version: computed.configVersion,
        points_calculation: {
          mode: String(params.p_mode ?? 'judges'),
          rank_points: row.rank_points,
          grade_points: row.grade_points,
          request_id: asStr(params.p_request_id),
        },
      });
    }
  }

  const targetStage = String(params.p_target_stage ?? 'public').trim().toLowerCase() === 'tally' ? 'tally' : 'public';
  const makePublic = targetStage === 'public';
  const publishedFlag = makePublic ? 1 : 0;
  const publicVisibleFlag = makePublic ? 1 : 0;
  const resultStatusValue = makePublic ? 'published' : 'draft';
  const publishedAtValue = makePublic ? now : null;
  const publishedByValue = makePublic ? actor.id : null;

  for (const row of rowsToPersist) {
    const existing = await db
      .prepare(
        `SELECT id FROM results
         WHERE festival_id = ? AND item_id = ? AND registration_id = ?
         ORDER BY updated_at DESC LIMIT 1`,
      )
      .bind(row.festival_id, row.item_id, row.registration_id)
      .first<{ id: string }>();

    const auditEntry = JSON.stringify([
      {
        action: makePublic ? 'published' : 'sent_to_tally',
        by: actor.id,
        at: now,
        mode: String(params.p_mode ?? 'judges'),
      },
    ]);

    if (existing?.id) {
      await db
        .prepare(
          `UPDATE results
           SET schedule_id = COALESCE(?, schedule_id),
               total_score = ?,
               rank = ?,
               grade = ?,
               points_awarded = ?,
               published = ?,
               published_at = ?,
               published_by = ?,
               result_status = ?,
               public_visible = ?,
               points_config_version = ?,
               points_calculation = ?,
               updated_at = ?
           WHERE id = ?`,
        )
        .bind(
          row.schedule_id,
          row.total_score,
          row.rank,
          row.grade,
          row.points_awarded,
          publishedFlag,
          publishedAtValue,
          publishedByValue,
          resultStatusValue,
          publicVisibleFlag,
          row.points_config_version,
          JSON.stringify(row.points_calculation),
          now,
          existing.id,
        )
        .run();
    } else {
      await db
        .prepare(
          `INSERT INTO results (
             id, tenant_id, festival_id, item_id, registration_id, schedule_id,
             total_score, rank, grade, points_awarded,
             published, published_at, published_by, result_status, public_visible,
             points_config_version, points_calculation, audit_log, created_at, updated_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          generateUuid(),
          row.tenant_id,
          row.festival_id,
          row.item_id,
          row.registration_id,
          row.schedule_id,
          row.total_score,
          row.rank,
          row.grade,
          row.points_awarded,
          publishedFlag,
          publishedAtValue,
          publishedByValue,
          resultStatusValue,
          publicVisibleFlag,
          row.points_config_version,
          JSON.stringify(row.points_calculation),
          auditEntry,
          now,
          now,
        )
        .run();
    }
  }

  if (scheduleId) {
    await db
      .prepare(`UPDATE judge_tokens SET is_revoked = 1, status = 'closed', revoked_at = ? WHERE schedule_id = ?`)
      .bind(now, scheduleId)
      .run();
    await db
      .prepare(`UPDATE schedules SET status = 'completed', updated_at = ? WHERE id = ?`)
      .bind(now, scheduleId)
      .run();
  }

  // Always sync confirmed judge results into Result Tally & Publish
  const syncedItems = new Set<string>();
  const touchedFestivals = new Set<string>();
  for (const row of rowsToPersist) {
    const itemKey = `${row.tenant_id}|${row.festival_id}|${row.item_id}`;
    if (!syncedItems.has(itemKey)) {
      syncedItems.add(itemKey);
      await syncSingleItemResultsToTally(
        db,
        row.tenant_id,
        row.festival_id,
        row.item_id,
        actor.id,
        now,
        makePublic ? 'published' : 'waiting_list',
      );
    }
    touchedFestivals.add(`${row.tenant_id}|${row.festival_id}`);
  }

  // Notify public portal caches whenever results go live
  if (makePublic) {
    for (const pair of touchedFestivals) {
      const [tid, fid] = pair.split('|');
      await bumpPublicSnapshotRevision(db, tid, fid, now);
    }
  }

  return {
    ok: true,
    schedule_id: scheduleId,
    target_stage: targetStage,
    published_count: rowsToPersist.length,
  };
}
