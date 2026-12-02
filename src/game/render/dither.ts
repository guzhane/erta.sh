// Ordered dithering: "gray" tones made from ink and cream pixels only.

import { createCanvas } from "./canvas.ts";
import { cream, ink } from "./palette.ts";

// 8x8 Bayer matrix, values 0..63. Tone t (0..64) inks a pixel when its threshold is below t,
// so tone 0 is all cream, 64 all ink, and small tones give a faint, even scatter of dots.
const BAYER8 = (() => {
  const m = [[0]];
  let size = 1;
  let out = m;
  while (size < 8) {
    const next: number[][] = Array.from({ length: size * 2 }, () => Array(size * 2).fill(0));
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const v = out[y][x] * 4;
        next[y][x] = v;
        next[y][x + size] = v + 2;
        next[y + size][x] = v + 3;
        next[y + size][x + size] = v + 1;
      }
    out = next;
    size *= 2;
  }
  return out;
})();

// Tone on a 0..16 scale (matching a 4x4 matrix), finer steps allowed: 0.5 is half of tone 1.
export function inked(x: number, y: number, tone16: number): boolean {
  return BAYER8[y & 7][x & 7] < tone16 * 4;
}

// Paints a rectangle in a tone. `ox`/`oy` anchor the pattern, so it moves with whatever it's painted on.
export function fillTone(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  w: number,
  h: number,
  tone16: (x: number, y: number) => number,
  ox = 0,
  oy = 0,
) {
  for (let y = y0; y < y0 + h; y++)
    for (let x = x0; x < x0 + w; x++) {
      ctx.fillStyle = inked(x + ox, y + oy, tone16(x, y)) ? ink() : cream();
      ctx.fillRect(x, y, 1, 1);
    }
}

// The widest tile fillToneRows builds before it starts stamping it.
const TILE_W = 256;

/**
 * fillTone for a tone that changes only from row to row. The dither then repeats every 8 px across, so 8 columns are
 * dithered, doubled up into a tile and stamped along the rectangle: the same pixels as fillTone, in a fraction of the
 * calls (a phone's office backdrop is 120,000 pixels).
 */
export function fillToneRows(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  w: number,
  h: number,
  tone16: (y: number) => number,
) {
  if (w <= 0 || h <= 0) return;
  const tileW = Math.min(TILE_W, Math.ceil(w / 8) * 8);
  const tile = createCanvas(tileW, h);
  // The tile's own (0, 0) is the rectangle's (x0, y0), so the pattern keeps its place on the canvas.
  fillTone(tile.ctx, 0, 0, 8, h, (_x, y) => tone16(y + y0), x0, y0);
  for (let done = 8; done < tileW; done *= 2) tile.ctx.drawImage(tile.canvas, 0, 0, done, h, done, 0, done, h);
  for (let x = 0; x < w; x += tileW) {
    const part = Math.min(tileW, w - x);
    ctx.drawImage(tile.canvas, 0, 0, part, h, x0 + x, y0, part, h);
  }
}
