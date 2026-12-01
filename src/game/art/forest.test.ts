import assert from "node:assert/strict";
import test from "node:test";
import { END_START, FOREST_START, GROUND_Y, PINES, WANDERER_X, WORLD_W } from "../levels/outside.ts";
import { canopyHeight, clearing, forestness, wallGrowth } from "./forest.ts";

const xs = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
const rises = (f: (x: number) => number, from: number, to: number) => xs(from + 1, to).every((x) => f(x) >= f(x - 1));

test("forestness goes from street to forest over 40 px centred on FOREST_START", () => {
  assert.equal(forestness(0), 0);
  assert.equal(forestness(FOREST_START - 20), 0);
  assert.equal(forestness(FOREST_START), 0.5);
  assert.equal(forestness(FOREST_START + 20), 1);
  assert.equal(forestness(WORLD_W), 1);
  assert.ok(rises(forestness, FOREST_START - 40, FOREST_START + 40));
});

test("the backdrop starts before the forest floor does and is full height a little way in", () => {
  assert.equal(wallGrowth(FOREST_START - 40), 0);
  assert.equal(wallGrowth(0), 0);
  assert.ok(wallGrowth(FOREST_START - 20) > 0, "already rising where the floor starts to change");
  assert.ok(wallGrowth(FOREST_START) > 0 && wallGrowth(FOREST_START) < 1);
  assert.equal(wallGrowth(FOREST_START + 50), 1);
  assert.equal(wallGrowth(WORLD_W), 1);
  assert.ok(rises(wallGrowth, FOREST_START - 60, FOREST_START + 60));
});

test("the clearing is open round the old warrior and closed 40 px away, the same on both sides", () => {
  assert.equal(clearing(WANDERER_X), 1);
  assert.equal(clearing(WANDERER_X - 26), 1);
  assert.equal(clearing(WANDERER_X + 26), 1);
  assert.equal(clearing(WANDERER_X - 33), 0.5);
  assert.equal(clearing(WANDERER_X - 40), 0);
  assert.equal(clearing(WANDERER_X + 40), 0);
  assert.equal(clearing(FOREST_START), 0);
  for (let d = 0; d <= 60; d++) assert.equal(clearing(WANDERER_X - d), clearing(WANDERER_X + d), `${d} px away`);
});

test("the forest's own pines stand outside the clearing's open middle", () => {
  for (const pine of PINES.filter((p) => p.x > FOREST_START)) assert.ok(clearing(pine.x) < 1, `pine at ${pine.x}`);
});

test("the canopy is nothing on the street, rises with the backdrop and then stays a scalloped band", () => {
  for (const x of xs(0, FOREST_START - 40)) assert.equal(canopyHeight(x), 0, `street at ${x}`);
  // Full height: 64 rows, plus up to 6 of scallop, plus or minus 4 of slow swell.
  for (const x of xs(FOREST_START + 50, WORLD_W + 400)) {
    const h = canopyHeight(x);
    assert.ok(Number.isInteger(h) && h >= 60 && h <= 74, `${h} at ${x}`);
  }
  // While it rises it never overshoots the band.
  for (const x of xs(FOREST_START - 40, FOREST_START + 50)) assert.ok(canopyHeight(x) >= 0 && canopyHeight(x) <= 74);
  assert.ok(canopyHeight(FOREST_START) < canopyHeight(FOREST_START + 50));
  assert.ok(GROUND_Y - 74 > 0, "the canopy fits under the top of the world");
});

test("the canopy's edge is scalloped, not flat, and still there behind the end of the walk", () => {
  const heights = new Set(xs(FOREST_START + 100, END_START).map(canopyHeight));
  assert.ok(heights.size >= 8, `only ${heights.size} different heights`);
  assert.ok(canopyHeight(WANDERER_X) >= 60, "the clearing thins the shade, not the canopy's edge");
});
