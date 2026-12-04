export const SCORES_ENDPOINT_PATH = "/api/scores";
export const SCORES_MAX_BODY_BYTES = 512;
export const LEADERBOARD_LIMIT = 10;
export const PLAYER_NAME_MIN = 2;
export const PLAYER_NAME_MAX = 12;
export const PLAYER_NAME_RE = /^[A-Za-z0-9_-]{2,12}$/;

export const GAME_IDS = ["snake", "runner", "minesweeper"] as const;
export type GameId = (typeof GAME_IDS)[number];

export type ScoreOrder = "desc" | "asc";

export interface GameScoreRule {
  order: ScoreOrder;
  min: number;
  max: number;
  unit: "pts" | "ms";
}

export const GAME_RULES: Readonly<Record<GameId, GameScoreRule>> = {
  snake: { order: "desc", min: 1, max: 320, unit: "pts" },
  runner: { order: "desc", min: 1, max: 99_999, unit: "pts" },
  minesweeper: { order: "asc", min: 1_000, max: 3_600_000, unit: "ms" },
};

export interface ScoreEntry {
  name: string;
  score: number;
  createdAt: string;
}

export interface ScoreSubmission {
  game: GameId;
  name: string;
  score: number;
}

export function isGameId(value: unknown): value is GameId {
  return typeof value === "string" && (GAME_IDS as readonly string[]).includes(value);
}

export function normalizePlayerName(raw: string): string {
  return raw.trim();
}

export function isValidPlayerName(name: string): boolean {
  return typeof name === "string" && PLAYER_NAME_RE.test(name);
}

export function isValidScore(game: GameId, score: unknown): score is number {
  if (typeof score !== "number" || !Number.isSafeInteger(score)) return false;
  const rule = GAME_RULES[game];
  if (!rule) return false;
  return score >= rule.min && score <= rule.max;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

export type ScoreParseResult = { ok: true; submission: ScoreSubmission } | { ok: false; error: string };

export function parseScoreSubmission(raw: unknown): ScoreParseResult {
  if (!isPlainObject(raw)) {
    return { ok: false, error: "Submission must be a plain object" };
  }

  if (!isGameId(raw.game)) {
    return { ok: false, error: "Invalid game ID" };
  }

  if (typeof raw.name !== "string") {
    return { ok: false, error: "Name must be a string" };
  }

  const name = normalizePlayerName(raw.name);
  if (!isValidPlayerName(name)) {
    return { ok: false, error: "Invalid player name format or length" };
  }

  if (!isValidScore(raw.game, raw.score)) {
    return { ok: false, error: "Invalid score value or out of range" };
  }

  return {
    ok: true,
    submission: {
      game: raw.game,
      name,
      score: raw.score,
    },
  };
}
