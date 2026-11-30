import assert from "node:assert/strict";
import test from "node:test";

import { drawSignpost, signpostBounds } from "./signpost.ts";

test("signpostBounds covers exactly the boards that drawSignpost paints (post excluded)", () => {
  const rects: { x: number; y: number; w: number; h: number; style: string }[] = [];
  let style = "";
  const ctx = {
    set fillStyle(value: string) {
      style = value;
    },
    fillRect(x: number, y: number, w: number, h: number) {
      rects.push({ x, y, w, h, style });
    },
  } as unknown as CanvasRenderingContext2D;
  drawSignpost(ctx, 100, 200, "WORK", "OFFICE");
  // Everything except the 3-wide post and its knots: the first rect is the post, the next two the knots.
  const boards = rects.slice(3);
  const drawn = {
    left: Math.min(...boards.map((r) => r.x)),
    top: Math.min(...boards.map((r) => r.y)),
    right: Math.max(...boards.map((r) => r.x + r.w)),
    bottom: Math.max(...boards.map((r) => r.y + r.h)),
  };
  assert.deepEqual(signpostBounds(100, 200, "WORK", "OFFICE"), drawn);
});
