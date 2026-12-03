-- Anonymous gameplay telemetry log (no visitor IP, user-agent, or cookie; 90-day retention pruned by Worker cron).
CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  received_at TEXT NOT NULL,
  visit_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  target TEXT,
  meta TEXT,
  offset_ms INTEGER
);

CREATE INDEX IF NOT EXISTS idx_events_received_at ON events (received_at);
CREATE INDEX IF NOT EXISTS idx_events_type_received_at ON events (event_type, received_at);
CREATE INDEX IF NOT EXISTS idx_events_visit_id ON events (visit_id);
