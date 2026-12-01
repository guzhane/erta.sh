// The forest's backdrop and path: rows of thin pines with dithered crowns behind the solid front pines, a shade under
// them (darker than the street, tone 4, so the hero still reads over it), and the roots and needles on the ground.
// World space, drawn once.

import { FOREST_START, GROUND_Y, WANDERER_X, WORLD_W } from "../levels/outside.ts";
import { fillTone, fillToneRows, inked } from "../render/dither.ts";
import { CREAM, INK } from "../render/palette.ts";

/** The backdrop starts rising this far left of FOREST_START and is full height after RAMP more pixels. */
const WALL_LEAD = 40;
const WALL_RAMP = 90;

// The street turns into the forest over this many px, starting FOREST_START - 20.
const FLOOR_BLEND = 40;

/** How far into the forest world x is, from 0 (street) to 1 (all forest). */
export function forestness(worldX: number): number {
  return Math.min(1, Math.max(0, (worldX - (FOREST_START - 20)) / FLOOR_BLEND));
}

/** 0 at the start of the backdrop to 1 once it is full height. */
export function wallGrowth(worldX: number): number {
  return Math.min(1, Math.max(0, (worldX - (FOREST_START - WALL_LEAD)) / WALL_RAMP));
}

/** Half the width of the clearing round the old warrior, where the canopy thins out to almost nothing. */
const CLEARING = 26;
const CLEARING_FADE = 14;

/** 1 in the old warrior's clearing, fading to 0 over CLEARING_FADE px either side. */
export function clearing(worldX: number): number {
  const d = Math.abs(worldX - WANDERER_X);
  return Math.min(1, Math.max(0, (CLEARING + CLEARING_FADE - d) / CLEARING_FADE));
}

/** The canopy's top above the ground at world x: a scalloped edge that rises into the forest. */
export function canopyHeight(worldX: number): number {
  return Math.round(wallGrowth(worldX) * (64 + 6 * Math.abs(Math.sin(worldX / 9)) + 4 * Math.sin(worldX / 41)));
}

// A few thin trunks, wide apart, under the canopy (none in the clearing).
const TRUNKS = Array.from({ length: 20 }, (_, i) => FOREST_START + 20 + i * 41 + ((i * 13) % 17));

/**
 * Draws the backdrop into a layer whose world x = 0 is at `left`: one calm band of shade (tone 3 to 4, a bit darker than
 * the street) under a scalloped ink edge, with a few thin trunks. The old warrior sits in a clearing where the band thins to
 * tone 1, so he stands out. It runs to world x `to`: past the world's edge on a screen wider than the world.
 */
export function drawCanopy(ctx: CanvasRenderingContext2D, left: number, to = WORLD_W) {
  for (let wx = FOREST_START - WALL_LEAD; wx < to; wx++) {
    const height = canopyHeight(wx);
    if (height < 2) continue;
    const top = GROUND_Y - height;
    const open = clearing(wx);
    for (let y = top; y < GROUND_Y; y++) {
      const base = y - top < 10 ? 4.5 : 3.5;
      ctx.fillStyle = inked(left + wx, y, base + (1 - base) * open) ? INK : CREAM;
      ctx.fillRect(left + wx, y, 1, 1);
    }
    // The scalloped ink edge, joined up where it steps.
    ctx.fillStyle = INK;
    const next = GROUND_Y - canopyHeight(wx + 1);
    ctx.fillRect(left + wx, top, 1, 1);
    if (Math.abs(next - top) > 1) ctx.fillRect(left + wx, Math.min(top, next), 1, Math.abs(next - top));
  }
  for (const wx of TRUNKS) {
    if (wx >= to || clearing(wx) > 0) continue;
    const top = GROUND_Y - canopyHeight(wx) + 3;
    ctx.fillStyle = INK;
    ctx.fillRect(left + wx, top, 1, GROUND_Y - top);
  }
}

// A root: an arch over the ground line with a tail that dives into the soil. x is the left end (canvas x), y the line.
function root(ctx: CanvasRenderingContext2D, x: number, y: number, mirror: boolean) {
  const cells: [number, number][] = [
    [0, 1],
    [1, 0],
    [2, -1],
    [3, -1],
    [4, 0],
    [5, 1],
    [5, 2],
    [6, 3],
    [6, 4],
    [7, 5],
  ];
  ctx.fillStyle = INK;
  for (const [dx, dy] of cells) {
    ctx.fillRect(mirror ? x - dx : x + dx, y + dy, 1, 2);
  }
}

/** The canvas x where the forest floor starts. It repaints the whole ground from there to the right. */
export const forestFloorStart = (x0: number) => x0 + FOREST_START - 20;

/**
 * The forest floor, on the ground canvas: `x0` is the canvas x of world x = 0, `top` the row of the ground line.
 * Under the trees the soil is darker (tone 6 to 4) with a lighter worn path along the top, needles on the lip and
 * roots that cross the line.
 */
export function drawForestFloor(ctx: CanvasRenderingContext2D, x0: number, top: number, width: number, depth: number) {
  const from = forestFloorStart(x0);
  const soil = (t: number, y: number) => {
    const street = y < top + 5 ? 6 : y < top + 30 ? 4 : 3;
    // The path: a lighter strip just under the line, shaded by the trees on either side of it.
    const forest = y < top + 8 ? 3 : y < top + 14 ? 5.5 : y < top + 34 ? 6 : 4.5;
    return street + (forest - street) * t;
  };
  // The street's soil blends into the forest's over FLOOR_BLEND px; from there on it is all forest, row by row.
  const blendEnd = Math.min(width, from + FLOOR_BLEND);
  fillTone(ctx, from, top + 2, blendEnd - from, depth - 2, (x, y) => soil(forestness(x - x0), y));
  fillToneRows(ctx, blendEnd, top + 2, width - blendEnd, depth - 2, (y) => soil(1, y));
  ctx.fillStyle = INK;
  ctx.fillRect(from, top, width - from, 2);
  ctx.clearRect(from, 0, width - from, top);

  // Needles: short ink dashes lying on the lip and a few in the path, plus the odd pinecone.
  for (let x = from; x < width - 2; x++) {
    const n = (x * 53) % 29;
    if (n === 0) ctx.fillRect(x, top - 1, 3, 1);
    else if (n === 9) ctx.fillRect(x, top - 2, 1, 1);
    else if (n === 17) ctx.fillRect(x, top + 4, 3, 1);
    else if (n === 23) {
      ctx.fillRect(x, top - 1, 1, 1);
      ctx.fillRect(x + 1, top - 1, 1, 1);
      ctx.fillRect(x + 2, top, 1, 1);
    }
  }
  for (let wx = FOREST_START + 14, i = 0; wx < WORLD_W - 8; wx += 41 + ((i * 13) % 23), i++) {
    root(ctx, x0 + wx, top - 1, i % 3 === 1);
  }
}
