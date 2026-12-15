import assert from "node:assert/strict";
import test from "node:test";
import { STOP_TARGETS } from "../../lib/miso-allowlist.ts";
import { clampFrame } from "../engine/fixed-step.ts";
import {
  COMPUTER_STAND_X,
  OFFICE_PLAY_MAX,
  OFFICE_PLAY_MIN,
  OFFICE_START_X,
  OFFICE_STOPS,
  OFFICE_W,
  OFFICE_WALL,
} from "./office.ts";
import { PLAY_MIN, START_X, STOPS } from "./outside.ts";
import {
  arrivalX,
  beginTransition,
  IRIS_STEPS,
  irisOpenness,
  LEVELS,
  resolveStopTarget,
  sceneAt,
  startFromSearch,
  stepTransition,
  TRANSITION_MS,
} from "./scenes.ts";

test("startFromSearch starts outside unless ?at=office", () => {
  assert.deepEqual(startFromSearch(""), { scene: "outside", x: START_X });
  assert.deepEqual(startFromSearch("?x=900"), { scene: "outside", x: 900 });
  assert.deepEqual(startFromSearch("?at=street&x=900"), { scene: "outside", x: 900 });
  assert.deepEqual(startFromSearch("?at="), { scene: "outside", x: START_X });
});

test("?at=office starts inside, and ?x= still works there", () => {
  assert.deepEqual(startFromSearch("?at=office"), { scene: "office", x: OFFICE_START_X });
  assert.deepEqual(startFromSearch("?at=office&x=150"), { scene: "office", x: 150 });
  assert.deepEqual(startFromSearch("?x=150&at=office"), { scene: "office", x: 150 });
  assert.deepEqual(startFromSearch("?at=office&x=abc"), { scene: "office", x: OFFICE_START_X });
  assert.deepEqual(startFromSearch("?at=office&x=-9"), { scene: "office", x: OFFICE_PLAY_MIN });
  assert.deepEqual(startFromSearch("?at=office&x=9999"), { scene: "office", x: OFFICE_PLAY_MAX });
});

test("the office is one screen wide, with its stops inside the walls", () => {
  assert.ok(OFFICE_W >= 200 && OFFICE_W <= 240);
  assert.ok(OFFICE_PLAY_MIN > OFFICE_WALL && OFFICE_PLAY_MAX < OFFICE_W - OFFICE_WALL);
  for (const stop of OFFICE_STOPS) {
    assert.ok(stop.centerX - stop.halfWidth >= OFFICE_WALL, stop.id);
    assert.ok(stop.centerX + stop.halfWidth <= OFFICE_W - OFFICE_WALL, stop.id);
  }
  for (let i = 1; i < OFFICE_STOPS.length; i++) {
    const [a, b] = [OFFICE_STOPS[i - 1], OFFICE_STOPS[i]];
    assert.ok(a.centerX + a.halfWidth <= b.centerX - b.halfWidth);
  }
  assert.deepEqual(
    OFFICE_STOPS.map((stop) => [stop.id, stop.kind]),
    [
      ["exit", "door"],
      ["light-switch", "switch"],
      ["computer", "object"],
    ],
  );
});

test("every door leads to a scene that exists, and arrival spots are walkable and clear of a door", () => {
  for (const level of Object.values(LEVELS)) {
    for (const [stopId, to] of Object.entries(level.doors)) {
      assert.equal(level.stops.find((stop) => stop.id === stopId)?.kind, "door", stopId);
      assert.ok(LEVELS[to], to);
      const x = arrivalX(level.id, to);
      assert.ok(x >= LEVELS[to].playMin && x <= LEVELS[to].playMax, `${level.id} -> ${to}`);
    }
  }
});

test("leaving the office puts you at the office door outside", () => {
  const door = STOPS.find((stop) => stop.content.type === "office");
  assert.ok(door);
  assert.equal(arrivalX("office", "outside"), door.centerX);
  assert.ok(arrivalX("office", "outside") >= PLAY_MIN);
  assert.equal(LEVELS.outside.doors[door.id], "office");
  assert.equal(LEVELS.office.doors.exit, "outside");
});

test("walking in does not land you on the exit door's prompt", () => {
  const exit = OFFICE_STOPS[0];
  assert.ok(Math.abs(arrivalX("outside", "office") - exit.centerX) >= 40);
});

test("a transition swaps the scene half way and ends on the new scene", () => {
  let state = beginTransition(sceneAt("outside"), "office", false);
  assert.equal(state.scene, "outside");
  assert.deepEqual(state.transition, { to: "office", elapsed: 0 });
  state = stepTransition(state, TRANSITION_MS / 2 - 1);
  assert.equal(state.scene, "outside");
  state = stepTransition(state, 1);
  assert.equal(state.scene, "office");
  assert.ok(state.transition);
  state = stepTransition(state, TRANSITION_MS);
  assert.deepEqual(state, sceneAt("office"));
});

test("a long frame still ends the transition on the target", () => {
  const state = stepTransition(beginTransition(sceneAt("office"), "outside", false), 5000);
  assert.deepEqual(state, sceneAt("outside"));
});

test("reduced motion swaps scenes instantly, with no transition", () => {
  assert.deepEqual(beginTransition(sceneAt("outside"), "office", true), sceneAt("office"));
  assert.deepEqual(beginTransition(sceneAt("office"), "outside", true), sceneAt("outside"));
  assert.equal(irisOpenness(beginTransition(sceneAt("outside"), "office", true)), 1);
});

test("a second request mid-transition, or to the same scene, is ignored", () => {
  const going = beginTransition(sceneAt("outside"), "office", false);
  assert.equal(beginTransition(going, "outside", false), going);
  assert.deepEqual(beginTransition(sceneAt("outside"), "outside", false), sceneAt("outside"));
  assert.deepEqual(stepTransition(sceneAt("office"), 100), sceneAt("office"));
});

test("the iris closes to nothing, then opens, in whole steps", () => {
  assert.equal(irisOpenness(sceneAt("outside")), 1);
  let state = beginTransition(sceneAt("outside"), "office", false);
  const seen: number[] = [];
  for (let t = 0; t < TRANSITION_MS; t += 10) {
    seen.push(irisOpenness(state));
    state = stepTransition(state, 10);
  }
  assert.equal(seen[0], 1);
  assert.equal(Math.min(...seen), 0);
  for (const value of seen) assert.equal(value * IRIS_STEPS, Math.round(value * IRIS_STEPS));
  const bottom = seen.indexOf(0);
  for (let i = 1; i <= bottom; i++) assert.ok(seen[i] <= seen[i - 1]);
  for (let i = seen.lastIndexOf(0) + 1; i < seen.length; i++) assert.ok(seen[i] >= seen[i - 1]);
  assert.ok(TRANSITION_MS >= 300 && TRANSITION_MS <= 400);
});

// The game loop feeds stepTransition the frame time through clampFrame. Returns the iris of every frame drawn.
function irisFrames(frameMs: (swapped: boolean) => number): { closing: number[]; opening: number[] } {
  let state = beginTransition(sceneAt("outside"), "office", false);
  const closing: number[] = [];
  const opening: number[] = [];
  while (state.transition) {
    const swapped = state.scene === "office";
    state = stepTransition(state, clampFrame(frameMs(swapped) / 1000) * 1000);
    if (state.transition) (state.scene === "office" ? opening : closing).push(irisOpenness(state));
  }
  return { closing, opening };
}

test("a slow frame after the swap does not skip the iris opening", () => {
  // 60 Hz until the scene swaps; building the new scene then takes 400 ms, which the next frame reports.
  let stalled = false;
  const { closing, opening } = irisFrames((swapped) => {
    if (!swapped || stalled) return 1000 / 60;
    stalled = true;
    return 400;
  });
  assert.ok(closing.length >= 8, `closing frames ${closing.length}`);
  assert.ok(opening.length >= 8, `opening frames ${opening.length}`);
  // It opens from nearly shut: the stall did not jump it ahead.
  assert.ok(opening[1] <= 0.5, `iris after the stall ${opening[1]}`);
  assert.equal(opening.at(-1), 1);
});

test("at any frame rate, however slow, both halves of the iris are drawn", () => {
  for (const ms of [8, 16, 33, 100, 1000]) {
    const { closing, opening } = irisFrames(() => ms);
    assert.ok(closing.length >= 3, `${ms} ms frames: closing ${closing.length}`);
    assert.ok(opening.length >= 3, `${ms} ms frames: opening ${opening.length}`);
    assert.ok(Math.min(...closing) < 0.5 && Math.max(...opening) > 0.5, `${ms} ms frames`);
  }
});

test("resolveStopTarget returns scene and centerX for allowlisted showcase stops and rejects all others", () => {
  assert.deepEqual(resolveStopTarget("office"), { scene: "outside", x: 70 });
  assert.deepEqual(resolveStopTarget("yonelis"), { scene: "outside", x: 450 });
  assert.deepEqual(resolveStopTarget("atolye15"), { scene: "outside", x: 600 });
  assert.deepEqual(resolveStopTarget("reyz"), { scene: "outside", x: 750 });
  assert.deepEqual(resolveStopTarget("pinlet"), { scene: "outside", x: 900 });
  assert.deepEqual(resolveStopTarget("pergamon"), { scene: "outside", x: 1020 });
  assert.deepEqual(resolveStopTarget("navigating-redesigns"), { scene: "outside", x: 1160 });
  assert.deepEqual(resolveStopTarget("computer"), { scene: "office", x: COMPUTER_STAND_X });

  for (const stopId of STOP_TARGETS) {
    const resolved = resolveStopTarget(stopId);
    assert.ok(resolved, `expected STOP_TARGET "${stopId}" to resolve`);
    const level = LEVELS[resolved.scene];
    assert.ok(resolved.x >= level.playMin && resolved.x <= level.playMax, `${stopId} (${resolved.x}) out of bounds`);
  }

  for (const rejected of ["intro", "wanderer", "exit", "unknown", "", "toString", "__proto__"]) {
    assert.equal(resolveStopTarget(rejected), null, `expected "${rejected}" to be rejected`);
  }
});
