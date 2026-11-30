import assert from "node:assert/strict";
import test from "node:test";

import {
  activeStop,
  advancePlayer,
  cameraForPlayer,
  isDropKey,
  isGameKey,
  isJumpKey,
  isMovementKey,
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

test("advancePlayer moves by speed and elapsed time", () => {
  assert.equal(advancePlayer(10, 1, 0.02, 50, 0, 100), 11);
  assert.equal(advancePlayer(10, -1, 0.02, 50, 0, 100), 9);
});

test("advancePlayer clamps position to the world bounds", () => {
  assert.equal(advancePlayer(99, 1, 0.05, 50, 0, 100), 100);
  assert.equal(advancePlayer(1, -1, 0.05, 50, 0, 100), 0);
});

test("advancePlayer clamps suspended frames to fifty milliseconds", () => {
  assert.equal(advancePlayer(10, 1, 2, 50, 0, 100), 12.5);
});

test("cameraForPlayer clamps to both world edges", () => {
  assert.equal(cameraForPlayer(5, -1, 100, 500, true, 200), 0);
  assert.equal(cameraForPlayer(495, 1, 100, 500, true, 0), 400);
  assert.equal(cameraForPlayer(50, 1, 600, 500, true, 0), 0);
});

test("cameraForPlayer looks twenty four pixels ahead", () => {
  assert.equal(cameraForPlayer(250, 1, 100, 500, true, 0), 224);
  assert.equal(cameraForPlayer(250, -1, 100, 500, true, 0), 176);
});

test("cameraForPlayer eases twelve percent unless motion is reduced", () => {
  assert.equal(cameraForPlayer(250, 1, 100, 500, false, 100), 114.88);
  assert.equal(cameraForPlayer(250, 1, 100, 500, true, 100), 224);
});

test("isMovementKey accepts only horizontal keyboard controls", () => {
  for (const key of ["a", "A", "d", "D", "ArrowLeft", "ArrowRight"]) assert.equal(isMovementKey(key), true);
  for (const key of ["w", "s", "ArrowUp", "ArrowDown", "Enter"]) assert.equal(isMovementKey(key), false);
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
