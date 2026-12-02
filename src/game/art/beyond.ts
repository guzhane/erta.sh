// What lies past the world's two ends. Only a screen wider than the world shows it (the world is centered there): the
// stone wall runs on to the left and the bramble thicket to the right, so neither end stops in mid-air.

import { END_START } from "../levels/outside.ts";
import { ink } from "../render/palette.ts";
import { box } from "../render/shapes.ts";
import { clump } from "./boundaries.ts";

/** x is world x = 0 on screen. Carries the wall's courses and capstone (drawLeftWall) `reach` pixels further left. */
export function drawWallBeyond(ctx: CanvasRenderingContext2D, x: number, groundY: number, reach: number) {
  for (let r = 0; r < 6; r++) {
    const y = groundY - (r + 1) * 7;
    const shift = r % 2 ? 0 : 6;
    for (let sx = x - 24 + shift; sx + 13 > x - reach; sx -= 12) box(ctx, sx, y, 13, 8);
  }
  ctx.fillStyle = ink();
  ctx.fillRect(x - reach, groundY - 45, reach, 3);
}

// Where drawForestEnd's rows of clumps leave off, as [first dx from END_START, step]: back, middle, front.
const ROWS = { back: [144, 26], middle: [154, 26], front: [144, 24] } as const;

/**
 * x is world x = 0 on screen. Carries the thicket (drawForestEnd) on to world x `to`, in the same three rows. Draw it
 * before drawForestEnd, so the thicket's own clumps lie over the join.
 */
export function drawThicketBeyond(ctx: CanvasRenderingContext2D, x: number, groundY: number, to: number) {
  const e = x + END_START;
  const end = x + to;
  // Each row runs until a clump's left side is past the end.
  for (let cx = e + ROWS.back[0], i = 0; cx - 18 < end; cx += ROWS.back[1], i++) {
    if (i % 2) clump(ctx, cx, groundY - 34, 17, 15);
    else clump(ctx, cx, groundY - 40, 18, 18);
  }
  for (let cx = e + ROWS.middle[0], i = 0; cx - 18 < end; cx += ROWS.middle[1], i++) {
    if (i % 2) clump(ctx, cx, groundY - 20, 16, 13);
    else clump(ctx, cx, groundY - 22, 18, 14);
  }
  for (let cx = e + ROWS.front[0]; cx - 14 < end; cx += ROWS.front[1]) clump(ctx, cx, groundY - 9, 14, 8);
}
