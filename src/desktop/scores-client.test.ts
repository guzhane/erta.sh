import assert from "node:assert/strict";
import test from "node:test";
import { GAME_IDS, type GameId, LEADERBOARD_LIMIT, type ScoreSubmission } from "../lib/scores-schema.ts";
import {
  BEST_SCORE_PREFIX,
  fetchLeaderboard,
  isBetterScore,
  isMockScoresSearch,
  loadBestScore,
  loadPlayerName,
  PLAYER_NAME_STORAGE_KEY,
  saveBestScore,
  savePlayerName,
  submitScore,
} from "./scores-client.ts";

function createMemoryStorage(
  initial: Record<string, string> = {},
): Pick<Storage, "getItem" | "setItem"> & { data: Map<string, string> } {
  const data = new Map<string, string>(Object.entries(initial));
  return {
    data,
    getItem(key: string) {
      return data.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      data.set(key, value);
    },
  };
}

const throwingStorage: Pick<Storage, "getItem" | "setItem"> = {
  getItem() {
    throw new Error("SecurityError");
  },
  setItem() {
    throw new Error("QuotaExceededError");
  },
};

test("isMockScoresSearch detects ?scores=mock", () => {
  assert.equal(isMockScoresSearch("?scores=mock"), true);
  assert.equal(isMockScoresSearch("?at=office&scores=mock"), true);
  assert.equal(isMockScoresSearch("scores=mock"), true);
  assert.equal(isMockScoresSearch("?scores=real"), false);
  assert.equal(isMockScoresSearch("?miso=mock"), false);
  assert.equal(isMockScoresSearch(""), false);
});

test("loadPlayerName and savePlayerName handle valid, invalid, missing, and throwing storage", () => {
  assert.equal(PLAYER_NAME_STORAGE_KEY, "erta.games.player");
  assert.equal(loadPlayerName(null), "");
  assert.equal(loadPlayerName(undefined), "");
  assert.equal(loadPlayerName(throwingStorage), "");
  assert.equal(savePlayerName(null, "MISO"), false);
  assert.equal(savePlayerName(throwingStorage, "MISO"), false);

  const storage = createMemoryStorage();
  assert.equal(loadPlayerName(storage), "");

  // Rejects invalid handles before touching storage.
  assert.equal(savePlayerName(storage, "A"), false);
  assert.equal(savePlayerName(storage, "bad name!"), false);
  assert.equal(savePlayerName(storage, "toolongplayername"), false);
  assert.equal(storage.data.has(PLAYER_NAME_STORAGE_KEY), false);

  // Normalizes whitespace and stores valid handles.
  assert.equal(savePlayerName(storage, "  Ogz_01  "), true);
  assert.equal(storage.data.get(PLAYER_NAME_STORAGE_KEY), "Ogz_01");
  assert.equal(loadPlayerName(storage), "Ogz_01");

  // Rejects corrupted values already in storage.
  storage.data.set(PLAYER_NAME_STORAGE_KEY, "X");
  assert.equal(loadPlayerName(storage), "");
  storage.data.set(PLAYER_NAME_STORAGE_KEY, "  ADA  ");
  assert.equal(loadPlayerName(storage), "ADA");
});

test("loadBestScore, isBetterScore, and saveBestScore handle desc (snake) and asc (minesweeper) orders", () => {
  assert.equal(BEST_SCORE_PREFIX, "erta.games.best.");

  assert.equal(isBetterScore("snake", 1, null), true);
  assert.equal(isBetterScore("snake", 20, 10), true);
  assert.equal(isBetterScore("snake", 10, 10), false);
  assert.equal(isBetterScore("snake", 5, 10), false);

  assert.equal(isBetterScore("minesweeper", 30_000, null), true);
  assert.equal(isBetterScore("minesweeper", 20_000, 30_000), true);
  assert.equal(isBetterScore("minesweeper", 30_000, 30_000), false);
  assert.equal(isBetterScore("minesweeper", 45_000, 30_000), false);

  // Fallback on null or throwing storage.
  assert.equal(loadBestScore(null, "snake"), null);
  assert.equal(loadBestScore(throwingStorage, "snake"), null);
  assert.deepEqual(saveBestScore(throwingStorage, "snake", 15), { best: 15, isNewBest: true });

  const storage = createMemoryStorage({
    [`${BEST_SCORE_PREFIX}snake`]: "not-a-number",
    [`${BEST_SCORE_PREFIX}runner`]: "12.5",
    [`${BEST_SCORE_PREFIX}minesweeper`]: "500", // below 1000ms min
  });
  assert.equal(loadBestScore(storage, "snake"), null);
  assert.equal(loadBestScore(storage, "runner"), null);
  assert.equal(loadBestScore(storage, "minesweeper"), null);

  // Snake (desc): saves first valid best, ignores invalid or lower/equal scores, updates on higher score.
  assert.deepEqual(saveBestScore(storage, "snake", 0), { best: null, isNewBest: false });
  assert.deepEqual(saveBestScore(storage, "snake", 321), { best: null, isNewBest: false });
  assert.deepEqual(saveBestScore(storage, "snake", 42), { best: 42, isNewBest: true });
  assert.equal(loadBestScore(storage, "snake"), 42);
  assert.deepEqual(saveBestScore(storage, "snake", 42), { best: 42, isNewBest: false });
  assert.deepEqual(saveBestScore(storage, "snake", 20), { best: 42, isNewBest: false });
  assert.deepEqual(saveBestScore(storage, "snake", 88), { best: 88, isNewBest: true });
  assert.equal(loadBestScore(storage, "snake"), 88);

  // Minesweeper (asc): lower ms is better.
  assert.deepEqual(saveBestScore(storage, "minesweeper", 45_000), { best: 45_000, isNewBest: true });
  assert.deepEqual(saveBestScore(storage, "minesweeper", 50_000), { best: 45_000, isNewBest: false });
  assert.deepEqual(saveBestScore(storage, "minesweeper", 45_000), { best: 45_000, isNewBest: false });
  assert.deepEqual(saveBestScore(storage, "minesweeper", 22_500), { best: 22_500, isNewBest: true });
  assert.equal(loadBestScore(storage, "minesweeper"), 22_500);
});

test("fetchLeaderboard mock mode returns deterministic sorted top-5 without calling fetch", async () => {
  let called = false;
  const fetchImpl: typeof fetch = async () => {
    called = true;
    throw new Error("should not call fetch in mock mode");
  };

  for (const game of GAME_IDS) {
    const first = await fetchLeaderboard(game, { mock: true, fetchImpl });
    const second = await fetchLeaderboard(game, { mock: true, fetchImpl });
    assert.equal(first.ok, true);
    assert.equal(second.ok, true);
    if (first.ok && second.ok) {
      assert.equal(first.scores.length, 5);
      assert.deepEqual(first.scores, second.scores);
      for (let i = 1; i < first.scores.length; i++) {
        if (game === "minesweeper") {
          assert.ok(first.scores[i - 1].score <= first.scores[i].score);
        } else {
          assert.ok(first.scores[i - 1].score >= first.scores[i].score);
        }
      }
    }
  }
  assert.equal(called, false);
});

test("fetchLeaderboard handles real fetch success, invalid JSON, HTTP errors, network failures, and timeouts", async () => {
  let seenUrl: string | URL | Request = "";
  let seenMethod: string | undefined;
  const okResult = await fetchLeaderboard("snake", {
    fetchImpl: async (input, init) => {
      seenUrl = input;
      seenMethod = init?.method;
      return new Response(
        JSON.stringify({
          game: "snake",
          scores: [
            { name: "OGZ", score: 120, createdAt: "2026-02-01T00:00:00.000Z" },
            { name: "MISO", score: 95, createdAt: "2026-02-02T00:00:00.000Z" },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    },
  });
  assert.equal(seenUrl, "/api/scores?game=snake");
  assert.equal(seenMethod, "GET");
  assert.deepEqual(okResult, {
    ok: true,
    scores: [
      { name: "OGZ", score: 120, createdAt: "2026-02-01T00:00:00.000Z" },
      { name: "MISO", score: 95, createdAt: "2026-02-02T00:00:00.000Z" },
    ],
  });

  // Invalid game ID short-circuits before fetch.
  let calledInvalid = false;
  const invalidGame = await fetchLeaderboard("tetris" as GameId, {
    fetchImpl: async () => {
      calledInvalid = true;
      return new Response("{}");
    },
  });
  assert.equal(invalidGame.ok, false);
  assert.equal(calledInvalid, false);

  // HTTP error with server JSON message and without JSON message.
  const httpJsonErr = await fetchLeaderboard("snake", {
    fetchImpl: async () => new Response(JSON.stringify({ error: "Leaderboards are currently unavailable." }), { status: 503 }),
  });
  assert.deepEqual(httpJsonErr, { ok: false, error: "Leaderboards are currently unavailable." });

  const httpPlainErr = await fetchLeaderboard("snake", {
    fetchImpl: async () => new Response("Bad Gateway", { status: 502 }),
  });
  assert.deepEqual(httpPlainErr, { ok: false, error: "Request failed (502)." });

  // Invalid JSON or unexpected response shape on 200.
  for (const badResponse of [
    () => new Response("not-json", { status: 200 }),
    () => new Response(JSON.stringify({}), { status: 200 }),
    () => new Response(JSON.stringify({ scores: [{ name: "OGZ", score: "NaN", createdAt: "2026-01-01" }] }), { status: 200 }),
    () => new Response(JSON.stringify({ scores: [{ name: "", score: 10, createdAt: "2026-01-01" }] }), { status: 200 }),
  ]) {
    const res = await fetchLeaderboard("snake", { fetchImpl: async () => badResponse() });
    assert.equal(res.ok, false);
  }

  // Network error.
  const netErr = await fetchLeaderboard("snake", {
    fetchImpl: async () => {
      throw new TypeError("Failed to fetch");
    },
  });
  assert.equal(netErr.ok, false);

  // Timeout when fetch hangs without honoring AbortSignal.
  const timeoutErr = await fetchLeaderboard("snake", {
    timeoutMs: 10,
    fetchImpl: () => new Promise<Response>(() => {}),
  });
  assert.equal(timeoutErr.ok, false);
});

test("submitScore validates locally before fetch or mock", async () => {
  let called = false;
  const fetchImpl: typeof fetch = async () => {
    called = true;
    return new Response("{}");
  };

  for (const invalid of [
    { game: "unknown" as GameId, name: "OGZ", score: 10 },
    { game: "snake", name: "A", score: 10 },
    { game: "snake", name: "Bad Name!", score: 10 },
    { game: "snake", name: "OGZ", score: 0 },
    { game: "snake", name: "OGZ", score: 321 },
    { game: "minesweeper", name: "OGZ", score: 999 },
  ] satisfies ScoreSubmission[]) {
    const res = await submitScore(invalid, { fetchImpl });
    assert.equal(res.ok, false);
    const mockRes = await submitScore(invalid, { mock: true, fetchImpl });
    assert.equal(mockRes.ok, false);
  }
  assert.equal(called, false);
});

test("submitScore mock mode merges, sorts by game order, and caps to LEADERBOARD_LIMIT", async () => {
  const snakeRes = await submitScore({ game: "snake", name: "  NEWBIE  ", score: 200 }, { mock: true });
  assert.equal(snakeRes.ok, true);
  if (snakeRes.ok) {
    assert.equal(snakeRes.entry.name, "NEWBIE");
    assert.equal(snakeRes.entry.score, 200);
    assert.equal(snakeRes.scores[0].name, "NEWBIE");
    assert.equal(snakeRes.scores[0].score, 200);
    assert.ok(snakeRes.scores.length <= LEADERBOARD_LIMIT);
    assert.equal(snakeRes.scores.length, 6);
  }

  // Minesweeper sorts ascending (fastest time first).
  const msRes = await submitScore({ game: "minesweeper", name: "FAST", score: 12_345 }, { mock: true });
  assert.equal(msRes.ok, true);
  if (msRes.ok) {
    assert.equal(msRes.scores[0].name, "FAST");
    assert.equal(msRes.scores[0].score, 12_345);
  }

  // Mock submit does not mutate subsequent mock fetchLeaderboard calls.
  const after = await fetchLeaderboard("snake", { mock: true });
  assert.equal(after.ok, true);
  if (after.ok) {
    assert.equal(after.scores.length, 5);
    assert.equal(
      after.scores.some((s) => s.name === "NEWBIE"),
      false,
    );
  }
});

test("submitScore sends POST /api/scores JSON and maps success, HTTP error, malformed response, network, and timeout", async () => {
  let seenUrl: string | URL | Request = "";
  let seenInit: RequestInit | undefined;

  const okRes = await submitScore(
    { game: "snake", name: "  ADA  ", score: 111 },
    {
      fetchImpl: async (input, init) => {
        seenUrl = input;
        seenInit = init;
        return new Response(
          JSON.stringify({
            game: "snake",
            entry: { name: "ADA", score: 111, createdAt: "2026-03-01T12:00:00.000Z" },
            scores: [{ name: "ADA", score: 111, createdAt: "2026-03-01T12:00:00.000Z" }],
          }),
          { status: 201, headers: { "Content-Type": "application/json" } },
        );
      },
    },
  );
  assert.equal(seenUrl, "/api/scores");
  assert.equal(seenInit?.method, "POST");
  assert.deepEqual(seenInit?.headers, { "Content-Type": "application/json" });
  assert.equal(seenInit?.body, JSON.stringify({ game: "snake", name: "ADA", score: 111 }));
  assert.deepEqual(okRes, {
    ok: true,
    entry: { name: "ADA", score: 111, createdAt: "2026-03-01T12:00:00.000Z" },
    scores: [{ name: "ADA", score: 111, createdAt: "2026-03-01T12:00:00.000Z" }],
  });

  // HTTP 429 rate limit error.
  const rateErr = await submitScore(
    { game: "snake", name: "ADA", score: 50 },
    {
      fetchImpl: async () => new Response(JSON.stringify({ error: "Too many submissions. Try again soon." }), { status: 429 }),
    },
  );
  assert.deepEqual(rateErr, { ok: false, error: "Too many submissions. Try again soon." });

  // Malformed 201 body missing entry or scores.
  const badBody = await submitScore(
    { game: "snake", name: "ADA", score: 50 },
    {
      fetchImpl: async () => new Response(JSON.stringify({ scores: [] }), { status: 201 }),
    },
  );
  assert.equal(badBody.ok, false);

  // Network rejection.
  const netErr = await submitScore(
    { game: "snake", name: "ADA", score: 50 },
    {
      fetchImpl: async () => {
        throw new Error("Network down");
      },
    },
  );
  assert.equal(netErr.ok, false);

  // Timeout honoring AbortSignal.
  const timeoutErr = await submitScore(
    { game: "snake", name: "ADA", score: 50 },
    {
      timeoutMs: 10,
      fetchImpl: (_input, init) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")), { once: true });
        }),
    },
  );
  assert.equal(timeoutErr.ok, false);
});
