CREATE INDEX IF NOT EXISTS idx_psr_tenant_festival_rev
  ON public_snapshot_revisions(tenant_id, festival_id, revision DESC);
