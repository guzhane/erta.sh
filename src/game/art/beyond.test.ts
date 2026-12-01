import assert from "node:assert/strict";
import test from "node:test";
import { GROUND_Y, WORLD_W } from "../levels/outside.ts";
import { drawThicketBeyond, drawWallBeyond } from "./beyond.ts";
import { drawForestEnd, drawLeftWall } from "./boundaries.ts";

// Records the pixels painted by fillRect.
function painted(draw: (ctx: CanvasRenderingContext2D) => void): Set<string> {
  const pixels = new Set<string>();
  const ctx = {
    fillStyle: "",
    fillRect(x: number, y: number, w: number, h: number) {
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) pixels.add(`${x + i},${y + j}`);
    },
  };
  draw(ctx as unknown as CanvasRenderingContext2D);
  return pixels;
}

test("the wall runs on to the left for as far as asked, under one capstone, and stays left of the world", () => {
  for (const reach of [16, 104, 880]) {
    const beyond = painted((ctx) => drawWallBeyond(ctx, 0, GROUND_Y, reach));
    const pixels = new Set([...beyond, ...painted((ctx) => drawLeftWall(ctx, 0, GROUND_Y))]);
    for (let x = -reach; x < 0; x++) {
      assert.ok(pixels.has(`${x},${GROUND_Y - 45}`), `capstone at ${x}`);
      // Every course has a stone here: its top edge.
      for (let r = 0; r < 6; r++) assert.ok(pixels.has(`${x},${GROUND_Y - (r + 1) * 7}`), `course ${r} at ${x}`);
    }
    const coords = [...beyond].map((p) => p.split(",").map(Number));
    assert.ok(Math.max(...coords.map(([x]) => x)) <= 0, "does not paint over the world's own wall");
    // Like the world's own wall, the bottom course's lower edge is the ground line itself.
    assert.equal(Math.max(...coords.map(([, y]) => y)), GROUND_Y);
  }
});

test("the thicket runs on from the world's own to the edge asked for, with no gap", () => {
  for (const to of [WORLD_W + 16, WORLD_W + 104, WORLD_W + 880]) {
    const pixels = painted((ctx) => {
      drawThicketBeyond(ctx, 0, GROUND_Y, to);
      drawForestEnd(ctx, 0, GROUND_Y);
    });
    // Brambles low and at head height in every column past the world's edge.
    for (let x = WORLD_W; x < to; x++) {
      assert.ok(pixels.has(`${x},${GROUND_Y - 9}`), `foot at ${x}`);
      assert.ok(pixels.has(`${x},${GROUND_Y - 30}`), `middle at ${x}`);
    }
    const ys = [...pixels].map((p) => Number(p.split(",")[1]));
    assert.ok(Math.max(...ys) < GROUND_Y, "stands on the ground line");
  }
});
