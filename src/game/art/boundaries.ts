// The two ends of the level: a dry-stone wall on the left, and deep in the forest on the right a fallen log in front of
// a bramble thicket that fills the world to its edge.

import { END_START, WALL_END } from "../levels/outside.ts";
import { inked } from "../render/dither.ts";
import { cream, ink } from "../render/palette.ts";
import { box, outlined } from "../render/shapes.ts";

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
    for (let sx = x - STONE_STEP + shift; sx < x + WALL_END; sx += STONE_STEP) box(ctx, sx, y, STONE_STEP + 1, 8);
  }
  ctx.fillStyle = ink();
  ctx.fillRect(x, groundY - 45, WALL_W, 3);
}

// A bramble clump: an ink outline round a dithered inside, darker on the right (light comes from the left).
export function clump(ctx: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number) {
  const inside = (x: number, y: number) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1;
  outlined(ctx, cx - rx, cy - ry, cx + rx, cy + ry, inside, (x, y) => inked(x, y, x > cx + rx / 4 ? 14 : 12));
}

// A fern frond leaning to one side: a curved stem with leaflets in pairs.
function fern(ctx: CanvasRenderingContext2D, x: number, groundY: number, height: number, dir: 1 | -1) {
  ctx.fillStyle = ink();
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

// The fallen log, lying away from you into the thicket: its sawn end faces left, toward the path, as a round cream
// face with growth rings and the pith, and its body runs right with bark along it (long broken strokes and a few
// cracks), a dithered shade along its underside (light comes from the left), a broken branch stub on top and a ragged,
// rounded far end. x is the left edge of the cut face.
function log(ctx: CanvasRenderingContext2D, x: number, groundY: number, length: number, diameter: number) {
  const top = groundY - diameter;
  const ry = (diameter - 1) / 2;
  const rx = Math.round(ry * 0.85);
  const cx = x + rx;
  const cy = top + ry;
  const right = x + length - 1;
  // The body: the top and bottom edges taper into the far end, which is rounded and a little ragged.
  const farEnd = (y: number) => right - Math.round(3 * ((y - cy) / ry) ** 2) - ((y - top) % 5 === 2 ? 1 : 0);
  const inBody = (px: number, y: number) => y >= top && y < groundY && px >= cx && px <= farEnd(y);
  const shadeFrom = top + Math.round(diameter * 0.6);
  outlined(ctx, cx, top, right, groundY - 1, inBody, (px, y) => y >= shadeFrom && inked(px, y, y >= groundY - 3 ? 6 : 3));
  // Bark: long lengthwise strokes that break and start again, following the round of the trunk. [dx from cx, dy, length]
  ctx.fillStyle = ink();
  const bark: [number, number, number][] = [
    [9, 2, 7],
    [19, 2, 12],
    [12, 4, 5],
    [24, 4, 4],
    [8, 6, 9],
    [20, 6, 6],
    [29, 6, 6],
    [13, 8, 10],
    [26, 9, 5],
  ];
  for (const [dx, dy, len] of bark) ctx.fillRect(cx + dx, top + dy, Math.min(len, farEnd(top + dy) - (cx + dx) - 1), 1);
  // A broken branch stub on top, leaning toward the far end, with its snapped tip in cream.
  const sx = cx + 2;
  ctx.fillRect(sx, top - 2, 3, 2);
  ctx.fillRect(sx + 1, top - 4, 3, 2);
  ctx.fillRect(sx + 2, top - 6, 3, 2);
  ctx.fillStyle = cream();
  ctx.fillRect(sx + 1, top - 1, 1, 1);
  ctx.fillRect(sx + 2, top - 3, 1, 1);
  ctx.fillRect(sx + 3, top - 5, 1, 1);
  // The sawn end: a round cream face with a growth ring round the pith.
  const inRing = (k: number) => (px: number, y: number) =>
    ((px - cx) / (k * rx + 0.5)) ** 2 + ((y - cy) / (k * ry + 0.5)) ** 2 <= 1;
  const inFace = inRing(1);
  const inInner = inRing(0.5);
  const ringEdge = (px: number, y: number) =>
    inInner(px, y) && (!inInner(px - 1, y) || !inInner(px + 1, y) || !inInner(px, y - 1) || !inInner(px, y + 1));
  outlined(ctx, x - 1, top, cx + rx + 1, groundY - 1, inFace, (px, y) => ringEdge(px, y) || (px === cx && y === cy));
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
  log(ctx, e + 34, groundY, 44, 15);
  for (const [dx, h, dir] of [
    [80, 12, 1],
    [87, 9, -1],
    [96, 15, 1],
    [104, 10, -1],
  ] as const)
    fern(ctx, e + dx, groundY, h, dir);
}
