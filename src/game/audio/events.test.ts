import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_PHYSICS } from "../engine/physics.ts";
import { footstepEvent, landingIntensity, STEP_DISTANCE } from "./events.ts";

test("footstepEvent fires at STEP_DISTANCE boundaries and alternates left/right feet", () => {
  assert.equal(footstepEvent(0, STEP_DISTANCE - 1, true, 90), null);
  assert.deepEqual(footstepEvent(STEP_DISTANCE - 1, STEP_DISTANCE, true, 90), { foot: 1 });
  assert.deepEqual(footstepEvent(STEP_DISTANCE, STEP_DISTANCE * 2, true, 90), { foot: 0 });
  assert.deepEqual(footstepEvent(STEP_DISTANCE * 2, STEP_DISTANCE * 3 + 2, true, -90), { foot: 1 });
});

test("footstepEvent suppresses steps while airborne or virtually stationary", () => {
  assert.equal(footstepEvent(STEP_DISTANCE - 1, STEP_DISTANCE + 1, false, 90), null);
  assert.equal(footstepEvent(STEP_DISTANCE - 1, STEP_DISTANCE + 1, true, 2), null);
  assert.equal(footstepEvent(STEP_DISTANCE - 1, STEP_DISTANCE + 1, true, 0), null);
});

test("landingIntensity maps fall speed onto [0.25, 1] clamped", () => {
  assert.equal(landingIntensity(-10), 0.25);
  assert.equal(landingIntensity(0), 0.25);
  assert.ok(landingIntensity(110) > 0.5 && landingIntensity(110) < 0.8);
  assert.equal(landingIntensity(DEFAULT_PHYSICS.maxFallSpeed), 1);
  assert.equal(landingIntensity(999), 1);
});
