import type { D1DatabaseConnection } from '../types';

export const TENANT_SCOPED_DELETE_TABLES: readonly string[] = [
  'schedule_topic_draws',
  'schedule_topics',
  'attendance',
  'mark_entries',
  'judge_activity_logs',
  'judge_tokens',
  'schedule_judge_assignments',
  'results',
  'team_substitution_requests',
  'registrations',
  'schedules',
  'venues',
  'items',
  'participants',
  'judges',
  'scoring_criteria',
  'scoring_rules',
  'points_config_versions',
  'points_config',
  'grace_submissions',
  'grace_workspaces',
  'festival_leaderboard_settings',
  'poster_approval_requests',
  'generated_posters',
  'generated_assets',
  'poster_templates',
  'public_snapshot_revisions',
  'notifications',
  'notification_logs',
  'user_notification_tokens',
  'admin_web_push_subscriptions',
  'system_api_keys',
  'tenant_ai_request_limits',
  'system_events',
  'export_jobs',
  'import_sessions',
  'participant_unit_audit_logs',
  'participant_unit_batches',
  'smart_announcer_queue',
  'smart_announcer_batches',
  'smart_announcer_sessions',
  'smart_announcer_credentials',
  'file_metadata',
  'festival_categories',
  'festival_calendar',
  'tenant_feature_settings',
];

export function doesTenantConfirmNameMatch(expectedName: string, typedConfirmation: string): boolean {
  const expected = String(expectedName || '').trim().toLowerCase();
  const typed = String(typedConfirmation || '').trim().toLowerCase();
  return expected.length > 0 && expected === typed;
}

export function buildPermanentDeleteTenantStatements(
  db: D1DatabaseConnection,
  params: {
    tenantId: string;
    tenantName: string;
    actorUserId: string;
    auditLogId: string;
    now: string;
  },
): D1PreparedStatement[] {
  const { tenantId, tenantName, actorUserId, auditLogId, now } = params;
  const statements: D1PreparedStatement[] = [
    // Nested join tables that reference registrations / festival_teams / festival_calendar
    db
      .prepare(`DELETE FROM group_members WHERE registration_id IN (SELECT id FROM registrations WHERE tenant_id = ?)`)
      .bind(tenantId),
    db
      .prepare(`DELETE FROM team_leader_program_completions WHERE festival_id IN (SELECT id FROM festival_calendar WHERE tenant_id = ?)`)
      .bind(tenantId),
    db
      .prepare(`DELETE FROM team_leader_assignments WHERE festival_team_id IN (SELECT id FROM festival_teams WHERE parent_tenant_id = ?)`)
      .bind(tenantId),
    db.prepare(`DELETE FROM festival_teams WHERE parent_tenant_id = ?`).bind(tenantId),
  ];

  for (const table of TENANT_SCOPED_DELETE_TABLES) {
    statements.push(db.prepare(`DELETE FROM "${table}" WHERE tenant_id = ?`).bind(tenantId));
  }

  // Delete tenant organisations
  statements.push(db.prepare(`DELETE FROM organisations WHERE tenant_id = ?`).bind(tenantId));

  // Preserve any superadmin profile by detaching tenant_id rather than deleting the superadmin
  statements.push(
    db
      .prepare(`UPDATE profiles SET tenant_id = NULL, organisation_id = NULL, updated_at = ? WHERE tenant_id = ? AND is_superadmin = 1`)
      .bind(now, tenantId),
  );

  // Revoke sessions & delete non-superadmin users belonging exclusively to this tenant
  statements.push(
    db
      .prepare(`DELETE FROM sessions WHERE user_id IN (SELECT id FROM profiles WHERE tenant_id = ? AND is_superadmin = 0)`)
      .bind(tenantId),
  );
  statements.push(
    db
      .prepare(`DELETE FROM users WHERE id IN (SELECT id FROM profiles WHERE tenant_id = ? AND is_superadmin = 0)`)
      .bind(tenantId),
  );
  statements.push(
    db.prepare(`DELETE FROM profiles WHERE tenant_id = ? AND is_superadmin = 0`).bind(tenantId),
  );

  // Delete the tenant record itself
  statements.push(db.prepare(`DELETE FROM tenants WHERE id = ?`).bind(tenantId));

  // Record audit trail entry
  statements.push(
    db
      .prepare(
        `INSERT INTO tenant_audit_logs (id, tenant_id, actor_user_id, action, details, created_at)
         VALUES (?, ?, ?, 'delete_tenant_permanently', ?, ?)`,
      )
      .bind(
        auditLogId,
        tenantId,
        actorUserId,
        JSON.stringify({ deleted_tenant_name: tenantName }),
        now,
      ),
  );

  return statements;
}
