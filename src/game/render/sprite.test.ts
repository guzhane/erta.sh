import assert from "node:assert/strict";
import test from "node:test";
import { paintSprite, paletteColor, thinHalo } from "./sprite.ts";

test("paletteColor returns the key's color and throws on a key the palette lacks", () => {
  const palette = { K: "#1b1b1b", e: "#f2ead8" };
  assert.equal(paletteColor(palette, "e"), "#f2ead8");
  assert.throws(() => paletteColor(palette, "x"), /Sprite key "x"/);
  assert.throws(() => paletteColor(palette, "toString"), /not in the palette/);
});

// The last color painted at each pixel.
function painted(draw: (ctx: CanvasRenderingContext2D) => void): Map<string, string> {
  const pixels = new Map<string, string>();
  const ctx = {
    fillStyle: "",
    fillRect(x: number, y: number, w: number, h: number) {
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) pixels.set(`${x + i},${y + j}`, this.fillStyle);
    },
  };
  draw(ctx as unknown as CanvasRenderingContext2D);
  return pixels;
}

const ROWS = ["K.", "eK"];
const PALETTE = { K: "ink", e: "cream" };

test("paintSprite paints every key but '.' in its palette color", () => {
  const pixels = painted((ctx) => paintSprite(ctx, ROWS, PALETTE));
  assert.deepEqual(Object.fromEntries(pixels), { "0,0": "ink", "0,1": "cream", "1,1": "ink" });
});

test("a thin halo rims the sides and the top of the sprite, never the row under it", () => {
  const pixels = painted((ctx) => paintSprite(ctx, ROWS, PALETTE, thinHalo("halo")));
  // The sprite sits one pixel in and one down; the halo fills the transparent corner and the cells round it.
  assert.deepEqual(Object.fromEntries([...pixels].sort()), {
    "0,1": "halo",
    "0,2": "halo",
    "1,0": "halo",
    "1,1": "ink",
    "1,2": "cream",
    "2,1": "halo",
    "2,2": "ink",
    "3,2": "halo",
  });
  assert.ok(![...pixels.keys()].some((key) => key.endsWith(",3")), "nothing under the sprite");
});
