// The two ends of the level: a dry-stone wall on the left, and deep in the forest on the right a fallen log in front of
// a bramble thicket that fills the world to its edge.

import { END_START, WALL_END } from "../levels/outside.ts";
import { inked } from "../render/dither.ts";
import { CREAM, INK } from "../render/palette.ts";

export function stone(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  ctx.fillStyle = INK;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = CREAM;
  ctx.fillRect(x + 1, y + 1, w - 2, h - 2);
}

// The stones are 13 wide and overlap by their outlines, so the courses that start on a whole stone run past WALL_END
// to x = WALL_W (the office building stands in front of that end).
const STONE_STEP = 12;
const WALL_W = Math.ceil(WALL_END / STONE_STEP) * STONE_STEP + 1;

// x is world x = 0 on screen. A wall six courses high whose stones run a little past WALL_END, under a capstone as wide
// as its longest course.
export function drawLeftWall(ctx: CanvasRenderingContext2D, x: number, groundY: number) {
  for (let r = 0; r < 6; r++) {
    const y = groundY - (r + 1) * 7;
    const shift = r % 2 ? 0 : 6;
    for (let sx = x - STONE_STEP + shift; sx < x + WALL_END; sx += STONE_STEP) stone(ctx, sx, y, STONE_STEP + 1, 8);
  }
  ctx.fillStyle = INK;
  ctx.fillRect(x, groundY - 45, WALL_W, 3);
}

// A bramble clump: an ink outline round a dithered inside, darker on the right (light comes from the left).
export function clump(ctx: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number) {
  const inside = (x: number, y: number) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1;
  for (let y = cy - ry; y <= cy + ry; y++)
    for (let x = cx - rx; x <= cx + rx; x++) {
      if (!inside(x, y)) continue;
      const edge = !inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1);
      const tone = x > cx + rx / 4 ? 14 : 12;
      ctx.fillStyle = edge || inked(x, y, tone) ? INK : CREAM;
      ctx.fillRect(x, y, 1, 1);
    }
}

// A fern frond leaning to one side: a curved stem with leaflets in pairs.
function fern(ctx: CanvasRenderingContext2D, x: number, groundY: number, height: number, dir: 1 | -1) {
  ctx.fillStyle = INK;
  for (let t = 0; t < height; t++) {
    const sx = x + dir * Math.round((t * t) / (2.4 * height));
    ctx.fillRect(sx, groundY - 1 - t, 1, 1);
    if (t > 2 && t % 2 === 0) {
      const reach = Math.max(1, Math.round(((height - t) / height) * 4));
      for (let k = 1; k <= reach; k++) {
        ctx.fillRect(sx - k, groundY - 1 - t - Math.ceil(k / 2), 1, 1);
        ctx.fillRect(sx + k, groundY - 1 - t - Math.ceil(k / 2), 1, 1);
      }
    }
  }
}

// The log: a clean tube with an ink outline, two strokes of bark grain, a light shade (tone 2) along its bottom third,
// a branch stub on top, and its cut face on the right, the end nearer the thicket. x is its left end. The old warrior
// (art/wanderer.ts) sits on the left end with his shin over it and his shield against the middle, so the grain and the
// stub are placed in the parts that show: under his seat, and between the shield and the cut face.
function log(ctx: CanvasRenderingContext2D, x: number, groundY: number, length: number, diameter: number) {
  const top = groundY - diameter;
  const shadeFrom = top + Math.round((diameter * 2) / 3);
  for (let px = x; px < x + length; px++) {
    for (let y = top; y < groundY; y++) {
      const edge = y === top || y === groundY - 1 || (px === x && y > top + 1 && y < groundY - 2);
      ctx.fillStyle = edge || (y >= shadeFrom && inked(px, y, 2)) ? INK : CREAM;
      ctx.fillRect(px, y, 1, 1);
    }
  }
  // Bark grain: a few long horizontal strokes.
  ctx.fillStyle = INK;
  for (const [dx, dy, len] of [
    [3, 5, 9],
    [26, 4, 6],
  ])
    ctx.fillRect(x + dx, top + dy, len, 1);
  // A broken branch stub on top.
  ctx.fillRect(x + 28, top - 3, 2, 3);
  ctx.fillRect(x + 29, top - 4, 2, 1);
  // The cut face on the right end: a cream ellipse, a little taller than the body, with two growth rings and the pith.
  const rx = 4;
  const ry = Math.floor(diameter / 2);
  const cx = x + length - rx - 1;
  const cy = top + ry;
  for (let dy = -ry; dy <= ry; dy++) {
    const half = Math.round(rx * Math.sqrt(1 - (dy / (ry + 0.5)) ** 2));
    for (let dx = -half; dx <= half; dx++) {
      const d = Math.hypot(dx / rx, dy / ry);
      const ink =
        Math.abs(dx) === half ||
        Math.round(d * 3) === 2 ||
        (dx === 0 && dy === 0) ||
        (Math.abs(dy) === ry && Math.abs(dx) < half);
      ctx.fillStyle = ink ? INK : CREAM;
      ctx.fillRect(cx + dx, cy + dy, 1, 1);
    }
  }
}

// The end of the walk, x is world x = 0 on screen: a thicket of brambles, the log lying in front of it and ferns at its foot.
export function drawForestEnd(ctx: CanvasRenderingContext2D, x: number, groundY: number) {
  const e = x + END_START;
  // Back to front: [dx, dy above the ground, rx, ry].
  const clumps: [number, number, number, number][] = [
    [66, -34, 16, 14],
    [92, -40, 18, 18],
    [118, -34, 18, 16],
    [80, -20, 16, 12],
    [106, -22, 18, 14],
    [128, -20, 16, 14],
    [72, -9, 12, 7],
    [96, -9, 14, 8],
    [120, -9, 14, 8],
  ];
  for (const [dx, dy, rx, ry] of clumps) clump(ctx, e + dx, groundY + dy, rx, ry);
  log(ctx, e + 15, groundY, 43, 15);
  for (const [dx, h, dir] of [
    [62, 12, 1],
    [70, 9, -1],
    [84, 15, 1],
    [92, 10, -1],
  ] as const)
    fern(ctx, e + dx, groundY, h, dir);
}
