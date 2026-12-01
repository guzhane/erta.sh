import assert from "node:assert/strict";
import test from "node:test";

import { cameraForPlayer } from "../engine/movement.ts";
import { WORLD_W } from "../levels/outside.ts";
import { groundMargin, LAYER_MARGIN, layerLead, layerWidth, MAX_VIEW_W } from "./scenery.ts";

// Screen x of world x = 0 at both ends of the walk, as main.ts places it: a world narrower than the screen is centered,
// otherwise the camera follows the player between the world's two edges.
function offsets(W: number): number[] {
  if (W >= WORLD_W) return [Math.round((W - WORLD_W) / 2)];
  return [0, WORLD_W].map((playerX) => -Math.round(cameraForPlayer(playerX, 1, W, WORLD_W, true, 0, 0)));
}

// Every screen width from the narrowest phone to far wider than the world.
const WIDTHS = Array.from({ length: 4000 - 160 + 1 }, (_, i) => 160 + i);

test("a parallax layer covers the screen at both ends of the walk, at every screen width", () => {
  for (const speed of [0.1, 0.25, 0.5, 0.75, 1])
    for (const W of WIDTHS) {
      // Layers are rebuilt for the width in steps, never for less than the screen.
      const builtFor = Math.max(MAX_VIEW_W, Math.ceil(W / 256) * 256);
      for (const viewW of [W, builtFor]) {
        const lead = layerLead(speed, viewW);
        const width = layerWidth(speed, viewW);
        for (const offsetX of offsets(W)) {
          // As scenes/outside.ts draws it.
          const left = Math.round(-LAYER_MARGIN + offsetX * speed) - lead;
          assert.ok(left <= 0, `speed ${speed}, W ${W}: starts at ${left}`);
          assert.ok(left + lead + width >= W, `speed ${speed}, W ${W}: ends at ${left + lead + width}`);
        }
      }
    }
});

test("layers keep their size on every screen up to MAX_VIEW_W wide", () => {
  for (const speed of [0.25, 0.5]) {
    assert.equal(layerWidth(speed, 160), layerWidth(speed));
    assert.equal(layerWidth(speed, MAX_VIEW_W), layerWidth(speed));
    assert.equal(layerLead(speed, MAX_VIEW_W), 0);
    assert.equal(layerLead(speed, 2880), 0);
  }
  // The lead is whole dither cells, so the pattern left of x = 0 lines up with the rest.
  assert.equal(layerLead(0.5, 3440) % 8, 0);
  assert.ok(layerLead(0.5, 3440) >= 140);
});

test("the ground covers the screen at both ends of the walk, at every screen width", () => {
  for (const W of WIDTHS) {
    const margin = groundMargin(W);
    assert.equal((margin - LAYER_MARGIN) % 8, 0);
    for (const offsetX of offsets(W)) {
      assert.ok(offsetX - margin <= 0, `W ${W}: starts at ${offsetX - margin}`);
      assert.ok(offsetX + WORLD_W + margin >= W, `W ${W}: ends at ${offsetX + WORLD_W + margin}`);
    }
  }
  assert.equal(groundMargin(2280), LAYER_MARGIN);
});
