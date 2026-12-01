import assert from "node:assert/strict";
import { test } from "node:test";
import {
  idleIntent,
  idleTouch,
  intentClear,
  intentConsumeJump,
  intentDirection,
  intentDown,
  intentJumpHeld,
  intentPause,
  intentUp,
  isTapEcho,
  releasedInside,
  TAP_ECHO_MS,
  touchClear,
  touchDirection,
  touchDown,
  touchJumpHeld,
  touchUp,
} from "./touch-input.ts";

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

test("a pause silences a held direction and the hold comes back after it, like a held key", () => {
  let intent = intentDown(idleIntent, 1, "right");
  assert.equal(intentDirection(intent), 1);
  // The iris of a door, a panel, the zoom: the finger never lifts.
  intent = intentPause(intent, true);
  assert.equal(intentDirection(intent), 0);
  intent = intentPause(intent, false);
  assert.equal(intentDirection(intent), 1);
  assert.equal(intentDirection(intentUp(intent, 1)), 0);
});

test("a finger lifted during a pause is not held after it", () => {
  let intent = intentPause(intentDown(idleIntent, 1, "left"), true);
  intent = intentPause(intentUp(intent, 1), false);
  assert.equal(intentDirection(intent), 0);
});

test("held jump is silent while paused and back after; a tap made while paused is dropped", () => {
  let intent = intentPause(intentDown(idleIntent, 1, "jump"), true);
  assert.equal(intentJumpHeld(intent), false);
  const used = intentConsumeJump(intent);
  assert.equal(used.jump, false);
  intent = intentPause(used.intent, false);
  assert.equal(intentJumpHeld(intent), true);
  assert.equal(intentConsumeJump(intent).jump, false);
});

test("a jump tap is used once", () => {
  const first = intentConsumeJump(intentDown(idleIntent, 1, "jump"));
  assert.equal(first.jump, true);
  assert.equal(intentConsumeJump(first.intent).jump, false);
  assert.equal(intentConsumeJump(idleIntent).intent, idleIntent);
});

test("clearing an intent releases the buttons and the tap but keeps the pause", () => {
  const cleared = intentClear(intentPause(intentDown(idleIntent, 1, "jump"), true));
  assert.equal(cleared.paused, true);
  assert.equal(cleared.jumpPressed, false);
  assert.equal(intentJumpHeld(intentPause(cleared, false)), false);
});

test("the action fires when a pointer lifts inside the button, not after sliding off it", () => {
  const rect = { left: 100, top: 500, right: 172, bottom: 572 };
  assert.equal(releasedInside(136, 536, rect), true);
  assert.equal(releasedInside(100, 572, rect), true);
  assert.equal(releasedInside(99, 536, rect), false);
  assert.equal(releasedInside(136, 573, rect), false);
});

test("the click that follows a handled tap is its echo; a later or lone click is not", () => {
  assert.equal(isTapEcho(1010, 1000), true);
  assert.equal(isTapEcho(1000 + TAP_ECHO_MS, 1000), false);
  // No tap was handled before: assistive tech and the keyboard activate with a click alone.
  assert.equal(isTapEcho(1010, Number.NEGATIVE_INFINITY), false);
});
