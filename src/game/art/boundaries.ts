// The two ends of the level: a dry-stone wall on the left, and on the right a bank with rocks and a
// mooring post, with open water beyond it (the ground itself ends at SHORE_X, see createGround).

import { ROCKS_START, SHORE_X, WALL_END } from "../levels/outside.ts";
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

// x is world x = 0 on screen.
export function drawShore(ctx: CanvasRenderingContext2D, x: number, groundY: number) {
  const rocks: [number, number, number][] = [
    [ROCKS_START, 11, 9],
    [ROCKS_START + 8, 13, 15],
    [ROCKS_START + 17, 9, 7],
    [SHORE_X - 14, 14, 12],
  ];
  for (const [wx, w, h] of rocks) stone(ctx, x + wx, groundY - h, w, h + 1);
  // Mooring post with a rope ring, on the edge of the bank.
  const post = x + SHORE_X - 3;
  ctx.fillStyle = INK;
  ctx.fillRect(post, groundY - 22, 4, 22);
  ctx.fillRect(post - 1, groundY - 24, 6, 3);
  ctx.fillStyle = CREAM;
  ctx.fillRect(post + 1, groundY - 15, 2, 2);
}
