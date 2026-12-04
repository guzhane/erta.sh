// Browser client and localStorage helpers for desktop mini-game leaderboards.
// Pure + async (injectable Storage and fetch) so it runs directly under node --test.

import {
  GAME_RULES,
  type GameId,
  isGameId,
  isValidPlayerName,
  isValidScore,
  LEADERBOARD_LIMIT,
  normalizePlayerName,
  parseScoreSubmission,
  SCORES_ENDPOINT_PATH,
  type ScoreEntry,
  type ScoreSubmission,
} from "../lib/scores-schema.ts";

export const PLAYER_NAME_STORAGE_KEY = "erta.games.player";
export const BEST_SCORE_PREFIX = "erta.games.best.";
export const SCORES_TIMEOUT_MS = 8_000;

export type LeaderboardResult = { ok: true; scores: ScoreEntry[] } | { ok: false; error: string };
export type SubmitScoreResult = { ok: true; entry: ScoreEntry; scores: ScoreEntry[] } | { ok: false; error: string };

export interface ScoresClientOptions {
  fetchImpl?: typeof fetch;
  mock?: boolean;
  timeoutMs?: number;
}

const MOCK_LEADERBOARDS: Readonly<Record<GameId, readonly ScoreEntry[]>> = {
  snake: [
    { name: "OGZ", score: 84, createdAt: "2026-01-10T10:00:00.000Z" },
    { name: "MISO", score: 62, createdAt: "2026-01-11T10:00:00.000Z" },
    { name: "PIG", score: 45, createdAt: "2026-01-12T10:00:00.000Z" },
    { name: "ADA", score: 28, createdAt: "2026-01-13T10:00:00.000Z" },
    { name: "REX", score: 14, createdAt: "2026-01-14T10:00:00.000Z" },
  ],
  runner: [
    { name: "OGZ", score: 4200, createdAt: "2026-01-10T10:00:00.000Z" },
    { name: "MISO", score: 3150, createdAt: "2026-01-11T10:00:00.000Z" },
    { name: "PIG", score: 2400, createdAt: "2026-01-12T10:00:00.000Z" },
    { name: "ADA", score: 1650, createdAt: "2026-01-13T10:00:00.000Z" },
    { name: "REX", score: 980, createdAt: "2026-01-14T10:00:00.000Z" },
  ],
  minesweeper: [
    { name: "OGZ", score: 18_400, createdAt: "2026-01-10T10:00:00.000Z" },
    { name: "MISO", score: 24_200, createdAt: "2026-01-11T10:00:00.000Z" },
    { name: "PIG", score: 31_900, createdAt: "2026-01-12T10:00:00.000Z" },
    { name: "ADA", score: 45_000, createdAt: "2026-01-13T10:00:00.000Z" },
    { name: "REX", score: 62_500, createdAt: "2026-01-14T10:00:00.000Z" },
  ],
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function sortScores(game: GameId, entries: readonly ScoreEntry[]): ScoreEntry[] {
  const order = GAME_RULES[game].order;
  return entries
    .map((entry) => ({ ...entry }))
    .sort((a, b) => {
      if (a.score !== b.score) {
        return order === "asc" ? a.score - b.score : b.score - a.score;
      }
      return a.createdAt.localeCompare(b.createdAt);
    })
    .slice(0, LEADERBOARD_LIMIT);
}

function parseScoreEntry(raw: unknown): ScoreEntry | null {
  if (!isRecord(raw)) return null;
  if (typeof raw.name !== "string" || raw.name.trim().length === 0) return null;
  if (typeof raw.score !== "number" || !Number.isFinite(raw.score)) return null;
  if (typeof raw.createdAt !== "string" || raw.createdAt.length === 0) return null;
  return { name: raw.name, score: raw.score, createdAt: raw.createdAt };
}

function parseScoreEntryList(raw: unknown): ScoreEntry[] | null {
  if (!Array.isArray(raw)) return null;
  const entries: ScoreEntry[] = [];
  for (const item of raw) {
    const parsed = parseScoreEntry(item);
    if (!parsed) return null;
    entries.push(parsed);
  }
  return entries;
}

/** Returns true when query params enable deterministic mock leaderboards (`?scores=mock`). */
export function isMockScoresSearch(search: string): boolean {
  return new URLSearchParams(search).get("scores") === "mock";
}

/** Loads and validates the saved player handle from storage, returning `""` on missing/invalid/error. */
export function loadPlayerName(storage: Pick<Storage, "getItem"> | null | undefined): string {
  if (!storage) return "";
  try {
    const raw = storage.getItem(PLAYER_NAME_STORAGE_KEY);
    if (typeof raw !== "string") return "";
    const normalized = normalizePlayerName(raw);
    return isValidPlayerName(normalized) ? normalized : "";
  } catch {
    return "";
  }
}

/** Normalizes, validates, and saves the player handle to storage; returns true when persisted. */
export function savePlayerName(storage: Pick<Storage, "setItem"> | null | undefined, rawName: string): boolean {
  if (!storage || typeof rawName !== "string") return false;
  const normalized = normalizePlayerName(rawName);
  if (!isValidPlayerName(normalized)) return false;
  try {
    storage.setItem(PLAYER_NAME_STORAGE_KEY, normalized);
    return true;
  } catch {
    return false;
  }
}

/** Loads and validates the stored personal best score for `game`, or `null` when absent/invalid/unreadable. */
export function loadBestScore(storage: Pick<Storage, "getItem"> | null | undefined, game: GameId): number | null {
  if (!storage || !isGameId(game)) return null;
  try {
    const raw = storage.getItem(`${BEST_SCORE_PREFIX}${game}`);
    if (typeof raw !== "string") return null;
    const trimmed = raw.trim();
    if (!/^-?\d+$/.test(trimmed)) return null;
    const parsed = Number(trimmed);
    return isValidScore(game, parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/** Returns true when `candidate` beats `currentBest` according to `GAME_RULES[game].order`. */
export function isBetterScore(game: GameId, candidate: number, currentBest: number | null): boolean {
  if (currentBest === null) return true;
  return GAME_RULES[game].order === "asc" ? candidate < currentBest : candidate > currentBest;
}

/** Updates local personal best if `score` is valid and beats the stored best for `game`. */
export function saveBestScore(
  storage: Pick<Storage, "getItem" | "setItem"> | null | undefined,
  game: GameId,
  score: number,
): { best: number | null; isNewBest: boolean } {
  const currentBest = loadBestScore(storage, game);
  if (!isValidScore(game, score) || !isBetterScore(game, score, currentBest)) {
    return { best: currentBest, isNewBest: false };
  }
  try {
    storage?.setItem(`${BEST_SCORE_PREFIX}${game}`, String(score));
  } catch {
    // Ignore storage write errors (e.g. private mode quota); still return the new session best.
  }
  return { best: score, isNewBest: true };
}

type HttpJsonResult = { ok: true; body: unknown } | { ok: false; error: string };

async function requestJson(url: string, init: RequestInit, options: ScoresClientOptions): Promise<HttpJsonResult> {
  const fetchFn = options.fetchImpl ?? fetch;
  const timeoutMs = Math.max(0, options.timeoutMs ?? SCORES_TIMEOUT_MS);
  const controller = new AbortController();
  let timedOut = false;

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  let onAbort: (() => void) | undefined;
  const timeoutRace = new Promise<"timeout">((resolve) => {
    onAbort = () => resolve("timeout");
    controller.signal.addEventListener("abort", onAbort, { once: true });
  });

  const fetchWork = (async (): Promise<HttpJsonResult> => {
    const response = await fetchFn(url, { ...init, signal: controller.signal });
    let body: unknown = null;
    try {
      body = await response.json();
    } catch {
      if (controller.signal.aborted) {
        return { ok: false, error: "Request timed out." };
      }
      body = null;
    }
    if (!response.ok) {
      const serverError = isRecord(body) && typeof body.error === "string" && body.error.trim() ? body.error.trim() : null;
      return { ok: false, error: serverError ?? `Request failed (${response.status}).` };
    }
    return { ok: true, body };
  })();
  // Prevent unhandled rejection warnings if timeout wins the race before `fetchWork` settles.
  fetchWork.catch(() => {});

  try {
    const outcome = await Promise.race([
      fetchWork.then((result) => ({ kind: "done" as const, result })),
      timeoutRace.then(() => ({ kind: "timeout" as const })),
    ]);
    if (outcome.kind === "done") return outcome.result;
    return { ok: false, error: "Request timed out." };
  } catch {
    if (timedOut) return { ok: false, error: "Request timed out." };
    return { ok: false, error: "Could not reach leaderboard." };
  } finally {
    clearTimeout(timer);
    if (onAbort) controller.signal.removeEventListener("abort", onAbort);
  }
}

/** Fetches the top leaderboard entries for `game` from `/api/scores` or deterministic mock data. */
export async function fetchLeaderboard(game: GameId, options: ScoresClientOptions = {}): Promise<LeaderboardResult> {
  if (!isGameId(game)) {
    return { ok: false, error: "Invalid game ID" };
  }
  if (options.mock) {
    return { ok: true, scores: sortScores(game, MOCK_LEADERBOARDS[game]) };
  }

  const res = await requestJson(`${SCORES_ENDPOINT_PATH}?game=${encodeURIComponent(game)}`, { method: "GET" }, options);
  if (!res.ok) return res;
  if (!isRecord(res.body)) {
    return { ok: false, error: "Invalid leaderboard response." };
  }
  const scores = parseScoreEntryList(res.body.scores);
  if (!scores) {
    return { ok: false, error: "Invalid leaderboard response." };
  }
  return { ok: true, scores };
}

/** Validates and submits a score to `/api/scores`, or merges into mock data when `options.mock` is true. */
export async function submitScore(submission: ScoreSubmission, options: ScoresClientOptions = {}): Promise<SubmitScoreResult> {
  const parsed = parseScoreSubmission(submission);
  if (!parsed.ok) {
    return { ok: false, error: parsed.error };
  }

  const { game, name, score } = parsed.submission;
  if (options.mock) {
    const entry: ScoreEntry = {
      name,
      score,
      createdAt: new Date().toISOString(),
    };
    const scores = sortScores(game, [...MOCK_LEADERBOARDS[game], entry]);
    return { ok: true, entry, scores };
  }

  const res = await requestJson(
    SCORES_ENDPOINT_PATH,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ game, name, score }),
    },
    options,
  );
  if (!res.ok) return res;
  if (!isRecord(res.body)) {
    return { ok: false, error: "Invalid score submission response." };
  }
  const entry = parseScoreEntry(res.body.entry);
  const scores = parseScoreEntryList(res.body.scores);
  if (!entry || !scores) {
    return { ok: false, error: "Invalid score submission response." };
  }
  return { ok: true, entry, scores };
}
