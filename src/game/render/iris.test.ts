import assert from "node:assert/strict";
import test from "node:test";
import { drawIris } from "./iris.ts";

function paint(W: number, H: number, cx: number, cy: number, openness: number) {
  const rects: [number, number, number, number][] = [];
  const ctx = { fillStyle: "", fillRect: (x: number, y: number, w: number, h: number) => rects.push([x, y, w, h]) };
  drawIris(ctx as unknown as CanvasRenderingContext2D, W, H, cx, cy, openness);
  return rects;
}

test("drawIris paints nothing when fully open and everything when closed", () => {
  assert.equal(paint(10, 10, 5, 5, 1).length, 0);
  const rects = paint(10, 6, 5, 3, 0);
  assert.equal(rects.length, 6);
  for (const [x, , w] of rects) assert.deepEqual([x, w], [0, 10]);
});

test("drawIris stays inside tiny screens, with whole, positive spans", () => {
  for (const [W, H] of [
    [1, 1],
    [2, 3],
    [5, 2],
  ]) {
    for (const openness of [0, 1 / 6, 0.5, 5 / 6]) {
      for (const [cx, cy] of [
        [0, 0],
        [W / 2, H / 2],
        [W + 3, H + 3],
        [-4, -4],
      ]) {
        for (const [x, y, w, h] of paint(W, H, cx, cy, openness)) {
          assert.ok([x, y, w, h].every(Number.isInteger), `${W}x${H} @${openness}`);
          assert.ok(w > 0 && h === 1 && x >= 0 && x + w <= W && y >= 0 && y < H, `${W}x${H} @${openness} (${x},${y},${w})`);
        }
      }
    }
  }
});
