import assert from "node:assert/strict";
import test from "node:test";
import { END_START, GROUND_Y, PLAY_MAX, WORLD_W } from "../levels/outside.ts";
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

test("the forest end starts beyond where the hero can stand and fills the world to its right edge", () => {
  const pixels = [...painted((ctx) => drawForestEnd(ctx, 0, GROUND_Y))].map((p) => p.split(",").map(Number));
  assert.ok(pixels.length > 500);
  const xs = pixels.map(([x]) => x);
  assert.ok(Math.min(...xs) > PLAY_MAX + 8, "clear of the hero");
  assert.ok(Math.min(...xs) >= END_START - 4);
  assert.ok(Math.max(...xs) >= WORLD_W, "no gap before the world's edge");
  const ys = pixels.map(([, y]) => y);
  assert.ok(Math.max(...ys) < GROUND_Y, "stands on the ground line");
});

test("the left wall's capstone covers its top course", () => {
  const pixels = [...painted((ctx) => drawLeftWall(ctx, 0, GROUND_Y))].map((p) => p.split(",").map(Number));
  const right = (rows: (y: number) => boolean) => Math.max(...pixels.filter(([, y]) => rows(y)).map(([x]) => x));
  const cap = right((y) => y < GROUND_Y - 42);
  assert.equal(
    cap,
    right((y) => y >= GROUND_Y - 42 && y < GROUND_Y - 35),
    "as wide as the top course",
  );
  assert.equal(
    cap,
    right(() => true),
    "nothing sticks out past it",
  );
  assert.ok(Math.max(...pixels.map(([, y]) => y)) <= GROUND_Y);
});
