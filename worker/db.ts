// Pure Cloudflare D1 helpers for Miso's daily UTC cap, anonymous question logging, and 90-day retention pruning.

import type { D1DatabaseBinding } from "./types.ts";

export const DEFAULT_MISO_DAILY_CAP = 300;
export const RETENTION_DAYS = 90;

const MS_PER_DAY = 86_400_000;

const COUNT_TODAY_SQL = "SELECT COUNT(*) AS count FROM questions WHERE asked_at >= ? AND ok = 1";
const INSERT_QUESTION_SQL =
  "INSERT INTO questions (asked_at, question, answer, action, model, input_tokens, output_tokens, ok) VALUES (?, ?, ?, ?, ?, ?, ?, ?)";
const PRUNE_OLD_QUESTIONS_SQL = "DELETE FROM questions WHERE asked_at < ?";

/** Anonymous row written to D1 `questions` table (no visitor IP, user-agent, cookie, or hash). */
export interface MisoQuestionLogEntry {
  askedAt: string;
  question: string;
  answer: string | null;
  action: string | null;
  model: string;
  inputTokens: number | null;
  outputTokens: number | null;
  ok: 0 | 1;
}

/**
 * Parses `MISO_DAILY_CAP`. Unset or blank strings default to `300`; non-negative integers parse cleanly;
 * malformed or negative strings return `null` so the caller can fail closed.
 */
export function parseDailyCap(raw: string | undefined): number | null {
  if (raw === undefined) return DEFAULT_MISO_DAILY_CAP;
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (trimmed.length === 0) return DEFAULT_MISO_DAILY_CAP;
  if (!/^\d+$/.test(trimmed)) return null;
  const parsed = Number(trimmed);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

/** Returns the UTC midnight ISO-8601 timestamp (`YYYY-MM-DDT00:00:00.000Z`) for `now`'s UTC date. */
export function utcDayStartIso(now: Date): string {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())).toISOString();
}

/** Returns the UTC ISO-8601 cutoff (`now - 90 days`) used to prune expired rows. */
export function retentionCutoffIso(now: Date): string {
  return new Date(now.getTime() - RETENTION_DAYS * MS_PER_DAY).toISOString();
}

/** Counts successful (`ok = 1`) logged Miso questions since UTC midnight of `now`. */
export async function countQuestionsToday(db: D1DatabaseBinding, now: Date): Promise<number> {
  const row = await db.prepare(COUNT_TODAY_SQL).bind(utcDayStartIso(now)).first<{ count?: unknown }>();
  const raw = row?.count;
  const count = typeof raw === "number" ? raw : typeof raw === "string" && /^\d+$/.test(raw) ? Number(raw) : NaN;
  if (!Number.isSafeInteger(count) || count < 0) {
    throw new Error("Invalid question count returned from D1");
  }
  return count;
}

/** Writes one anonymous question/answer log row to D1. */
export async function logQuestion(db: D1DatabaseBinding, entry: MisoQuestionLogEntry): Promise<void> {
  await db
    .prepare(INSERT_QUESTION_SQL)
    .bind(entry.askedAt, entry.question, entry.answer, entry.action, entry.model, entry.inputTokens, entry.outputTokens, entry.ok)
    .run();
}

/** Deletes logged questions older than `RETENTION_DAYS` (90 days) relative to `now`. */
export async function pruneOldQuestions(db: D1DatabaseBinding, now: Date): Promise<void> {
  await db.prepare(PRUNE_OLD_QUESTIONS_SQL).bind(retentionCutoffIso(now)).run();
}
