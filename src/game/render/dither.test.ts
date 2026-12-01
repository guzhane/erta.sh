import assert from "node:assert/strict";
import test from "node:test";
import { fillTone, inked } from "./dither.ts";
import { CREAM, INK } from "./palette.ts";

// How many pixels of the 8x8 cell at (x0, y0) a tone inks.
function coverage(tone: number, x0 = 0, y0 = 0): number {
  let count = 0;
  for (let y = y0; y < y0 + 8; y++) for (let x = x0; x < x0 + 8; x++) if (inked(x, y, tone)) count++;
  return count;
}

test("tone 0 inks nothing and tone 16 inks everything", () => {
  assert.equal(coverage(0), 0);
  assert.equal(coverage(16), 64);
});

test("each tone step inks four more pixels of every 8x8 cell, wherever the cell is", () => {
  for (let tone = 0; tone <= 16; tone++) {
    assert.equal(coverage(tone), tone * 4, `tone ${tone}`);
    assert.equal(coverage(tone, 8, 24), tone * 4, `tone ${tone}, another cell`);
    // A cell that straddles the pattern's seam, and one left of and above the origin.
    assert.equal(coverage(tone, 5, 3), tone * 4, `tone ${tone}, off the grid`);
    assert.equal(coverage(tone, -13, -6), tone * 4, `tone ${tone}, negative`);
  }
  // Half tones are allowed: 0.5 is two pixels in 64.
  assert.equal(coverage(0.5), 2);
  assert.equal(coverage(2.25), 9);
});

test("a darker tone keeps every pixel a lighter one inked", () => {
  for (let tone = 1; tone <= 16; tone++)
    for (let y = 0; y < 8; y++)
      for (let x = 0; x < 8; x++) if (inked(x, y, tone - 1)) assert.ok(inked(x, y, tone), `${x},${y} at tone ${tone}`);
});

// Every fillRect call as [x, y, color], and a check that each was a single pixel.
function fills(draw: (ctx: CanvasRenderingContext2D) => void): [number, number, string][] {
  const calls: [number, number, string][] = [];
  const ctx = {
    fillStyle: "",
    fillRect(x: number, y: number, w: number, h: number) {
      assert.deepEqual([w, h], [1, 1]);
      calls.push([x, y, this.fillStyle]);
    },
  };
  draw(ctx as unknown as CanvasRenderingContext2D);
  return calls;
}

test("fillTone paints every pixel of the rectangle once, ink or cream, in the tone asked for", () => {
  for (const tone of [0, 3, 8, 13, 16]) {
    const calls = fills((ctx) => fillTone(ctx, 5, 9, 16, 8, () => tone));
    assert.equal(calls.length, 16 * 8);
    assert.equal(new Set(calls.map(([x, y]) => `${x},${y}`)).size, 16 * 8, "no pixel twice");
    for (const [x, y, color] of calls) {
      assert.ok(x >= 5 && x < 21 && y >= 9 && y < 17, `${x},${y} is inside`);
      assert.equal(color, inked(x, y, tone) ? INK : CREAM);
    }
    assert.equal(calls.filter(([, , color]) => color === INK).length, tone * 8, `tone ${tone} covers ${tone}/16`);
  }
});

test("fillTone asks for the tone at the pixel's own coordinates, so it can change across the rectangle", () => {
  const calls = fills((ctx) => fillTone(ctx, 0, 0, 16, 8, (x) => (x < 8 ? 0 : 16)));
  for (const [x, , color] of calls) assert.equal(color, x < 8 ? CREAM : INK);
});

test("fillTone's offset moves the pattern, not the rectangle", () => {
  const plain = fills((ctx) => fillTone(ctx, 0, 0, 8, 8, () => 5));
  // The same rectangle 3 right and 2 down, with the pattern carried along: the same picture.
  const moved = fills((ctx) => fillTone(ctx, 3, 2, 8, 8, () => 5, -3, -2));
  assert.deepEqual(
    moved.map(([x, y, color]) => [x - 3, y - 2, color]),
    plain,
  );
  // Without the offset the pattern stays on the canvas grid, so the picture differs.
  const unanchored = fills((ctx) => fillTone(ctx, 3, 2, 8, 8, () => 5));
  assert.notDeepEqual(
    unanchored.map(([x, y, color]) => [x - 3, y - 2, color]),
    plain,
  );
});

test("an empty rectangle paints nothing", () => {
  assert.equal(fills((ctx) => fillTone(ctx, 0, 0, 0, 5, () => 8)).length, 0);
  assert.equal(fills((ctx) => fillTone(ctx, 0, 0, 5, -2, () => 8)).length, 0);
});
