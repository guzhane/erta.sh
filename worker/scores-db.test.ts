import assert from "node:assert/strict";
import { test } from "node:test";
import { LEADERBOARD_LIMIT } from "../src/lib/scores-schema.ts";
import { getTopScores, insertScore } from "./scores-db.ts";
import type { D1DatabaseBinding, D1PreparedStatementBinding } from "./types.ts";

interface RecordedQuery {
  sql: string;
  bindings: unknown[];
}

function createFakeDb(options: { rows?: Array<{ name: string; score: number; created_at: string }>; omitAll?: boolean } = {}): {
  db: D1DatabaseBinding;
  queries: RecordedQuery[];
  runs: RecordedQuery[];
} {
  const queries: RecordedQuery[] = [];
  const runs: RecordedQuery[] = [];

  const db: D1DatabaseBinding = {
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
      if (!options.omitAll) {
        stmt.all = async <T = Record<string, unknown>>() => {
          queries.push(record);
          return { results: (options.rows ?? []) as unknown as T[] };
        };
      }
      return stmt;
    },
  };

  return { db, queries, runs };
}

test("getTopScores uses DESC order for snake/runner, default limit, and maps created_at to createdAt", async () => {
  const { db, queries } = createFakeDb({
    rows: [
      { name: "miso", score: 42, created_at: "2026-12-04T10:00:00.000Z" },
      { name: "oguz", score: 17, created_at: "2026-12-04T11:00:00.000Z" },
    ],
  });

  const scores = await getTopScores(db, "snake");

  assert.deepEqual(queries, [
    {
      sql: "SELECT name, score, created_at FROM game_scores WHERE game = ? ORDER BY score DESC, created_at ASC LIMIT ?",
      bindings: ["snake", LEADERBOARD_LIMIT],
    },
  ]);
  assert.deepEqual(scores, [
    { name: "miso", score: 42, createdAt: "2026-12-04T10:00:00.000Z" },
    { name: "oguz", score: 17, createdAt: "2026-12-04T11:00:00.000Z" },
  ]);

  await getTopScores(db, "runner", 5);
  assert.deepEqual(queries[1], {
    sql: "SELECT name, score, created_at FROM game_scores WHERE game = ? ORDER BY score DESC, created_at ASC LIMIT ?",
    bindings: ["runner", 5],
  });
});

test("getTopScores uses ASC order for minesweeper and handles empty/missing results", async () => {
  const { db, queries } = createFakeDb({ rows: [] });

  const scores = await getTopScores(db, "minesweeper", 3);

  assert.deepEqual(queries, [
    {
      sql: "SELECT name, score, created_at FROM game_scores WHERE game = ? ORDER BY score ASC, created_at ASC LIMIT ?",
      bindings: ["minesweeper", 3],
    },
  ]);
  assert.deepEqual(scores, []);
});

test("getTopScores fails closed if statement binding lacks all()", async () => {
  const { db } = createFakeDb({ omitAll: true });
  await assert.rejects(() => getTopScores(db, "snake"), /does not support all/);
});

test("insertScore executes INSERT INTO game_scores and returns ScoreEntry", async () => {
  const { db, runs } = createFakeDb();
  const createdAt = "2026-12-04T12:00:00.000Z";

  const entry = await insertScore(db, { game: "snake", name: "miso", score: 88 }, createdAt);

  assert.deepEqual(runs, [
    {
      sql: "INSERT INTO game_scores (game, name, score, created_at) VALUES (?, ?, ?, ?)",
      bindings: ["snake", "miso", 88, createdAt],
    },
  ]);
  assert.deepEqual(entry, {
    name: "miso",
    score: 88,
    createdAt,
  });
});
