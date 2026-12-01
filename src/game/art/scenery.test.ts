import assert from "node:assert/strict";
import test from "node:test";

import { cameraForPlayer } from "../engine/movement.ts";
import { GROUND_Y, PINE_CROWN, PINES, pineSpan, WORLD_W } from "../levels/outside.ts";
import { groundMargin, LAYER_MARGIN, layerLead, layerWidth, layerX, MAX_VIEW_W, pine, worldXOf } from "./scenery.ts";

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

test("layerX and worldXOf are each other's inverse, to the pixel layerX rounds to", () => {
  for (const speed of [0.25, 0.5, 1])
    for (let worldX = -200; worldX <= WORLD_W + 200; worldX += 7) {
      const lx = layerX(worldX, speed);
      assert.ok(Number.isInteger(lx));
      // Rounding to a layer pixel moves the world x it stands for by at most half a pixel over the speed.
      assert.ok(Math.abs(worldXOf(lx, speed) - worldX) <= 0.5 / speed, `speed ${speed}, world x ${worldX}`);
      assert.equal(layerX(worldXOf(lx, speed), speed), lx);
    }
  // At speed 1 a layer is the world, LAYER_MARGIN further right.
  assert.equal(layerX(0, 1), LAYER_MARGIN);
  assert.equal(worldXOf(LAYER_MARGIN + 450, 1), 450);
});

test("something placed with layerX is on screen at its world x when the camera is centred there, on a 400 px screen", () => {
  const W = 400;
  for (const speed of [0.25, 0.5])
    for (const worldX of [450, 700, 900]) {
      const viewX = worldX - W / 2;
      // As scenes/outside.ts draws a layer: layer x L lands on screen x L - LAYER_MARGIN - viewX * speed.
      const screenX = layerX(worldX, speed) - LAYER_MARGIN - viewX * speed;
      assert.ok(Math.abs(screenX - W / 2) <= 0.5, `speed ${speed}, world x ${worldX}: ${screenX}`);
    }
});

// The columns and rows pine() paints or cuts out.
function pineExtent(x: number, height: number, lean: number) {
  const box = { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity };
  const mark = (px: number, py: number, w: number, h: number) => {
    box.left = Math.min(box.left, px);
    box.right = Math.max(box.right, px + w - 1);
    box.top = Math.min(box.top, py);
    box.bottom = Math.max(box.bottom, py + h - 1);
  };
  pine({ fillStyle: "", fillRect: mark, clearRect: mark } as unknown as CanvasRenderingContext2D, x, height, lean);
  return box;
}

test("a pine's crown reaches exactly PINE_CROWN either side of the trunk's top, so pineSpan covers what is drawn", () => {
  for (const tree of PINES) {
    const drawn = pineExtent(tree.x, tree.height, tree.lean);
    const span = pineSpan(tree);
    const top = tree.x + tree.lean * 10;
    assert.ok(Number.isInteger(top), `pine at ${tree.x}: the lean keeps the crown on whole pixels`);
    assert.equal(drawn.left, top - PINE_CROWN.left, `pine at ${tree.x}, left`);
    assert.equal(drawn.right, top + PINE_CROWN.right, `pine at ${tree.x}, right`);
    assert.ok(drawn.left >= span.left && drawn.right <= span.right, `pine at ${tree.x} stays inside its span`);
    // The trunk's foot is on the ground line and the crown's top a few rows above the height asked for.
    assert.equal(drawn.bottom, GROUND_Y);
    assert.equal(drawn.top, GROUND_Y - tree.height - 7);
    assert.ok(drawn.top > 0, `pine at ${tree.x} fits under the top of the world`);
  }
});
