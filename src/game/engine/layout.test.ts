import assert from "node:assert/strict";
import test from "node:test";

import { LEVELS } from "../levels/scenes.ts";
import { GROUND_SCREEN_RATIO, GROUND_SCREEN_RATIO_TALL, groundLine, layoutFor, MIN_VIEW_H, MIN_VIEW_W } from "./layout.ts";

const street = LEVELS.outside;
const office = LEVELS.office;

// Window sizes in device pixels (CSS size times the pixel ratio).
const SCREENS: [name: string, w: number, h: number][] = [
  ["small phone", 640, 1136],
  ["phone", 1170, 2532],
  ["phone landscape", 2532, 1170],
  ["tablet", 1536, 2048],
  ["laptop", 1440, 900],
  ["short wide window", 1280, 390],
  ["full HD", 1920, 1080],
  ["QHD", 2560, 1440],
  ["ultrawide", 3440, 1440],
];

test("the scale is a whole number and the canvas covers the window", () => {
  for (const [name, w, h] of SCREENS)
    for (const scene of [street, office]) {
      const { scale, W, H } = layoutFor(scene, w, h);
      assert.ok(Number.isInteger(scale) && scale >= 1, name);
      assert.ok(W * scale >= w && (W - 1) * scale < w, name);
      assert.ok(H * scale >= h && (H - 1) * scale < h, name);
    }
});

test("the street shows at least 160 by 200 art pixels on every screen that has them", () => {
  for (const [name, w, h] of SCREENS) {
    const { W, H } = layoutFor(street, w, h);
    assert.ok(W >= MIN_VIEW_W, `${name}: ${W} wide`);
    assert.ok(H >= MIN_VIEW_H, `${name}: ${H} tall`);
  }
  // The scale is the largest that keeps both: one more would cut into the minimum view.
  const { scale } = layoutFor(street, 1170, 2532);
  assert.equal(scale, 7);
  assert.ok(1170 / (scale + 1) < MIN_VIEW_W);
});

test("a window smaller than the minimum view is drawn at scale 1", () => {
  assert.deepEqual(layoutFor(street, 120, 150), { scale: 1, W: 120, H: 150, artY: 150 - street.worldH });
});

test("the office is scaled down until the whole room fits across", () => {
  for (const [name, w, h] of SCREENS) {
    const { W, scale } = layoutFor(office, w, h);
    assert.ok(W >= office.worldW, `${name}: ${W} wide`);
    assert.ok(scale <= layoutFor(street, w, h).scale, name);
  }
  // A phone in portrait: the street is at 7, the 220 px room needs 5.
  assert.equal(layoutFor(office, 1170, 2532).scale, 5);
});

test("on a screen shorter than the world the bottom of the world sits at the bottom of the screen", () => {
  for (const [w, h] of [
    [1440, 900],
    [2532, 1170],
    [1920, 1080],
    [3440, 1440],
  ]) {
    const layout = layoutFor(street, w, h);
    assert.ok(layout.H <= street.worldH);
    assert.equal(layout.artY, layout.H - street.worldH);
  }
});

test("on a tall landscape screen the ground line sits at 76% of the height", () => {
  for (const [w, h] of [
    [1280, 390],
    [1366, 768],
    [1440, 790],
  ]) {
    const layout = layoutFor(street, w, h);
    assert.equal(groundLine(street, layout), Math.round(layout.H * GROUND_SCREEN_RATIO));
  }
});

test("on a portrait phone the ground line sits at 66% of the height", () => {
  for (const [w, h] of [
    [640, 1136],
    [1170, 2532],
  ]) {
    const layout = layoutFor(street, w, h);
    assert.ok(layout.H > layout.W * 1.6);
    assert.equal(groundLine(street, layout), Math.round(layout.H * GROUND_SCREEN_RATIO_TALL));
  }
});
