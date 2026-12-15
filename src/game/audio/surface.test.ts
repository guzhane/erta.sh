import assert from "node:assert/strict";
import test from "node:test";
import { FOREST_START } from "../levels/outside.ts";
import { surfaceFor } from "./surface.ts";

test("office scene always reports office planks", () => {
  assert.equal(surfaceFor("office", "ground", 70), "office");
  assert.equal(surfaceFor("office", null, 130), "office");
});

test("outdoor ground distinguishes street from red-pine forest at FOREST_START", () => {
  assert.equal(surfaceFor("outside", "ground", 300), "street");
  assert.equal(surfaceFor("outside", "ground", FOREST_START - 1), "street");
  assert.equal(surfaceFor("outside", "ground", FOREST_START), "forest");
  assert.equal(surfaceFor("outside", null, FOREST_START + 80), "forest");
});

test("crates, barrels, stage and object props report wood", () => {
  assert.equal(surfaceFor("outside", "pile-a-1", 520), "wood");
  assert.equal(surfaceFor("outside", "pile-b-2", 685), "wood");
  assert.equal(surfaceFor("outside", "stage-deck", 1160), "wood");
  assert.equal(surfaceFor("outside", "stage-podium", 1180), "wood");
  assert.equal(surfaceFor("outside", "pinlet-board", 900), "wood");
  assert.equal(surfaceFor("outside", "pergamon-archive", 1020), "wood");
});

test("building ledges and roofs report roof", () => {
  assert.equal(surfaceFor("outside", "yonelis-step-1", 450), "roof");
  assert.equal(surfaceFor("outside", "atolye15-tooth-2", 600), "roof");
  assert.equal(surfaceFor("outside", "reyz-roof", 750), "roof");
});
