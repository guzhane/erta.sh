import assert from "node:assert/strict";
import test from "node:test";
import {
  BASE_SPEED,
  createRunnerGame,
  GROUND_Y,
  MAX_SPEED,
  PLAYER_H,
  runnerSpeed,
  SPEED_PER_POINT,
  startRunner,
  stepRunner,
  togglePauseRunner,
  triggerJump,
} from "./runner.ts";

test("createRunnerGame initializes correctly", () => {
  const state = createRunnerGame();
  assert.equal(state.status, "idle");
  assert.equal(state.score, 0);
  assert.equal(state.onGround, true);
  assert.equal(state.playerY, GROUND_Y - PLAYER_H);
});

test("startRunner changes idle to running", () => {
  let state = createRunnerGame();
  state = startRunner(state);
  assert.equal(state.status, "running");
});

test("togglePauseRunner toggles between running and paused", () => {
  let state = createRunnerGame();
  state = startRunner(state);
  state = togglePauseRunner(state);
  assert.equal(state.status, "paused");
  state = togglePauseRunner(state);
  assert.equal(state.status, "running");
});

test("runnerSpeed calculates speed correctly", () => {
  assert.equal(runnerSpeed(0), BASE_SPEED);
  assert.equal(runnerSpeed(100), BASE_SPEED + 100 * SPEED_PER_POINT);
  assert.equal(runnerSpeed(10_000), MAX_SPEED);
});

test("triggerJump causes jump when running on ground", () => {
  let state = createRunnerGame();
  state = startRunner(state);
  state = triggerJump(state);
  assert.equal(state.onGround, false);
  assert.ok(state.playerVy < 0);
});

test("stepRunner updates physics and score", () => {
  let state = createRunnerGame();
  state = startRunner(state);
  const result = stepRunner(state, 16);
  assert.equal(result.died, false);
  assert.ok(result.state.distance > 0);
  assert.ok(result.state.animTime === 16);
});

test("jump buffer fires immediately upon landing", () => {
  let state = triggerJump(createRunnerGame());
  assert.equal(state.status, "running");
  assert.equal(state.onGround, false);

  // Step until descending close to ground (< 100ms before touchdown), then buffer a jump
  for (let i = 0; i < 25; i++) {
    state = stepRunner(state, 30, () => 0.9).state;
    if (!state.onGround && state.playerVy > 280) break;
  }
  state = triggerJump(state);
  assert.ok(state.jumpBufferMs > 0);

  let autoJumped = false;
  for (let i = 0; i < 10; i++) {
    const res = stepRunner(state, 20, () => 0.9);
    state = res.state;
    if (res.jumped) {
      autoJumped = true;
      break;
    }
  }
  assert.equal(autoJumped, true);
  assert.equal(state.onGround, false);
});

test("obstacle spawning, pruning, collision, milestone, and score cap", () => {
  let state = startRunner(createRunnerGame());
  // Force immediate spawn and prune
  state = { ...state, nextSpawnPx: 1 };
  const spawned = stepRunner(state, 20, () => 0.9);
  assert.equal(spawned.state.obstacles.length, 1);
  assert.equal(spawned.state.obstacles[0].kind, "crate");

  const offscreen = {
    ...spawned.state,
    obstacles: [{ ...spawned.state.obstacles[0], x: -30 }],
  };
  assert.equal(stepRunner(offscreen, 20, () => 0.9).state.obstacles.length, 0);

  // Direct collision -> over
  const colliding = {
    ...startRunner(createRunnerGame()),
    obstacles: [{ id: 1, kind: "crate" as const, x: 38, y: GROUND_Y - 14, w: 14, h: 14 }],
  };
  const hit = stepRunner(colliding, 16, () => 0.9);
  assert.equal(hit.died, true);
  assert.equal(hit.state.status, "over");

  // 100-pt milestone detection & 99,999 cap
  const nearMilestone = { ...startRunner(createRunnerGame()), distance: 798, score: 99, nextSpawnPx: 500 };
  const crossed = stepRunner(nearMilestone, 30, () => 0.9);
  assert.equal(crossed.state.score, 100);
  assert.equal(crossed.milestone, true);

  const nearCap = { ...startRunner(createRunnerGame()), distance: 999_999, score: 99_999, nextSpawnPx: 500 };
  assert.equal(stepRunner(nearCap, 30, () => 0.9).state.score, 99_999);
});
