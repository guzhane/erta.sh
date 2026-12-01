import assert from "node:assert/strict";
import test from "node:test";

import {
  activeStop,
  CAMERA_RATE,
  cameraForPlayer,
  isDropKey,
  isGameKey,
  isJumpKey,
  jumpHeld,
  movementDirection,
  pauseMovementForFocus,
  updateMovementKeys,
} from "./movement.ts";

test("movementDirection maps left controls to minus one", () => {
  assert.equal(movementDirection(new Set(["a"])), -1);
  assert.equal(movementDirection(new Set(["A"])), -1);
  assert.equal(movementDirection(new Set(["ArrowLeft"])), -1);
});

test("movementDirection maps right controls to one", () => {
  assert.equal(movementDirection(new Set(["d"])), 1);
  assert.equal(movementDirection(new Set(["D"])), 1);
  assert.equal(movementDirection(new Set(["ArrowRight"])), 1);
});

test("movementDirection cancels opposing controls and resumes the held side", () => {
  const keys = new Set(["a", "d"]);
  assert.equal(movementDirection(keys), 0);
  keys.delete("a");
  assert.equal(movementDirection(keys), 1);
  assert.equal(movementDirection(new Set(["ArrowLeft", "ArrowRight"])), 0);
});

test("cameraForPlayer clamps to both world edges", () => {
  assert.equal(cameraForPlayer(5, -1, 100, 500, true, 200, 0), 0);
  assert.equal(cameraForPlayer(495, 1, 100, 500, true, 0, 0), 400);
  assert.equal(cameraForPlayer(50, 1, 600, 500, true, 0, 0), 0);
});

test("cameraForPlayer looks twenty four pixels ahead", () => {
  assert.equal(cameraForPlayer(250, 1, 100, 500, true, 0, 0), 224);
  assert.equal(cameraForPlayer(250, -1, 100, 500, true, 0, 0), 176);
});

test("cameraForPlayer jumps straight to the target when motion is reduced", () => {
  assert.equal(cameraForPlayer(250, 1, 100, 500, true, 100, 1 / 60), 224);
  assert.equal(cameraForPlayer(250, 1, 100, 500, true, 100, 0), 224);
});

test("cameraForPlayer keeps its 60 Hz feel: about twelve percent of the gap per sixtieth of a second", () => {
  assert.ok(Math.abs(cameraForPlayer(250, 1, 100, 500, false, 100, 1 / 60) - 114.88) < 1e-9);
  assert.equal(cameraForPlayer(250, 1, 100, 500, false, 100, 0), 100);
});

// Follows a standing player from a 1000 px gap; returns the camera after `seconds` and when 90% of the gap had closed.
function settle(hz: number, seconds = 1) {
  let camera = 0;
  let settledAt = Number.NaN;
  for (let frame = 1; frame <= seconds * hz; frame++) {
    camera = cameraForPlayer(1076, 1, 200, 5000, false, camera, 1 / hz);
    if (Number.isNaN(settledAt) && camera >= 900) settledAt = frame / hz;
  }
  return { camera, settledAt };
}

test("cameraForPlayer closes the same share of a gap in the same time at any frame rate", () => {
  const at60 = settle(60, 0.2).camera;
  for (const hz of [30, 120, 240]) assert.ok(Math.abs(settle(hz, 0.2).camera - at60) < 1e-6, `${hz} Hz`);
});

test("cameraForPlayer settles 90% of a gap in 0.3 s, to within a frame, at 30, 60, 120 and 240 Hz", () => {
  const exact = Math.log(10) / CAMERA_RATE;
  assert.ok(Math.abs(exact - 0.3) < 0.001);
  for (const hz of [30, 60, 120, 240]) {
    const { settledAt } = settle(hz);
    assert.ok(settledAt >= exact && settledAt < exact + 1 / hz, `${hz} Hz settled at ${settledAt}`);
  }
});

test("cameraForPlayer survives a long pause without overshooting", () => {
  assert.ok(Math.abs(cameraForPlayer(250, 1, 100, 500, false, 100, 30) - 224) < 1e-6);
  assert.equal(cameraForPlayer(250, 1, 100, 500, false, 100, -1), 100);
});

test("game key classifiers cover jump and drop controls", () => {
  for (const key of ["w", "W", " ", "ArrowUp"]) assert.equal(isJumpKey(key), true);
  for (const key of ["s", "S", "ArrowDown"]) assert.equal(isDropKey(key), true);
  for (const key of ["a", "d", "ArrowLeft", "ArrowRight", "w", " ", "ArrowUp", "s", "ArrowDown"])
    assert.equal(isGameKey(key), true);
  for (const key of ["Enter", "Escape", "q"]) {
    assert.equal(isJumpKey(key), false);
    assert.equal(isDropKey(key), false);
    assert.equal(isGameKey(key), false);
  }
});

test("jumpHeld stays true until every jump key is released", () => {
  const keys = new Set(["w", " "]);
  assert.equal(jumpHeld(keys), true);
  keys.delete("w");
  assert.equal(jumpHeld(keys), true);
  keys.delete(" ");
  assert.equal(jumpHeld(keys), false);
});

test("activeStop returns the nearest stop inside the interaction range", () => {
  const stops = [
    { id: "first", centerX: 100 },
    { id: "second", centerX: 130 },
  ];
  assert.equal(activeStop(stops, 118, 20)?.id, "second");
  assert.equal(activeStop(stops, 151, 20), undefined);
});

test("updateMovementKeys clears a letter even if shift changes its keyup case", () => {
  const keys = new Set<string>();
  updateMovementKeys(keys, "a", true);
  updateMovementKeys(keys, "A", false);
  assert.deepEqual([...keys], []);
});

test("pauseMovementForFocus clears held keys for interactive focus", () => {
  for (const tag of ["A", "BUTTON", "INPUT", "TEXTAREA", "SELECT"]) {
    const keys = new Set(["d"]);
    assert.equal(pauseMovementForFocus(keys, tag, false), true);
    assert.deepEqual([...keys], []);
  }

  const editableKeys = new Set(["a"]);
  assert.equal(pauseMovementForFocus(editableKeys, "DIV", true), true);
  assert.deepEqual([...editableKeys], []);
});

test("pauseMovementForFocus leaves keys alone for noninteractive focus", () => {
  const keys = new Set(["d"]);
  assert.equal(pauseMovementForFocus(keys, "DIV", false), false);
  assert.deepEqual([...keys], ["d"]);
});
