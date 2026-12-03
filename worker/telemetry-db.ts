// Pure Cloudflare D1 helpers for anonymous gameplay telemetry inserts and 90-day retention pruning.

import { retentionCutoffIso } from "./db.ts";
import type { D1DatabaseBinding, D1PreparedStatementBinding } from "./types.ts";

const INSERT_EVENT_SQL =
  "INSERT INTO events (received_at, visit_id, event_type, target, meta, offset_ms) VALUES (?, ?, ?, ?, ?, ?)";
const PRUNE_OLD_EVENTS_SQL = "DELETE FROM events WHERE received_at < ?";

/** Anonymous row written to D1 `events` table (no visitor IP, user-agent, or cookie). */
export interface TelemetryEventRow {
  receivedAt: string;
  visitId: string;
  eventType: string;
  target: string | null;
  meta: string | null;
  offsetMs: number | null;
}

/**
 * Real Cloudflare D1 exposes `batch()` (not part of the minimal `D1DatabaseBinding` type).
 * Detected structurally so minimal test mocks that only implement `prepare()` still work.
 */
interface BatchCapableD1 {
  batch?: (statements: D1PreparedStatementBinding[]) => Promise<unknown>;
}

/**
 * Inserts telemetry rows. Uses one `batch()` round-trip when the binding supports it,
 * otherwise falls back to sequential `run()` calls in row order.
 */
export async function insertTelemetryEvents(db: D1DatabaseBinding, rows: readonly TelemetryEventRow[]): Promise<void> {
  if (rows.length === 0) return;

  const statements = rows.map((row) =>
    db.prepare(INSERT_EVENT_SQL).bind(row.receivedAt, row.visitId, row.eventType, row.target, row.meta, row.offsetMs),
  );

  const batch = (db as BatchCapableD1).batch;
  if (typeof batch === "function") {
    await batch.call(db, statements);
    return;
  }

  for (const statement of statements) {
    await statement.run();
  }
}

/** Deletes telemetry events older than `RETENTION_DAYS` (90 days) relative to `now`. */
export async function pruneOldEvents(db: D1DatabaseBinding, now: Date): Promise<void> {
  await db.prepare(PRUNE_OLD_EVENTS_SQL).bind(retentionCutoffIso(now)).run();
}
