import assert from "node:assert/strict";
import test from "node:test";

import { LEVELS } from "../levels/scenes.ts";
import {
  GROUND_SCREEN_RATIO,
  GROUND_SCREEN_RATIO_TALL,
  groundLine,
  groundRatio,
  layoutFor,
  MIN_VIEW_H,
  MIN_VIEW_W,
  outgrows,
  resizeWork,
  resolutionQuery,
  TOUCH_BAND_MIN,
} from "./layout.ts";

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

test("the street shows at least MIN_VIEW_W by MIN_VIEW_H art pixels on every screen that has them", () => {
  assert.deepEqual([MIN_VIEW_W, MIN_VIEW_H], [140, 140]);
  for (const [name, w, h] of SCREENS) {
    const { W, H } = layoutFor(street, w, h);
    assert.ok(W >= MIN_VIEW_W, `${name}: ${W} wide`);
    assert.ok(H >= MIN_VIEW_H, `${name}: ${H} tall`);
  }
  // The scale is the largest that keeps both: one more would cut into the minimum view.
  const { scale } = layoutFor(street, 1170, 2532);
  assert.equal(scale, 8);
  assert.ok(1170 / (scale + 1) < MIN_VIEW_W);
});

test("the street's scale at the sizes it was picked on (device pixels)", () => {
  const expected: [name: string, w: number, h: number, street: number, office: number][] = [
    ["laptop", 1440, 900, 6, 6],
    ["full HD", 1920, 1080, 7, 7],
    ["QHD", 2560, 1440, 10, 10],
    ["phone 390x844@3", 1170, 2532, 8, 5],
    ["phone landscape 844x390@3", 2532, 1170, 8, 8],
    ["small phone 320x568@2", 640, 1136, 4, 2],
    ["tablet 820x1180@2", 1640, 2360, 11, 7],
    ["short wide window", 1280, 390, 2, 2],
  ];
  for (const [name, w, h, streetScale, officeScale] of expected) {
    assert.equal(layoutFor(street, w, h).scale, streetScale, `${name}: street`);
    assert.equal(layoutFor(office, w, h).scale, officeScale, `${name}: office`);
  }
});

test("a desktop shows the hero on the tallest roof, with room above him for a speech bubble", () => {
  // The Reyz roof is the highest you can stand: 73 rows over the ground, and the hero is 31 rows tall.
  const roof = street.groundY - Math.min(...street.platforms.map((p) => p.y));
  assert.equal(roof, 73);
  for (const [w, h] of [
    [1440, 900],
    [1920, 1080],
    [2560, 1440],
  ]) {
    const layout = layoutFor(street, w, h);
    const rowsAbove = groundLine(street, layout);
    // Miso's bubble (two short lines under her name, about 110 CSS px with its tail) needs that much over his head.
    assert.ok((rowsAbove - roof - 31) * layout.scale >= 110, `${w}x${h}: ${rowsAbove} rows over the ground`);
  }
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
  // A phone in portrait: the street is at 8, the 220 px room needs 5.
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
  // At a scale above 1 a landscape screen is never taller than the world (235 rows) now: only a very short window is.
  for (const [w, h] of [
    [1280, 260],
    [1000, 270],
    [800, 279],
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

test("the ground ratio blends from 76% to 66% as the screen turns from wide to tall", () => {
  assert.equal(groundRatio(360, 225), GROUND_SCREEN_RATIO);
  assert.equal(groundRatio(200, 280), GROUND_SCREEN_RATIO);
  assert.equal(groundRatio(200, 320), GROUND_SCREEN_RATIO_TALL);
  assert.equal(groundRatio(168, 362), GROUND_SCREEN_RATIO_TALL);
  const middle = groundRatio(200, 300);
  assert.ok(middle < GROUND_SCREEN_RATIO && middle > GROUND_SCREEN_RATIO_TALL);
});

test("the world's top is cut off by no more rows than the screen and the world differ in height", () => {
  // One row taller than the world: nothing may jump (it used to move the ground up 36 rows).
  const at = layoutFor(street, 1000, street.worldH);
  const above = layoutFor(street, 1000, street.worldH + 1);
  assert.deepEqual([at.H, at.artY], [street.worldH, 0]);
  assert.deepEqual([above.H, above.artY], [street.worldH + 1, -1]);
});

test("growing the window a pixel at a time never moves the world by more than one row", () => {
  for (const scene of [street, office])
    for (const w of [320, 640, 800, 1170, 1280, 1440, 1920, 2560, 3440]) {
      let before = layoutFor(scene, w, 200);
      for (let h = 201; h <= 3000; h++) {
        const after = layoutFor(scene, w, h);
        // A new whole-number scale redraws everything at a new size; within one scale the world must not jump.
        if (after.scale === before.scale) {
          const moved = Math.abs(after.artY - before.artY);
          const ground = Math.abs(groundLine(scene, after) - groundLine(scene, before));
          assert.ok(moved <= 1 && ground <= 1, `${scene.id} ${w}x${h}: world moved ${moved}, ground ${ground}`);
        }
        before = after;
      }
    }
});

test("widening the window a pixel at a time never moves the world by more than two rows", () => {
  for (const h of [568, 844, 900, 1136, 2532]) {
    let before = layoutFor(street, 200, h);
    for (let w = 201; w <= 4000; w++) {
      const after = layoutFor(street, w, h);
      if (after.scale === before.scale) {
        const moved = Math.abs(after.artY - before.artY);
        assert.ok(moved <= 2, `${w}x${h}: world moved ${moved}`);
      }
      before = after;
    }
  }
});

test("a window that grew in either direction outgrows the canvas; one that shrank or only moved does not", () => {
  const sized = { w: 800, h: 600 };
  assert.equal(outgrows(sized, 800, 600), false);
  assert.equal(outgrows(sized, 801, 600), true);
  assert.equal(outgrows(sized, 800, 640), true);
  assert.equal(outgrows(sized, 1200, 500), true);
  assert.equal(outgrows(sized, 700, 500), false);
});

test("touch buttons get a ground band at least TOUCH_BAND_MIN tall; screens that have one already keep their layout", () => {
  for (const [w, h, dpr] of [
    [844, 390, 3],
    [667, 375, 2],
    [932, 430, 3],
    [568, 320, 2],
    [390, 844, 3],
    [320, 568, 2],
    [820, 1180, 2],
    [1440, 900, 1],
  ]) {
    const minBand = TOUCH_BAND_MIN * dpr;
    const plain = layoutFor(street, w * dpr, h * dpr);
    const touch = layoutFor(street, w * dpr, h * dpr, minBand);
    const band = (layout: typeof plain) => ((layout.H - groundLine(street, layout)) * layout.scale) / dpr;
    assert.ok(band(touch) >= TOUCH_BAND_MIN, `${w}x${h}@${dpr}: band ${band(touch)} CSS px`);
    assert.equal(touch.scale, plain.scale);
    // Only lifted when needed, and then only as far as needed.
    if (band(plain) >= TOUCH_BAND_MIN) assert.deepEqual(touch, plain, `${w}x${h}@${dpr} changed`);
    else assert.ok(band(touch) < TOUCH_BAND_MIN + plain.scale / dpr, `${w}x${h}@${dpr}: lifted too far`);
  }
  // The office room stays centred: the buttons sit beside it.
  assert.deepEqual(layoutFor(office, 2532, 1170, TOUCH_BAND_MIN * 3), layoutFor(office, 2532, 1170));
});

test("a resize event covers a window that grew past the canvas at once, and that blank canvas is drawn again", () => {
  const sizes = { baked: { w: 1000, h: 700, dpr: 1 }, canvas: { w: 1000, h: 700, dpr: 1 } };
  const none = { canvas: false, bake: false, redraw: false };
  const cover = { canvas: true, bake: false, redraw: true };
  assert.deepEqual(resizeWork(sizes, { w: 1000, h: 760, dpr: 1 }, "event"), cover);
  assert.deepEqual(resizeWork(sizes, { w: 1300, h: 700, dpr: 1 }, "event"), cover);
  // Shrinking leaves the canvas overhanging for now: no work, and a paused loop still draws nothing.
  assert.deepEqual(resizeWork(sizes, { w: 900, h: 600, dpr: 1 }, "event"), none);
  assert.deepEqual(resizeWork(sizes, { w: 1000, h: 700, dpr: 1 }, "event"), none);
  // Measured against the canvas, not the bakes: growing within an already grown canvas needs nothing more.
  const grown = { baked: sizes.baked, canvas: { w: 1300, h: 900, dpr: 1 } };
  assert.deepEqual(resizeWork(grown, { w: 1200, h: 800, dpr: 1 }, "event"), none);
  assert.deepEqual(resizeWork(grown, { w: 1300, h: 950, dpr: 1 }, "event"), cover);
});

test("a settled resize rebuilds whenever the window or the canvas differs from what the scenes were baked for", () => {
  const baked = { w: 1000, h: 700, dpr: 1 };
  const none = { canvas: false, bake: false, redraw: false };
  const rebuild = { canvas: true, bake: true, redraw: true };
  assert.deepEqual(resizeWork({ baked, canvas: baked }, baked, "settled"), none);
  assert.deepEqual(resizeWork({ baked, canvas: baked }, { w: 1300, h: 900, dpr: 1 }, "settled"), rebuild);
  assert.deepEqual(resizeWork({ baked, canvas: baked }, { w: 900, h: 700, dpr: 1 }, "settled"), rebuild);
  assert.deepEqual(resizeWork({ baked, canvas: baked }, { w: 1000, h: 700, dpr: 2 }, "settled"), rebuild);
  // Grown to 1300x900 and back to 1000x700 inside the debounce: the window matches the bakes, but the canvas does not.
  const grown = { w: 1300, h: 900, dpr: 1 };
  assert.deepEqual(resizeWork({ baked, canvas: grown }, baked, "settled"), rebuild);
});

test("the resolution query names the pixel ratio it was made for, in dppx", () => {
  assert.equal(resolutionQuery(1), "(resolution: 1dppx)");
  assert.equal(resolutionQuery(2.625), "(resolution: 2.625dppx)");
});

test("the office room is a box in the middle of the screen", () => {
  const { roomH, roomFloor } = office;
  assert.ok(roomH !== undefined && roomFloor !== undefined);
  for (const [w, h] of [
    [1440, 900],
    [1170, 2532],
    [2532, 1170],
    [1920, 1080],
    [640, 1136],
  ]) {
    const layout = layoutFor(office, w, h);
    const ground = groundLine(office, layout);
    const above = ground - roomH;
    const below = layout.H - ground - roomFloor;
    assert.ok(above >= 0 && Math.abs(above - below) <= 1, `${w}x${h}: ${above} rows above, ${below} below`);
  }
});
