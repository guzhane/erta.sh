import assert from "node:assert/strict";
import { test } from "node:test";
import { insertTelemetryEvents, pruneOldEvents, type TelemetryEventRow } from "./telemetry-db.ts";
import type { D1DatabaseBinding, D1PreparedStatementBinding } from "./types.ts";

interface RecordedQuery {
  sql: string;
  bindings: unknown[];
}

/**
 * Fake D1 binding. `run()` records a query directly. `batch()` (only when `withBatch`) records every
 * bound statement it receives in `batchCalls` and never calls `run()`.
 */
function createFakeDb(options: { withBatch?: boolean } = {}): {
  db: D1DatabaseBinding;
  runs: RecordedQuery[];
  batchCalls: RecordedQuery[][];
} {
  const runs: RecordedQuery[] = [];
  const batchCalls: RecordedQuery[][] = [];

  const db: D1DatabaseBinding & { batch?: (stmts: D1PreparedStatementBinding[]) => Promise<unknown[]> } = {
    prepare(sql: string): D1PreparedStatementBinding {
      const record: RecordedQuery = { sql, bindings: [] };
      const stmt: D1PreparedStatementBinding = {
        bind(...values: unknown[]) {
          record.bindings = values;
          return stmt;
        },
        async first<T = Record<string, unknown>>() {
          return null as T | null;
        },
        async run() {
          runs.push(record);
          return { success: true };
        },
      };
      // Expose the recorded query so batch() can read it back from the statement object.
      Object.defineProperty(stmt, "__record", { value: record });
      return stmt;
    },
  };

  if (options.withBatch) {
    db.batch = async (stmts: D1PreparedStatementBinding[]) => {
      const records = stmts.map((s) => (s as unknown as { __record: RecordedQuery }).__record);
      batchCalls.push(records);
      return records.map(() => ({ success: true }));
    };
  }

  return { db, runs, batchCalls };
}

const INSERT_SQL = "INSERT INTO events (received_at, visit_id, event_type, target, meta, offset_ms) VALUES (?, ?, ?, ?, ?, ?)";

const ROWS: TelemetryEventRow[] = [
  {
    receivedAt: "2026-12-01T19:00:00.000Z",
    visitId: "v-abc123",
    eventType: "level_start",
    target: "roke-knoll",
    meta: '{"checkpoint":0}',
    offsetMs: 0,
  },
  {
    receivedAt: "2026-12-01T19:00:05.000Z",
    visitId: "v-abc123",
    eventType: "jump",
    target: null,
    meta: null,
    offsetMs: 5120,
  },
];

test("insertTelemetryEvents with empty rows makes no DB calls", async () => {
  const plain = createFakeDb();
  await insertTelemetryEvents(plain.db, []);
  assert.equal(plain.runs.length, 0);

  const batched = createFakeDb({ withBatch: true });
  await insertTelemetryEvents(batched.db, []);
  assert.equal(batched.runs.length, 0);
  assert.equal(batched.batchCalls.length, 0);
});

test("insertTelemetryEvents runs one INSERT per row in order when batch() is absent", async () => {
  const { db, runs, batchCalls } = createFakeDb();

  await insertTelemetryEvents(db, ROWS);

  assert.equal(batchCalls.length, 0);
  assert.deepEqual(runs, [
    {
      sql: INSERT_SQL,
      bindings: ["2026-12-01T19:00:00.000Z", "v-abc123", "level_start", "roke-knoll", '{"checkpoint":0}', 0],
    },
    {
      sql: INSERT_SQL,
      bindings: ["2026-12-01T19:00:05.000Z", "v-abc123", "jump", null, null, 5120],
    },
  ]);
});

test("insertTelemetryEvents sends all rows in a single batch() call when the binding supports it", async () => {
  const { db, runs, batchCalls } = createFakeDb({ withBatch: true });

  await insertTelemetryEvents(db, ROWS);

  assert.equal(runs.length, 0, "batch() path must not call run() per row");
  assert.equal(batchCalls.length, 1);
  assert.deepEqual(batchCalls[0], [
    {
      sql: INSERT_SQL,
      bindings: ["2026-12-01T19:00:00.000Z", "v-abc123", "level_start", "roke-knoll", '{"checkpoint":0}', 0],
    },
    {
      sql: INSERT_SQL,
      bindings: ["2026-12-01T19:00:05.000Z", "v-abc123", "jump", null, null, 5120],
    },
  ]);
});

test("pruneOldEvents deletes rows older than the exact 90-day UTC cutoff", async () => {
  const { db, runs } = createFakeDb();
  const now = new Date("2026-12-01T03:00:00.000Z");

  await pruneOldEvents(db, now);

  assert.deepEqual(runs, [
    {
      sql: "DELETE FROM events WHERE received_at < ?",
      bindings: ["2026-09-02T03:00:00.000Z"],
    },
  ]);
});
