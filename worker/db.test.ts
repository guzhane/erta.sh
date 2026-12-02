import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  countQuestionsToday,
  DEFAULT_MISO_DAILY_CAP,
  logQuestion,
  parseDailyCap,
  pruneOldQuestions,
  RETENTION_DAYS,
  retentionCutoffIso,
  utcDayStartIso,
} from "./db.ts";
import type { D1DatabaseBinding, D1PreparedStatementBinding } from "./types.ts";

const MIGRATION_FILE = fileURLToPath(new URL("../migrations/0001_miso_questions.sql", import.meta.url));

interface RecordedQuery {
  sql: string;
  bindings: unknown[];
}

function createFakeDb(
  options: {
    firstResult?: Record<string, unknown> | null;
    onFirst?: () => Promise<Record<string, unknown> | null>;
    onRun?: () => Promise<unknown>;
  } = {},
): { db: D1DatabaseBinding; queries: RecordedQuery[] } {
  const queries: RecordedQuery[] = [];
  const db: D1DatabaseBinding = {
    prepare(sql: string): D1PreparedStatementBinding {
      const record: RecordedQuery = { sql, bindings: [] };
      const stmt: D1PreparedStatementBinding = {
        bind(...values: unknown[]) {
          record.bindings = values;
          return stmt;
        },
        async first<T = Record<string, unknown>>() {
          queries.push(record);
          if (options.onFirst) return (await options.onFirst()) as T | null;
          return (options.firstResult !== undefined ? options.firstResult : { count: 0 }) as T | null;
        },
        async run() {
          queries.push(record);
          if (options.onRun) return options.onRun();
          return { success: true };
        },
      };
      return stmt;
    },
  };
  return { db, queries };
}

test("parseDailyCap defaults blank/undefined to 300, parses non-negative integers, and rejects invalid strings", () => {
  assert.equal(DEFAULT_MISO_DAILY_CAP, 300);
  assert.equal(parseDailyCap(undefined), 300);
  assert.equal(parseDailyCap(""), 300);
  assert.equal(parseDailyCap("   \t\n "), 300);
  assert.equal(parseDailyCap("0"), 0);
  assert.equal(parseDailyCap("1"), 1);
  assert.equal(parseDailyCap("300"), 300);
  assert.equal(parseDailyCap(" 42 "), 42);

  for (const invalid of ["-1", "12.5", "abc", "1e3", "+10", "300px", "99999999999999999999"]) {
    assert.equal(parseDailyCap(invalid), null, `expected null for ${invalid}`);
  }
});

test("utcDayStartIso handles UTC midnight rollovers and timezone offsets", () => {
  assert.equal(utcDayStartIso(new Date("2026-12-01T23:59:59.999Z")), "2026-12-01T00:00:00.000Z");
  assert.equal(utcDayStartIso(new Date("2026-12-02T00:00:00.000Z")), "2026-12-02T00:00:00.000Z");
  // 2026-12-02T01:30:00+03:00 is 2026-12-01T22:30:00.000Z in UTC.
  assert.equal(utcDayStartIso(new Date("2026-12-02T01:30:00+03:00")), "2026-12-01T00:00:00.000Z");
  assert.equal(utcDayStartIso(new Date("2024-02-29T18:00:00.000Z")), "2024-02-29T00:00:00.000Z");
});

test("retentionCutoffIso subtracts exactly 90 UTC days across month and year boundaries", () => {
  assert.equal(RETENTION_DAYS, 90);
  assert.equal(retentionCutoffIso(new Date("2026-12-01T03:00:00.000Z")), "2026-09-02T03:00:00.000Z");
  assert.equal(retentionCutoffIso(new Date("2026-03-01T00:00:00.000Z")), "2025-12-01T00:00:00.000Z");
});

test("countQuestionsToday queries UTC day start for ok = 1 rows and rejects invalid D1 counts", async () => {
  const now = new Date("2026-12-01T19:45:00.000Z");
  {
    const { db, queries } = createFakeDb({ firstResult: { count: 42 } });
    const count = await countQuestionsToday(db, now);
    assert.equal(count, 42);
    assert.deepEqual(queries, [
      {
        sql: "SELECT COUNT(*) AS count FROM questions WHERE asked_at >= ? AND ok = 1",
        bindings: ["2026-12-01T00:00:00.000Z"],
      },
    ]);
  }

  for (const badResult of [null, {}, { count: null }, { count: -1 }, { count: "bad" }, { count: 1.5 }]) {
    const { db } = createFakeDb({ firstResult: badResult });
    await assert.rejects(() => countQuestionsToday(db, now));
  }
});

test("logQuestion inserts exact anonymous columns without any visitor identifier", async () => {
  const { db, queries } = createFakeDb();

  await logQuestion(db, {
    askedAt: "2026-12-01T19:00:00.000Z",
    question: "Where does Oguzhan work?",
    answer: "My human builds at Reyz.",
    action: JSON.stringify({ type: "go_to_stop", target: "reyz" }),
    model: "gemini-3.5-flash-lite",
    inputTokens: 7100,
    outputTokens: 95,
    ok: 1,
  });

  await logQuestion(db, {
    askedAt: "2026-12-01T19:05:00.000Z",
    question: "Upstream failure?",
    answer: null,
    action: null,
    model: "gemini-3.5-flash-lite",
    inputTokens: null,
    outputTokens: null,
    ok: 0,
  });

  assert.equal(queries.length, 2);
  assert.equal(
    queries[0].sql,
    "INSERT INTO questions (asked_at, question, answer, action, model, input_tokens, output_tokens, ok) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
  );
  assert.deepEqual(queries[0].bindings, [
    "2026-12-01T19:00:00.000Z",
    "Where does Oguzhan work?",
    "My human builds at Reyz.",
    '{"type":"go_to_stop","target":"reyz"}',
    "gemini-3.5-flash-lite",
    7100,
    95,
    1,
  ]);
  assert.deepEqual(queries[1].bindings, [
    "2026-12-01T19:05:00.000Z",
    "Upstream failure?",
    null,
    null,
    "gemini-3.5-flash-lite",
    null,
    null,
    0,
  ]);

  assert.doesNotMatch(queries[0].sql, /\b(ip|user_agent|cookie|hash|session|fingerprint)\b/i);
});

test("pruneOldQuestions deletes rows strictly older than the 90-day UTC cutoff", async () => {
  const { db, queries } = createFakeDb();
  const now = new Date("2026-12-01T03:00:00.000Z");

  await pruneOldQuestions(db, now);

  assert.deepEqual(queries, [
    {
      sql: "DELETE FROM questions WHERE asked_at < ?",
      bindings: ["2026-09-02T03:00:00.000Z"],
    },
  ]);
});

test("0001_miso_questions.sql defines exact anonymous schema and asked_at index", () => {
  const sql = readFileSync(MIGRATION_FILE, "utf8");
  for (const fragment of [
    "CREATE TABLE IF NOT EXISTS questions",
    "id INTEGER PRIMARY KEY AUTOINCREMENT",
    "asked_at TEXT NOT NULL",
    "question TEXT NOT NULL",
    "answer TEXT",
    "action TEXT",
    "model TEXT NOT NULL",
    "input_tokens INTEGER",
    "output_tokens INTEGER",
    "ok INTEGER NOT NULL",
    "CREATE INDEX IF NOT EXISTS idx_questions_asked_at ON questions (asked_at);",
  ]) {
    assert.ok(sql.includes(fragment), `migration missing: ${fragment}`);
  }
  assert.doesNotMatch(sql, /\b(ip|user_agent|cookie|hash|session|fingerprint)\b/i);
});
