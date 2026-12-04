import assert from "node:assert/strict";
import test from "node:test";
import {
  GAME_IDS,
  GAME_RULES,
  isGameId,
  isValidPlayerName,
  isValidScore,
  LEADERBOARD_LIMIT,
  normalizePlayerName,
  PLAYER_NAME_MAX,
  PLAYER_NAME_MIN,
  PLAYER_NAME_RE,
  parseScoreSubmission,
  SCORES_ENDPOINT_PATH,
  SCORES_MAX_BODY_BYTES,
} from "./scores-schema.ts";

test("constants and game rules", () => {
  assert.equal(SCORES_ENDPOINT_PATH, "/api/scores");
  assert.equal(SCORES_MAX_BODY_BYTES, 512);
  assert.equal(LEADERBOARD_LIMIT, 10);
  assert.equal(PLAYER_NAME_MIN, 2);
  assert.equal(PLAYER_NAME_MAX, 12);
  assert.ok(PLAYER_NAME_RE instanceof RegExp);

  assert.deepEqual([...GAME_IDS], ["snake", "runner", "minesweeper"]);
  assert.equal(GAME_RULES.snake.order, "desc");
  assert.equal(GAME_RULES.runner.max, 99_999);
  assert.equal(GAME_RULES.minesweeper.order, "asc");
});

test("isGameId", () => {
  assert.ok(isGameId("snake"));
  assert.ok(isGameId("runner"));
  assert.ok(isGameId("minesweeper"));
  assert.strictEqual(isGameId("tetris"), false);
  assert.strictEqual(isGameId(123), false);
  assert.strictEqual(isGameId(null), false);
});

test("player name normalization and validation", () => {
  assert.equal(normalizePlayerName("  Alice  "), "Alice");
  assert.ok(isValidPlayerName("Alice"));
  assert.ok(isValidPlayerName("A_1-b"));
  assert.strictEqual(isValidPlayerName("A"), false); // too short
  assert.strictEqual(isValidPlayerName("Toolongnamehere"), false); // too long
  assert.strictEqual(isValidPlayerName("Ali ce"), false); // space not allowed
});

test("isValidScore", () => {
  assert.ok(isValidScore("snake", 100));
  assert.strictEqual(isValidScore("snake", 0), false);
  assert.strictEqual(isValidScore("snake", 321), false);
  assert.strictEqual(isValidScore("snake", 10.5), false); // not safe integer

  assert.ok(isValidScore("minesweeper", 5000));
  assert.strictEqual(isValidScore("minesweeper", 999), false); // below min ms
  assert.strictEqual(isValidScore("minesweeper", 4_000_000), false); // above max ms
});

test("parseScoreSubmission", () => {
  const valid = parseScoreSubmission({ game: "snake", name: "  Player1  ", score: 42 });
  assert.ok(valid.ok);
  if (valid.ok) {
    assert.equal(valid.submission.game, "snake");
    assert.equal(valid.submission.name, "Player1");
    assert.equal(valid.submission.score, 42);
  }

  const badObj = parseScoreSubmission(null);
  assert.strictEqual(badObj.ok, false);

  const badGame = parseScoreSubmission({ game: "unknown", name: "Player1", score: 42 });
  assert.strictEqual(badGame.ok, false);

  const badName = parseScoreSubmission({ game: "snake", name: "A", score: 42 });
  assert.strictEqual(badName.ok, false);

  const badScore = parseScoreSubmission({ game: "snake", name: "Player1", score: 9999 });
  assert.strictEqual(badScore.ok, false);
});
