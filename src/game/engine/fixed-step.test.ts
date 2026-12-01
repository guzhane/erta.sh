import assert from "node:assert/strict";
import test from "node:test";

import { clampFrame, FIXED_STEP, fixedSteps, MAX_FRAME, START_REMAINDER } from "./fixed-step.ts";

// Runs `frames` frames whose lengths come from `delta(i)` and returns how many steps each one ran.
function run(frames: number, delta: (frame: number) => number): number[] {
  let remainder = START_REMAINDER;
  const counts: number[] = [];
  for (let i = 0; i < frames; i++) {
    const tick = fixedSteps(remainder, delta(i));
    assert.ok(tick.remainder >= 0 && tick.remainder < FIXED_STEP, `remainder ${tick.remainder}`);
    remainder = tick.remainder;
    counts.push(tick.steps);
  }
  return counts;
}

const total = (counts: number[]) => counts.reduce((sum, n) => sum + n, 0);

test("the simulation runs 120 steps a second", () => {
  assert.equal(FIXED_STEP, 1 / 120);
});

test("every display rate runs the same number of steps per second", () => {
  for (const hz of [24, 30, 50, 60, 75, 90, 120, 144, 240, 360]) {
    const steps = total(run(hz * 2, () => 1 / hz));
    assert.ok(Math.abs(steps - 240) <= 1, `${hz} Hz ran ${steps} steps in two seconds`);
  }
});

test("30, 60 and 120 Hz run a constant number of steps per frame, so motion is even", () => {
  assert.deepEqual(new Set(run(120, () => 1 / 30)), new Set([4]));
  assert.deepEqual(new Set(run(120, () => 1 / 60)), new Set([2]));
  assert.deepEqual(new Set(run(120, () => 1 / 120)), new Set([1]));
});

test("frame times that wobble by 3 ms still get a constant number of steps", () => {
  const wobble = (frame: number) => (frame % 2 ? 0.003 : -0.003);
  assert.deepEqual(new Set(run(240, (i) => 1 / 60 + wobble(i))), new Set([2]));
  assert.deepEqual(new Set(run(240, (i) => 1 / 120 + wobble(i))), new Set([1]));
  // Timestamps rounded to whole milliseconds, as some browsers report them.
  const rounded = (i: number) => Math.round(((i + 1) * 1000) / 60) / 1000 - Math.round((i * 1000) / 60) / 1000;
  assert.deepEqual(new Set(run(600, rounded)), new Set([2]));
});

test("the time that does not fill a step is carried to the next frame", () => {
  const tick = fixedSteps(0, FIXED_STEP * 2.25);
  assert.equal(tick.steps, 2);
  assert.ok(Math.abs(tick.remainder - FIXED_STEP * 0.25) < 1e-12);
  assert.equal(fixedSteps(tick.remainder, FIXED_STEP * 0.5).steps, 0);
  assert.equal(fixedSteps(FIXED_STEP * 0.75, FIXED_STEP * 0.5).steps, 1);
});

test("a long pause is cut to fifty milliseconds and the phase starts over", () => {
  assert.equal(MAX_FRAME, 0.05);
  const tick = fixedSteps(START_REMAINDER, 30);
  assert.equal(tick.steps, 6);
  assert.equal(tick.remainder, START_REMAINDER);
});

test("zero, negative and broken frame times run no steps and keep the remainder", () => {
  for (const delta of [0, -1, Number.NaN]) {
    assert.deepEqual(fixedSteps(START_REMAINDER, delta), { steps: 0, remainder: START_REMAINDER });
  }
});

test("clampFrame passes a normal frame through and caps a slow one at MAX_FRAME", () => {
  assert.equal(clampFrame(1 / 60), 1 / 60);
  assert.equal(clampFrame(MAX_FRAME), MAX_FRAME);
  assert.equal(clampFrame(0.4), MAX_FRAME);
  assert.equal(clampFrame(30), MAX_FRAME);
  assert.equal(clampFrame(0), 0);
  assert.equal(clampFrame(-1), 0);
});
