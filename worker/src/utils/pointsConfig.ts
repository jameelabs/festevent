import type { D1DatabaseConnection } from '../types';
import { ensureTableSchema } from './schemaSync';

function finiteOrNull(value: unknown): number | null {
  if (value === null || value === undefined || String(value).trim() === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function parseObject(raw: unknown): Record<string, unknown> {
  if (!raw) return {};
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
  return typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
}

function parseArray(raw: unknown): unknown[] {
  if (Array.isArray(raw)) return raw;
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

function extractDefaultBracketPoints(bracketsRaw: unknown): [number | null, number | null, number | null, number | null] {
  const list = parseArray(bracketsRaw);
  if (list.length === 0) return [null, null, null, null];
  const enabled = list
    .filter((b): b is Record<string, unknown> => Boolean(b && typeof b === 'object' && (b as any).enabled !== false))
    .sort((a, b) => (finiteOrNull(a.min) ?? 0) - (finiteOrNull(b.min) ?? 0));
  const target = enabled[0] ?? (list[0] as Record<string, unknown> | undefined);
  const pts = parseArray(target?.points);
  return [
    finiteOrNull(pts[0]),
    finiteOrNull(pts[1]),
    finiteOrNull(pts[2]),
    finiteOrNull(pts[3]),
  ];
}

export interface ExtractedPointsConfigColumns {
  individual_first: number;
  individual_second: number;
  individual_third: number;
  group_first: number;
  group_second: number;
  group_third: number;
  grade_a_plus: number;
  grade_a: number;
  grade_b: number;
  grade_c: number;
  thresholds: Record<string, number>;
  config_json: Record<string, unknown>;
}

/**
 * Maps a FlexiblePointsConfig serialized payload into both legacy numeric SQL
 * columns (for Worker-side scoring/judging) and the canonical config_json blob.
 */
export function extractPointsConfigColumns(cfgRaw: unknown): ExtractedPointsConfigColumns {
  const cfg = parseObject(cfgRaw);
  const bracketPts = extractDefaultBracketPoints(cfg.point_brackets);

  const ind1 = finiteOrNull(cfg.rank_1_points) ?? finiteOrNull(cfg.individual_first) ?? 5;
  const ind2 = finiteOrNull(cfg.rank_2_points) ?? finiteOrNull(cfg.individual_second) ?? 3;
  const ind3 = finiteOrNull(cfg.rank_3_points) ?? finiteOrNull(cfg.individual_third) ?? 1;

  const grp1 = finiteOrNull(cfg.group_first) ?? ind1;
  const grp2 = finiteOrNull(cfg.group_second) ?? ind2;
  const grp3 = finiteOrNull(cfg.group_third) ?? ind3;

  const gAPlus = bracketPts[0] ?? finiteOrNull(cfg.grade_a_plus) ?? 5;
  const gA = bracketPts[1] ?? finiteOrNull(cfg.grade_a) ?? 3;
  const gB = bracketPts[2] ?? finiteOrNull(cfg.grade_b) ?? 1;
  const gC = bracketPts[3] ?? finiteOrNull(cfg.grade_c) ?? 0;

  const gt = parseObject(cfg.grade_thresholds);
  const legacyT = parseObject(cfg.thresholds);
  const tAPlus = finiteOrNull(gt.a_plus) ?? finiteOrNull(legacyT.a_plus) ?? finiteOrNull(legacyT['A+']) ?? 80;
  const tA = finiteOrNull(gt.a) ?? finiteOrNull(legacyT.a) ?? finiteOrNull(legacyT.A) ?? 70;
  const tB = finiteOrNull(gt.b) ?? finiteOrNull(legacyT.b) ?? finiteOrNull(legacyT.B) ?? 60;
  const tC = finiteOrNull(gt.c) ?? finiteOrNull(legacyT.c) ?? finiteOrNull(legacyT.C) ?? 50;

  // Persist a clean config_json object without transient transport fields.
  const cleanConfig: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(cfg)) {
    if (k === 'expected_version' || k === 'change_reason' || k === 'tenant_id' || k === 'festival_id' || k === 'config_json') {
      continue;
    }
    cleanConfig[k] = v;
  }

  return {
    individual_first: ind1,
    individual_second: ind2,
    individual_third: ind3,
    group_first: grp1,
    group_second: grp2,
    group_third: grp3,
    grade_a_plus: gAPlus,
    grade_a: gA,
    grade_b: gB,
    grade_c: gC,
    thresholds: {
      a_plus: tAPlus,
      a: tA,
      b: tB,
      c: tC,
      'A+': tAPlus,
      A: tA,
      B: tB,
      C: tC,
    },
    config_json: cleanConfig,
  };
}

/**
 * Flattens a hydrated points_config DB row so both top-level flexible keys
 * (rank_1_points, grade_thresholds, point_brackets, grade_boost_sections,
 * rank_boost_sections, grace_fields, etc.) and DB metadata columns
 * (id, tenant_id, festival_id, config_version, change_reason, updated_at)
 * are always available directly on the returned object.
 */
export function hydratePointsConfigRow(hydratedRow: Record<string, unknown>): Record<string, unknown> {
  const nested = parseObject(hydratedRow.config_json);
  const out: Record<string, unknown> = {
    ...nested,
    ...hydratedRow,
    config_json: nested,
  };
  return out;
}

export async function ensurePointsConfigTables(db: D1DatabaseConnection): Promise<void> {
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS points_config (
        id TEXT PRIMARY KEY,
        tenant_id TEXT NOT NULL,
        festival_id TEXT NOT NULL,
        config_version INTEGER NOT NULL DEFAULT 1,
        individual_first REAL DEFAULT 5,
        individual_second REAL DEFAULT 3,
        individual_third REAL DEFAULT 1,
        group_first REAL DEFAULT 10,
        group_second REAL DEFAULT 6,
        group_third REAL DEFAULT 3,
        grade_a_plus REAL DEFAULT 5,
        grade_a REAL DEFAULT 3,
        grade_b REAL DEFAULT 1,
        grade_c REAL DEFAULT 0,
        thresholds TEXT DEFAULT '{"A+":80,"A":70,"B":60,"C":50}',
        config_json TEXT DEFAULT '{}',
        change_reason TEXT,
        created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
      )`,
    )
    .run();

  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS points_config_versions (
        id TEXT PRIMARY KEY,
        tenant_id TEXT NOT NULL,
        festival_id TEXT NOT NULL,
        config_version INTEGER NOT NULL,
        config_snapshot TEXT DEFAULT '{}',
        change_reason TEXT,
        created_by TEXT,
        created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
      )`,
    )
    .run();

  await ensureTableSchema(db, 'points_config');
  await ensureTableSchema(db, 'points_config_versions');
}
