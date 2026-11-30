// Turns a pixel-grid sprite (one string per row, one palette key per pixel, '.' = transparent)
// into a canvas that can be drawn with drawImage.

import { createCanvas } from "./canvas.ts";

export function spriteToCanvas(rows: string[], palette: Record<string, string>): HTMLCanvasElement {
  const { canvas, ctx } = createCanvas(Math.max(...rows.map((r) => r.length)), rows.length);
  rows.forEach((row, y) => {
    [...row].forEach((ch, x) => {
      if (ch === ".") return;
      ctx.fillStyle = palette[ch];
      ctx.fillRect(x, y, 1, 1);
    });
  });
  return canvas;
}
