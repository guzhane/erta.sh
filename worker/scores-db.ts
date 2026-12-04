// Pure Cloudflare D1 helpers for reading and inserting game leaderboard scores.

import { GAME_RULES, type GameId, LEADERBOARD_LIMIT, type ScoreEntry, type ScoreSubmission } from "../src/lib/scores-schema.ts";
import type { D1DatabaseBinding } from "./types.ts";

const SELECT_TOP_SCORES_DESC_SQL =
  "SELECT name, score, created_at FROM game_scores WHERE game = ? ORDER BY score DESC, created_at ASC LIMIT ?";
const SELECT_TOP_SCORES_ASC_SQL =
  "SELECT name, score, created_at FROM game_scores WHERE game = ? ORDER BY score ASC, created_at ASC LIMIT ?";
const INSERT_SCORE_SQL = "INSERT INTO game_scores (game, name, score, created_at) VALUES (?, ?, ?, ?)";

interface GameScoreRow {
  name: string;
  score: number;
  created_at: string;
}

/** Fetches the top leaderboard entries for a game, ordered according to `GAME_RULES[game].order` with ties broken earliest-first. */
export async function getTopScores(db: D1DatabaseBinding, game: GameId, limit = LEADERBOARD_LIMIT): Promise<ScoreEntry[]> {
  const sql = GAME_RULES[game].order === "asc" ? SELECT_TOP_SCORES_ASC_SQL : SELECT_TOP_SCORES_DESC_SQL;
  const statement = db.prepare(sql).bind(game, limit);
  if (typeof statement.all !== "function") {
    throw new Error("D1 prepared statement binding does not support all()");
  }

  const result = await statement.all<GameScoreRow>();
  const rows = result?.results ?? [];
  return rows.map((row) => ({
    name: row.name,
    score: row.score,
    createdAt: row.created_at,
  }));
}

/** Inserts a validated score submission into `game_scores` and returns the created `ScoreEntry`. */
export async function insertScore(db: D1DatabaseBinding, submission: ScoreSubmission, createdAt: string): Promise<ScoreEntry> {
  await db.prepare(INSERT_SCORE_SQL).bind(submission.game, submission.name, submission.score, createdAt).run();
  return {
    name: submission.name,
    score: submission.score,
    createdAt,
  };
}
