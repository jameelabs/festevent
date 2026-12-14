CREATE TABLE IF NOT EXISTS tenant_ai_request_limits (
  tenant_id TEXT NOT NULL,
  client_hash TEXT NOT NULL,
  window_start INTEGER NOT NULL,
  request_count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (tenant_id, client_hash, window_start)
);

CREATE INDEX IF NOT EXISTS idx_tenant_ai_request_limits_window
  ON tenant_ai_request_limits(window_start);
