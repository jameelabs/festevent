import type { AuthUser, D1DatabaseConnection } from '../types';

export const ORGANISATIONS_NULLABLE_TENANT_MIGRATION_STATEMENTS: readonly string[] = [
  'PRAGMA defer_foreign_keys = ON',
  'DROP VIEW IF EXISTS vw_public_leaderboard',
  'DROP VIEW IF EXISTS vw_public_results',
  'DROP VIEW IF EXISTS vw_public_participants',
  `CREATE TABLE IF NOT EXISTS organisations_new (
    id TEXT PRIMARY KEY,
    tenant_id TEXT REFERENCES tenants(id) ON DELETE SET NULL,
    name TEXT NOT NULL,
    org_type TEXT NOT NULL DEFAULT 'unit',
    parent_id TEXT,
    code TEXT,
    admin_email TEXT,
    admin_password_temp TEXT,
    admin_internal_email TEXT,
    logo_url TEXT,
    archived_at TEXT,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  )`,
  'DELETE FROM organisations_new',
  `INSERT INTO organisations_new (
    id, tenant_id, name, org_type, parent_id, code, admin_email,
    admin_password_temp, admin_internal_email, logo_url, archived_at, created_at, updated_at
  )
  SELECT
    id, tenant_id, name, org_type, parent_id, code, admin_email,
    admin_password_temp, admin_internal_email, logo_url, archived_at, created_at, updated_at
  FROM organisations`,
  'DROP TABLE organisations',
  'ALTER TABLE organisations_new RENAME TO organisations',
  'CREATE INDEX IF NOT EXISTS idx_organisations_tenant ON organisations(tenant_id)',
  'CREATE INDEX IF NOT EXISTS idx_organisations_parent ON organisations(parent_id)',
  `CREATE VIEW IF NOT EXISTS vw_public_results AS
  SELECT
    r.id AS result_id,
    r.id,
    r.tenant_id,
    r.festival_id,
    r.registration_id,
    r.item_id,
    r.schedule_id,
    COALESCE(i.item_name_en, i.item_name_ml) AS item_name,
    i.item_name_ml,
    i.item_code,
    CASE WHEN i.participation_type = 'group' OR reg.is_group_registration = 1 THEN 1 ELSE 0 END AS is_group,
    i.category_codes AS item_category_codes,
    COALESCE(reg.organisation_id, p.organisation_id) AS organisation_id,
    COALESCE(o.name, p.org_name, 'Independent') AS organisation_name,
    o.org_type AS organisation_type,
    p.id AS participant_id,
    COALESCE(p.name, o.name, 'Team Entry') AS participant_name,
    p.profile_slug AS participant_profile_slug,
    COALESCE(p.chest_number, reg.entry_chest_number, '') AS chest_number,
    p.category_code AS participant_category_code,
    r.rank,
    r.grade,
    r.points_awarded,
    r.total_score,
    r.published,
    r.public_visible,
    r.published_at,
    r.public_result_no,
    fc.level AS festival_level
  FROM results r
  JOIN registrations reg ON reg.id = r.registration_id
  JOIN items i ON i.id = r.item_id
  LEFT JOIN participants p ON p.id = COALESCE(reg.participant_id, reg.group_leader_participant_id)
  LEFT JOIN organisations o ON o.id = COALESCE(reg.organisation_id, p.organisation_id)
  LEFT JOIN festival_calendar fc ON fc.id = r.festival_id
  WHERE r.published = 1 AND r.public_visible = 1`,
  `CREATE VIEW IF NOT EXISTS vw_public_leaderboard AS
  SELECT
    v.tenant_id,
    v.festival_id,
    v.organisation_id,
    v.organisation_name,
    v.organisation_type,
    o.parent_id,
    SUM(COALESCE(v.points_awarded, 0)) AS total_points,
    SUM(CASE WHEN v.rank = 1 THEN 1 ELSE 0 END) AS first_place_count,
    SUM(CASE WHEN v.rank = 2 THEN 1 ELSE 0 END) AS second_place_count,
    SUM(CASE WHEN v.rank = 3 THEN 1 ELSE 0 END) AS third_place_count,
    SUM(CASE WHEN UPPER(COALESCE(v.grade, '')) = 'A+' THEN 1 ELSE 0 END) AS grade_a_plus_count,
    SUM(CASE WHEN UPPER(COALESCE(v.grade, '')) = 'A' THEN 1 ELSE 0 END) AS grade_a_count,
    SUM(CASE WHEN UPPER(COALESCE(v.grade, '')) = 'B' THEN 1 ELSE 0 END) AS grade_b_count,
    SUM(CASE WHEN UPPER(COALESCE(v.grade, '')) = 'C' THEN 1 ELSE 0 END) AS grade_c_count,
    COUNT(*) AS result_count,
    MAX(v.published_at) AS latest_published_at,
    0 AS grace_marks_awarded
  FROM vw_public_results v
  LEFT JOIN organisations o ON o.id = v.organisation_id
  GROUP BY v.tenant_id, v.festival_id, v.organisation_id, v.organisation_name, v.organisation_type, o.parent_id`,
  `CREATE VIEW IF NOT EXISTS vw_public_participants AS
  SELECT
    p.id,
    p.tenant_id,
    p.festival_id,
    p.organisation_id,
    o.name AS organisation_name,
    p.name,
    p.category_code,
    p.chest_number,
    p.profile_slug,
    p.photo_url,
    p.status
  FROM participants p
  LEFT JOIN organisations o ON o.id = p.organisation_id
  WHERE p.public_profile_enabled = 1 AND p.is_terminated = 0`,
];

export function isOrganisationsTenantNotNullError(err: unknown): boolean {
  const message = err instanceof Error ? err.message : String(err ?? '');
  return /NOT NULL constraint failed:\s*organisations\.tenant_id/i.test(message);
}

export function resolveOrganisationInsertTenantId(params: {
  row: Record<string, unknown>;
  authUser: Pick<AuthUser, 'tenant_id' | 'is_superadmin'> | null | undefined;
  parentTenantId?: string | null;
}): string | null {
  const explicit = typeof params.row.tenant_id === 'string' ? params.row.tenant_id.trim() : '';
  if (explicit) return explicit;

  // Global hierarchy entries created by a super admin stay unlinked (tenant_id = null)
  // so they appear with the "Onboard" action in Tenant Accounts.
  if (params.authUser?.is_superadmin) {
    return null;
  }

  const inheritedParent = typeof params.parentTenantId === 'string' ? params.parentTenantId.trim() : '';
  if (inheritedParent) return inheritedParent;

  const userTenant = typeof params.authUser?.tenant_id === 'string' ? params.authUser.tenant_id.trim() : '';
  return userTenant || null;
}

export async function ensureOrganisationsTenantIdNullable(db: D1DatabaseConnection): Promise<boolean> {
  const tableInfo = await db
    .prepare(`PRAGMA table_info('organisations')`)
    .all<{ name: string; notnull: number }>();

  const tenantCol = (tableInfo.results ?? []).find((col) => col.name === 'tenant_id');
  if (!tenantCol || Number(tenantCol.notnull) === 0) {
    return false;
  }

  await db.batch(ORGANISATIONS_NULLABLE_TENANT_MIGRATION_STATEMENTS.map((sql) => db.prepare(sql)));
  return true;
}

const TEMP_PASSWORD_UPPER = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const TEMP_PASSWORD_LOWER = 'abcdefghijkmnopqrstuvwxyz';
const TEMP_PASSWORD_DIGITS = '23456789';
const TEMP_PASSWORD_SYMBOLS = '@#$%&*!';
const TEMP_PASSWORD_ALL = `${TEMP_PASSWORD_UPPER}${TEMP_PASSWORD_LOWER}${TEMP_PASSWORD_DIGITS}${TEMP_PASSWORD_SYMBOLS}`;

function randomChar(alphabet: string): string {
  const bytes = new Uint8Array(1);
  crypto.getRandomValues(bytes);
  return alphabet[bytes[0] % alphabet.length];
}

export function generateTemporaryPassword(length = 14): string {
  const targetLength = Math.max(12, length);
  const chars = [
    randomChar(TEMP_PASSWORD_UPPER),
    randomChar(TEMP_PASSWORD_LOWER),
    randomChar(TEMP_PASSWORD_DIGITS),
    randomChar(TEMP_PASSWORD_SYMBOLS),
  ];
  while (chars.length < targetLength) {
    chars.push(randomChar(TEMP_PASSWORD_ALL));
  }
  const shuffleBytes = new Uint8Array(chars.length);
  crypto.getRandomValues(shuffleBytes);
  for (let i = chars.length - 1; i > 0; i--) {
    const j = shuffleBytes[i] % (i + 1);
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }
  return chars.join('');
}

export function slugifyTenantSubdomain(name: string, uniqueSuffix: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40) || 'festival';
  const cleanSuffix = uniqueSuffix.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 6);
  return cleanSuffix ? `${base}-${cleanSuffix}` : base;
}

export async function getVisibleOrganisations(
  db: D1DatabaseConnection,
  tenantId: string | null | undefined,
): Promise<Record<string, unknown>[]> {
  const cleanTenantId = typeof tenantId === 'string' ? tenantId.trim() : '';
  if (!cleanTenantId) {
    const allRes = await db
      .prepare(
        `SELECT * FROM organisations
         WHERE archived_at IS NULL
         ORDER BY CASE WHEN parent_id IS NULL THEN 0 ELSE 1 END, LOWER(name) ASC, name ASC`,
      )
      .all<Record<string, unknown>>();
    return allRes.results ?? [];
  }

  const res = await db
    .prepare(
      `WITH RECURSIVE org_tree AS (
         SELECT o.*
         FROM organisations o
         WHERE o.tenant_id = ?
            OR o.id = (SELECT organisation_id FROM tenants WHERE id = ? LIMIT 1)
            OR o.id IN (SELECT DISTINCT ft.organisation_id FROM festival_teams ft WHERE ft.parent_tenant_id = ?)
            OR o.id IN (SELECT DISTINCT p.organisation_id FROM participants p WHERE p.tenant_id = ? AND p.organisation_id IS NOT NULL)
         UNION
         SELECT child.*
         FROM organisations child
         INNER JOIN org_tree parent ON child.parent_id = parent.id
       )
       SELECT DISTINCT *
       FROM org_tree
       WHERE archived_at IS NULL
       ORDER BY CASE WHEN parent_id IS NULL THEN 0 ELSE 1 END, LOWER(name) ASC, name ASC`,
    )
    .bind(cleanTenantId, cleanTenantId, cleanTenantId, cleanTenantId)
    .all<Record<string, unknown>>();

  return res.results ?? [];
}

export async function getVisibleOrganisationIds(
  db: D1DatabaseConnection,
  tenantId: string | null | undefined,
): Promise<string[]> {
  const rows = await getVisibleOrganisations(db, tenantId);
  return Array.from(
    new Set(
      rows
        .map((r) => (typeof r.id === 'string' ? r.id.trim() : ''))
        .filter((id) => id.length > 0),
    ),
  );
}

export function buildParticipantScopeSql(
  tenantId: string,
  visibleOrgIds: string[],
  alias = 'p',
): { clause: string; bindings: unknown[] } {
  const bindings: unknown[] = [tenantId];
  const parts: string[] = [`${alias}.tenant_id = ?`];

  if (visibleOrgIds.length > 0) {
    parts.push(`${alias}.organisation_id IN (${visibleOrgIds.map(() => '?').join(', ')})`);
    bindings.push(...visibleOrgIds);
  }

  parts.push(
    `EXISTS (SELECT 1 FROM festival_calendar fc WHERE fc.id = ${alias}.festival_id AND fc.tenant_id = ?)`,
  );
  bindings.push(tenantId);

  return {
    clause: `(${parts.join(' OR ')})`,
    bindings,
  };
}

export function extractChestNumberDigits(value: unknown): number {
  const str = String(value ?? '').trim();
  if (!str) return 0;
  const match = str.match(/(\d+)\s*$/);
  if (match) {
    const parsed = Number(match[1]);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  const anyDigits = str.replace(/\D+/g, '');
  if (!anyDigits) return 0;
  const parsed = Number(anyDigits);
  return Number.isFinite(parsed) ? parsed : 0;
}

export async function getNextFestivalChestNumber(
  db: D1DatabaseConnection,
  festivalId: string,
): Promise<string> {
  const res = await db
    .prepare(`SELECT chest_number FROM participants WHERE festival_id = ? AND chest_number IS NOT NULL`)
    .bind(festivalId)
    .all<{ chest_number: string | null }>();
  let maxNum = 100;
  for (const row of res.results ?? []) {
    const val = extractChestNumberDigits(row.chest_number);
    if (val > maxNum) maxNum = val;
  }
  return String(maxNum + 1);
}

