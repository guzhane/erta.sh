// The two ends of the level: a dry-stone wall on the left, and on the right a bank with rocks and a
// mooring post, with open water beyond it (the ground itself ends at SHORE_X, see createGround).

import { ROCKS_START, SHORE_X, WALL_END } from "../levels/outside.ts";
import { inked } from "../render/dither.ts";
import { CREAM, INK } from "../render/palette.ts";

function stone(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  ctx.fillStyle = INK;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = CREAM;
  ctx.fillRect(x + 1, y + 1, w - 2, h - 2);
}

// x is world x = 0 on screen. A wall WALL_END wide and six courses high, with a capstone.
export function drawLeftWall(ctx: CanvasRenderingContext2D, x: number, groundY: number) {
  for (let r = 0; r < 6; r++) {
    const y = groundY - (r + 1) * 7;
    const shift = r % 2 ? 0 : 6;
    for (let sx = x - 12 + shift; sx < x + WALL_END; sx += 12) stone(ctx, sx, y, 13, 8);
  }
  ctx.fillStyle = INK;
  ctx.fillRect(x, groundY - 45, WALL_END + 1, 3);
}

// A boulder standing on groundY: a pixel-stepped dome with a slightly uneven outline, a shaded right side
// (light comes from the left) and a couple of cracks.
function boulder(ctx: CanvasRenderingContext2D, cx: number, groundY: number, w: number, h: number) {
  const top = groundY - h;
  const edges: [number, number][] = [];
  for (let i = 0; i < h; i++) {
    const t = (i + 0.5) / h;
    const half = (w / 2) * Math.sqrt(1 - (1 - t) ** 2);
    const bump = ((i * 5 + w) % 3) - 1;
    edges.push([Math.round(cx - half) - (i > 1 && i < h - 1 ? (i + w) % 2 : 0), Math.round(cx + half) + bump]);
  }
  ctx.fillStyle = INK;
  edges.forEach(([l, r], i) => {
    ctx.fillRect(l, top + i, r - l + 1, 1);
  });
  for (let i = 1; i < h - 1; i++) {
    const l = Math.max(edges[i][0], edges[i - 1][0]) + 1;
    const r = Math.min(edges[i][1], edges[i - 1][1]) - 1;
    for (let px = l; px <= r; px++) {
      ctx.fillStyle = px > r - Math.max(2, Math.round(w / 4)) && inked(px, top + i, 5) ? INK : CREAM;
      ctx.fillRect(px, top + i, 1, 1);
    }
  }
  // Cracks: a short diagonal and a dot on the lit side.
  ctx.fillStyle = INK;
  const mid = Math.round(cx - w / 5);
  ctx.fillRect(mid, top + Math.round(h / 3), 1, 1);
  ctx.fillRect(mid + 1, top + Math.round(h / 3) + 1, 1, 1);
  ctx.fillRect(mid + 1, top + Math.round(h / 3) + 2, 1, 1);
  ctx.fillRect(mid - 2, top + Math.round(h / 2) + 2, 1, 1);
}

// x is world x = 0 on screen.
export function drawShore(ctx: CanvasRenderingContext2D, x: number, groundY: number) {
  // Boulders, back to front: [world x of the centre, width, height].
  const rocks: [number, number, number][] = [
    [ROCKS_START + 16, 22, 18],
    [ROCKS_START + 29, 15, 12],
    [ROCKS_START + 6, 14, 9],
    [ROCKS_START + 24, 13, 8],
  ];
  for (const [wx, w, h] of rocks) boulder(ctx, x + wx, groundY, w, h);
  // Mooring post with a rope ring, on the edge of the bank.
  const post = x + SHORE_X - 3;
  ctx.fillStyle = INK;
  ctx.fillRect(post, groundY - 22, 4, 22);
  ctx.fillRect(post - 1, groundY - 24, 6, 3);
  ctx.fillStyle = CREAM;
  ctx.fillRect(post + 1, groundY - 15, 2, 2);
  drawJetty(ctx, x, groundY);
}

// A short jetty past the bank, running out over the bay to a lantern: the walk ends at open water.
// x is world x = 0 on screen.
export function drawJetty(ctx: CanvasRenderingContext2D, x: number, groundY: number) {
  const start = x + SHORE_X + 2;
  const length = 44;
  ctx.fillStyle = INK;
  // Piles under the deck, then the deck and a plank joint every few pixels.
  for (const px of [start + 4, start + 18, start + 32]) ctx.fillRect(px, groundY + 2, 3, 14);
  ctx.fillRect(start, groundY - 1, length, 3);
  ctx.fillStyle = CREAM;
  for (let px = start + 6; px < start + length; px += 8) ctx.fillRect(px, groundY, 1, 1);
  // Lantern post at the far end.
  ctx.fillStyle = INK;
  ctx.fillRect(start + length - 4, groundY - 20, 2, 19);
  ctx.fillRect(start + length - 7, groundY - 28, 8, 8);
  ctx.fillStyle = CREAM;
  ctx.fillRect(start + length - 5, groundY - 26, 4, 4);
}
