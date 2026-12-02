// The scene-change wipe: an ink screen with a round hole that shrinks to nothing and opens again.
// Ink only, whole pixels, no fade: every row is one solid span on each side of the hole.

import { ink } from "./palette.ts";

/** Paints ink over everything but a circle of `openness` (0 to 1) of the way out to the farthest corner. */
export function drawIris(ctx: CanvasRenderingContext2D, W: number, H: number, cx: number, cy: number, openness: number) {
  if (openness >= 1) return;
  const cxr = Math.round(cx);
  const cyr = Math.round(cy);
  const reach = Math.max(cxr, W - cxr) ** 2 + Math.max(cyr, H - cyr) ** 2;
  const radius = Math.sqrt(reach) * openness;
  ctx.fillStyle = ink();
  for (let y = 0; y < H; y++) {
    const dy = y - cyr;
    const span = radius * radius - dy * dy;
    if (openness <= 0 || span < 0) {
      ctx.fillRect(0, y, W, 1);
      continue;
    }
    const half = Math.floor(Math.sqrt(span));
    // Clamped, so a center off the screen edge never paints past it.
    if (cxr - half > 0) ctx.fillRect(0, y, Math.min(W, cxr - half), 1);
    if (cxr + half + 1 < W) ctx.fillRect(Math.max(0, cxr + half + 1), y, W - Math.max(0, cxr + half + 1), 1);
  }
}
