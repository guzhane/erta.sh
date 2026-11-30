// Ordered dithering: "gray" tones made from ink and cream pixels only.

import { CREAM, INK } from "./palette.ts";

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
      ctx.fillStyle = inked(x + ox, y + oy, tone16(x, y)) ? INK : CREAM;
      ctx.fillRect(x, y, 1, 1);
    }
}
