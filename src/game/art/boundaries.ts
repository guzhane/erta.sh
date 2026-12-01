// The two ends of the level: a dry-stone wall on the left, and deep in the forest on the right a fallen log in front of
// a bramble thicket that fills the world to its edge.

import { END_START, WALL_END } from "../levels/outside.ts";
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

// A bramble clump: an ink outline round a dithered inside, darker on the right (light comes from the left).
function clump(ctx: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number) {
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

// The log's body: ink outline with a slightly uneven top, cream bark with ink grain, shaded underneath (light comes from the
// left, so the shade also deepens toward the right end). x is its left (cut) end.
function log(ctx: CanvasRenderingContext2D, x: number, groundY: number, length: number, diameter: number) {
  const top = groundY - diameter;
  for (let px = x; px < x + length; px++) {
    const wobble = px % 11 === 3 || px % 17 === 8 ? 1 : 0;
    for (let y = top + wobble; y < groundY; y++) {
      const edge = y === top + wobble || y === groundY - 1;
      const shade = y > top + 7 && inked(px, y, 1.5 + (y - top - 7) * 0.8 + (px - x) / 20);
      ctx.fillStyle = edge || shade ? INK : CREAM;
      ctx.fillRect(px, y, 1, 1);
    }
  }
  // Bark grain: short vertical ink strokes, staggered along the log.
  ctx.fillStyle = INK;
  for (let i = 0; i < 12; i++) {
    const gx = x + 7 + i * 4 + (i % 3);
    const gy = top + 2 + ((i * 5) % 6);
    ctx.fillRect(gx, gy, 1, 3);
  }
  // A knot.
  for (const [dx, dy] of [
    [30, 4],
    [31, 3],
    [32, 3],
    [33, 4],
    [32, 5],
    [31, 5],
  ])
    ctx.fillRect(x + dx, top + dy, 1, 1);
  // The cut end: a cream oval with growth rings, a little taller than the body.
  const rx = 4;
  const ry = Math.floor(diameter / 2);
  const cy = top + ry;
  for (let dy = -ry; dy <= ry; dy++) {
    const half = Math.round(rx * Math.sqrt(1 - (dy / (ry + 0.5)) ** 2));
    for (let dx = -half; dx <= half; dx++) {
      const ring = Math.round(Math.hypot(dx / rx, dy / ry) * 4);
      ctx.fillStyle = Math.abs(dx) === half || ring === 2 || (dx === 0 && dy === 0) ? INK : CREAM;
      ctx.fillRect(x + dx + rx - 2, cy + dy, 1, 1);
    }
  }
  // Two broken branch stubs on top.
  ctx.fillStyle = INK;
  ctx.fillRect(x + 20, top - 3, 2, 3);
  ctx.fillRect(x + 21, top - 4, 2, 1);
  ctx.fillRect(x + 40, top - 2, 2, 2);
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
  log(ctx, e + 2, groundY, 56, 15);
  for (const [dx, h, dir] of [
    [62, 12, 1],
    [70, 9, -1],
    [84, 15, 1],
    [92, 10, -1],
  ] as const)
    fern(ctx, e + dx, groundY, h, dir);
}
