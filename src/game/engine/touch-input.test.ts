import assert from "node:assert/strict";
import { test } from "node:test";
import { idleTouch, touchClear, touchDirection, touchDown, touchJumpHeld, touchUp } from "./touch-input.ts";

test("idle touch holds nothing", () => {
  assert.equal(touchDirection(idleTouch), 0);
  assert.equal(touchJumpHeld(idleTouch), false);
});

test("holding right while tapping jump keeps both", () => {
  let state = touchDown(idleTouch, 1, "right");
  state = touchDown(state, 2, "jump");
  assert.equal(touchDirection(state), 1);
  assert.equal(touchJumpHeld(state), true);
  state = touchUp(state, 2);
  assert.equal(touchDirection(state), 1);
  assert.equal(touchJumpHeld(state), false);
});

test("left and right together cancel", () => {
  const state = touchDown(touchDown(idleTouch, 1, "left"), 2, "right");
  assert.equal(touchDirection(state), 0);
  assert.equal(touchDirection(touchUp(state, 1)), 1);
});

test("two pointers on one button need both released", () => {
  let state = touchDown(touchDown(idleTouch, 1, "left"), 2, "left");
  state = touchUp(state, 1);
  assert.equal(touchDirection(state), -1);
  assert.equal(touchDirection(touchUp(state, 2)), 0);
});

test("a pointer keeps the button it started on and unknown releases are ignored", () => {
  const state = touchDown(idleTouch, 1, "left");
  assert.equal(touchDown(state, 1, "right"), state);
  assert.equal(touchUp(state, 9), state);
});

test("clear releases everything and never mutates the old state", () => {
  const state = touchDown(touchDown(idleTouch, 1, "right"), 2, "jump");
  const cleared = touchClear(state);
  assert.equal(touchDirection(cleared), 0);
  assert.equal(touchJumpHeld(cleared), false);
  assert.equal(touchDirection(state), 1);
  assert.equal(touchClear(idleTouch), idleTouch);
});
