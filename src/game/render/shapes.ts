// The few shapes the procedural art is built from. All of them paint whole pixels with fillRect, in ink and cream.

import { CREAM, cream, INK, ink, resolveColor } from "./palette.ts";

type Ctx = CanvasRenderingContext2D;

export function rect(ctx: Ctx, color: string, x: number, y: number, w: number, h: number) {
  ctx.fillStyle = resolveColor(color);
  ctx.fillRect(x, y, w, h);
}

/** An ink outline with a cream inside. */
export function box(ctx: Ctx, x: number, y: number, w: number, h: number) {
  rect(ctx, INK, x, y, w, h);
  rect(ctx, CREAM, x + 1, y + 1, w - 2, h - 2);
}

/** Visits every pixel of a filled ellipse, row by row. `half` is how far that row reaches either side of cx. */
export function ellipse(cx: number, cy: number, rx: number, ry: number, visit: (x: number, y: number, half: number) => void) {
  for (let dy = -ry; dy <= ry; dy++) {
    const half = Math.round(rx * Math.sqrt(1 - (dy / ry) ** 2));
    for (let dx = -half; dx <= half; dx++) visit(cx + dx, cy + dy, half);
  }
}

/**
 * One column of a ridge line, in the current fill: the pixel at (x, y), joined to the next column's height `next`
 * where the line steps by more than a row, so a steep face stays one line.
 */
export function ridgePixel(ctx: Ctx, x: number, y: number, next: number) {
  ctx.fillRect(x, y, 1, 1);
  if (Math.abs(next - y) > 1) ctx.fillRect(x, Math.min(y, next), 1, Math.abs(next - y));
}

/**
 * Paints the shape `inside` describes, looking at the pixels from (x0, y0) to (x1, y1): its edge in ink, and the
 * rest in ink where `inkAt` says so and cream elsewhere (so nothing shows through it).
 */
export function outlined(
  ctx: Ctx,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  inside: (x: number, y: number) => boolean,
  inkAt: (x: number, y: number) => boolean,
) {
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      if (!inside(x, y)) continue;
      const edge = !inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1);
      ctx.fillStyle = edge || inkAt(x, y) ? ink() : cream();
      ctx.fillRect(x, y, 1, 1);
    }
}
