// Turns a pixel-grid sprite (one string per row, one palette key per pixel, '.' = transparent)
// into a canvas that can be drawn with drawImage.

import { createCanvas } from "./canvas.ts";

/** The color a sprite key stands for. Throws on a key the palette lacks, so a typo in a grid cannot paint quietly. */
export function paletteColor(palette: Record<string, string>, key: string): string {
  if (!Object.hasOwn(palette, key)) {
    throw new Error(`Sprite key "${key}" is not in the palette (${Object.keys(palette).join("")})`);
  }
  return palette[key];
}

export function spriteToCanvas(rows: string[], palette: Record<string, string>): HTMLCanvasElement {
  const { canvas, ctx } = createCanvas(Math.max(...rows.map((r) => r.length)), rows.length);
  rows.forEach((row, y) => {
    [...row].forEach((ch, x) => {
      if (ch === ".") return;
      ctx.fillStyle = paletteColor(palette, ch);
      ctx.fillRect(x, y, 1, 1);
    });
  });
  return canvas;
}

/**
 * Like spriteToCanvas, with a one pixel `halo` around the sides and the top of the sprite (not under it, so it never
 * nicks the ground line). The canvas is 2 wider and 1 taller; draw it one pixel left of and above the plain sprite.
 */
export function spriteToCanvasWithHalo(rows: string[], palette: Record<string, string>, halo: string): HTMLCanvasElement {
  const width = Math.max(...rows.map((r) => r.length));
  const { canvas, ctx } = createCanvas(width + 2, rows.length + 1);
  ctx.fillStyle = halo;
  rows.forEach((row, y) => {
    [...row].forEach((ch, x) => {
      if (ch === ".") return;
      for (const [dx, dy] of [
        [-1, 0],
        [1, 0],
        [0, -1],
      ])
        ctx.fillRect(x + 1 + dx, y + 1 + dy, 1, 1);
    });
  });
  rows.forEach((row, y) => {
    [...row].forEach((ch, x) => {
      if (ch === ".") return;
      ctx.fillStyle = paletteColor(palette, ch);
      ctx.fillRect(x + 1, y + 1, 1, 1);
    });
  });
  return canvas;
}
