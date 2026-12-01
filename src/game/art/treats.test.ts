import assert from "node:assert/strict";
import test from "node:test";
import { INK, MISO_ORANGE, TREAT_GOLD } from "../render/palette.ts";
import { drawTreats, TREAT_H, TREAT_W, treatBob, treatSprites } from "./treats.ts";

test("treatBob is always 0 with reduced motion and alternates 0/1 in whole pixels otherwise", () => {
  for (const t of [0, 0.25, 0.5, 0.75, 1, 1.49, 1.5, 7.8]) {
    assert.equal(treatBob(t, true), 0);
  }
  assert.equal(treatBob(0, false), 0);
  assert.equal(treatBob(0.49, false), 0);
  assert.equal(treatBob(0.5, false), 1);
  assert.equal(treatBob(0.99, false), 1);
  assert.equal(treatBob(1.0, false), 0);
  assert.equal(treatBob(1.5, false), 1);
});

test("treat sprite is a 7x4 fish biscuit with a closed ink outline around golden-orange pixels", () => {
  assert.equal(treatSprites.grids.length, 1);
  const [grid] = treatSprites.grids;
  assert.equal(grid.length, 4);
  assert.equal(TREAT_H, 4);
  assert.equal(TREAT_W, 7);
  for (const row of grid) assert.equal(row.length, 7);

  assert.deepEqual(treatSprites.palette, { K: INK, b: TREAT_GOLD, o: MISO_ORANGE });
  const joined = grid.join("");
  assert.ok(joined.includes("K") && joined.includes("b") && joined.includes("o"));

  // Every interior golden/orange pixel must be enclosed by non-transparent pixels on all 4 cardinal sides.
  for (let y = 0; y < grid.length; y++) {
    for (let x = 0; x < grid[y].length; x++) {
      if (grid[y][x] !== "b" && grid[y][x] !== "o") continue;
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const nx = x + dx;
        const ny = y + dy;
        assert.ok(nx >= 0 && nx < TREAT_W && ny >= 0 && ny < TREAT_H && grid[ny][nx] !== ".", `open outline at (${x}, ${y})`);
      }
    }
  }
});

test("drawTreats skips found treats and draws unfound treats at whole-pixel coordinates with halo", () => {
  const draws: { width: number; height: number; left: number; top: number }[] = [];
  const noopCtx = { fillStyle: "", fillRect() {} };
  const targetCtx = {
    drawImage(img: { width: number; height: number }, left: number, top: number) {
      draws.push({ width: img.width, height: img.height, left, top });
    },
  } as unknown as CanvasRenderingContext2D;

  const original = globalThis.document;
  Object.assign(globalThis, {
    document: {
      createElement: () => ({
        width: 0,
        height: 0,
        getContext: () => noopCtx,
      }),
    },
  });
  try {
    const spots = [
      { id: "a", x: 100, y: 180, platformId: "p" },
      { id: "b", x: 200, y: 214 },
      { id: "c", x: 300, y: 150, drawY: 148, platformId: "r" },
    ];
    drawTreats(targetCtx, spots, new Set(["a", "c"]), 10, 20, 0.5, false);
    assert.equal(draws.length, 1);
    // Halo adds 1 px on left/right (width 7 -> 9) and 1 px on top (height 4 -> 5); bob = 1 at t = 0.5.
    assert.deepEqual(draws[0], {
      width: 9,
      height: 5,
      left: Math.round(10 + 200 - 7 / 2) - 1,
      top: Math.round(20 + 214 - 1 - 1 - 5),
    });

    draws.length = 0;
    drawTreats(targetCtx, spots, new Set(), 0, 0, 0.5, true);
    assert.equal(draws.length, 3);
    // Reduced motion fixes bob at 0, and drawY overrides the visual baseline when set.
    assert.equal(draws[0].top, Math.round(180 - 1 - 0 - 5));
    assert.equal(draws[1].top, Math.round(214 - 1 - 0 - 5));
    assert.equal(draws[2].top, Math.round(148 - 1 - 0 - 5));
  } finally {
    Object.assign(globalThis, { document: original });
  }
});
